"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Archive,
  CheckCircle,
  AlertCircle,
  FileWarning,
  FolderArchive,
  Upload,
  X,
  Loader2,
} from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";
import Badge from "@/components/ui/Badge";
import { PageLoader } from "@/components/ui/LoadingSpinner";
import { SoundCategory } from "@/types/sound";
import { formatFileSize, cn } from "@/lib/utils";
import toast from "react-hot-toast";

const MAX_ZIP_SIZE = 500 * 1024 * 1024;
const CHUNK_SIZE = 5 * 1024 * 1024;
const MAX_CHUNK_RETRIES = 3;
const UPLOAD_CONCURRENCY = 4;
const COMPLETE_TIMEOUT_MS = 10 * 60 * 1000;
const STATUS_POLL_INTERVAL_MS = 500;
const STATUS_CONFIRM_MAX_ATTEMPTS = 120;
const STATUS_CONFIRM_DELAY_MS = 300;
const CHUNK_UPLOAD_TIMEOUT_MS = 3 * 60 * 1000;

type UploadPhase =
  | "idle"
  | "uploading"
  | "merging"
  | "validating"
  | "extracting"
  | "processing"
  | "saving"
  | "completed"
  | "failed";

const PHASE_LABELS: Record<UploadPhase, string> = {
  idle: "Ready",
  uploading: "Uploading",
  merging: "Merging",
  validating: "Validating ZIP",
  extracting: "Extracting",
  processing: "Processing",
  saving: "Saving sounds",
  completed: "Completed",
  failed: "Failed",
};

interface ZipUploadSummary {
  imported: number;
  skipped: number;
  failed: number;
  totalFilesInZip: number;
  audioFilesFound: number;
  categoriesCreated: string[];
  categoriesUsed: string[];
}

interface ZipUploadResponse {
  message: string;
  summary: ZipUploadSummary;
  imported: Array<{
    path: string;
    name: string;
    categorySlug: string;
    categoryName: string;
    soundId?: string;
  }>;
  skipped: Array<{ path: string; reason: string }>;
  failed: Array<{ path: string; error: string }>;
}

interface SessionStatus {
  phase: UploadPhase;
  phaseMessage: string;
  progress: number;
  uploadedChunks: number;
  totalChunks: number;
  missingChunks?: number[];
  allChunksReady?: boolean;
  error?: string;
}

function computeTotalChunks(fileSize: number): number {
  return Math.ceil(fileSize / CHUNK_SIZE);
}

export default function ZipUploadPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [categories, setCategories] = useState<SoundCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const [status, setStatus] = useState("Active");
  const [result, setResult] = useState<ZipUploadResponse | null>(null);

  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [phaseMessage, setPhaseMessage] = useState("");
  const [currentChunk, setCurrentChunk] = useState(0);
  const [totalChunks, setTotalChunks] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [failedAtPhase, setFailedAtPhase] = useState<UploadPhase | null>(null);
  const [bytesUploaded, setBytesUploaded] = useState(0);

  useEffect(() => {
    fetch("/api/admin/categories")
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setCategories(data.data.categories);
          if (data.data.categories.length > 0) {
            setDefaultCategoryId(data.data.categories[0].id);
          }
        }
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const resetProgress = useCallback((keepSession = false) => {
    setPhase("idle");
    setProgress(0);
    setPhaseMessage("");
    setCurrentChunk(0);
    setTotalChunks(0);
    setErrorMessage("");
    setBytesUploaded(0);
    setFailedAtPhase(null);
    if (!keepSession) setSessionId(null);
  }, []);

  const validateZip = useCallback((file: File) => {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      toast.error("Please select a valid .zip file");
      return false;
    }
    if (file.size > MAX_ZIP_SIZE) {
      toast.error(`ZIP file exceeds ${Math.round(MAX_ZIP_SIZE / 1024 / 1024)}MB limit`);
      return false;
    }
    if (file.size === 0) {
      toast.error("ZIP file is empty");
      return false;
    }
    return true;
  }, []);

  const handleFile = useCallback(
    (file: File) => {
      if (!validateZip(file)) return;
      setZipFile(file);
      setResult(null);
      resetProgress();
    },
    [validateZip, resetProgress]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const applyServerStatus = (serverStatus: SessionStatus) => {
    const serverPhase = serverStatus.phase as UploadPhase;
    setPhase(serverPhase);
    setPhaseMessage(serverStatus.phaseMessage || PHASE_LABELS[serverPhase] || serverStatus.phaseMessage);
    setProgress(serverStatus.progress);
    setCurrentChunk(serverStatus.uploadedChunks);
    setTotalChunks(serverStatus.totalChunks);
    if (serverStatus.error) setErrorMessage(serverStatus.error);
  };

  const startStatusPolling = (sid: string) => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/admin/sounds/zip-upload/status/${sid}`);
        const data = await res.json();
        if (data.success) {
          applyServerStatus(data.data);
        }
      } catch {
        // polling errors are non-fatal
      }
    }, STATUS_POLL_INTERVAL_MS);
  };

  const fetchSessionStatus = async (sid: string, signal?: AbortSignal): Promise<SessionStatus | null> => {
    const res = await fetch(`/api/admin/sounds/zip-upload/status/${sid}`, { signal });
    const data = await res.json();
    if (data.success) {
      applyServerStatus(data.data);
      return data.data;
    }
    return null;
  };

  const uploadChunkWithRetry = async (
    sid: string,
    index: number,
    blob: Blob,
    signal: AbortSignal,
    fileSize: number
  ): Promise<void> => {
    let lastError = "Chunk upload failed";

    for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
      if (signal.aborted) throw new Error("Upload cancelled");

      const chunkController = new AbortController();
      const chunkTimeout = setTimeout(() => chunkController.abort(), CHUNK_UPLOAD_TIMEOUT_MS);
      const onAbort = () => chunkController.abort();
      signal.addEventListener("abort", onAbort);

      const formData = new FormData();
      formData.append("sessionId", sid);
      formData.append("chunkIndex", String(index));
      formData.append("chunk", blob, `chunk-${index}`);

      try {
        const res = await fetch("/api/admin/sounds/zip-upload/chunk", {
          method: "POST",
          body: formData,
          signal: chunkController.signal,
        });
        const data = await res.json();

        if (data.success) {
          applyServerStatus(data.data);
          setBytesUploaded((prev) => {
            const next = Math.min(fileSize, prev + blob.size);
            setProgress(Math.round((next / fileSize) * 70));
            return next;
          });
          return;
        }
        lastError = data.message || lastError;
      } catch (err) {
        if (signal.aborted) throw new Error("Upload cancelled");
        lastError = err instanceof Error ? err.message : lastError;
      } finally {
        clearTimeout(chunkTimeout);
        signal.removeEventListener("abort", onAbort);
      }

      if (attempt < MAX_CHUNK_RETRIES) {
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }

    throw new Error(`Chunk ${index + 1} failed after ${MAX_CHUNK_RETRIES} attempts: ${lastError}`);
  };

  const waitForAllChunksOnServer = async (sid: string, chunks: number, signal: AbortSignal) => {
    for (let attempt = 0; attempt < STATUS_CONFIRM_MAX_ATTEMPTS; attempt++) {
      if (signal.aborted) throw new Error("Upload cancelled");

      const status = await fetchSessionStatus(sid, signal);
      if (status?.allChunksReady && status.uploadedChunks >= chunks) {
        return;
      }

      await new Promise((r) => setTimeout(r, STATUS_CONFIRM_DELAY_MS));
    }

    const finalStatus = await fetchSessionStatus(sid, signal);
    if (finalStatus?.missingChunks?.length) {
      throw new Error(
        `Missing chunks on server: ${finalStatus.missingChunks.map((i) => i + 1).join(", ")}. Retrying will resume only missing chunks.`
      );
    }

    throw new Error("Server did not confirm all chunks were saved. Retry will resume missing chunks only.");
  };

  const uploadChunks = async (
    file: File,
    sid: string,
    chunks: number,
    signal: AbortSignal,
    onlyIndices?: number[]
  ) => {
    setPhase("uploading");
    setPhaseMessage(PHASE_LABELS.uploading);
    setTotalChunks(chunks);

    const indices =
      onlyIndices && onlyIndices.length > 0
        ? onlyIndices
        : Array.from({ length: chunks }, (_, i) => i);

    const queue = [...indices];
    let uploadedCount = chunks - indices.length;
    let queueIndex = 0;

    const worker = async () => {
      while (queueIndex < queue.length) {
        if (signal.aborted) throw new Error("Upload cancelled");

        const index = queue[queueIndex++];
        const start = index * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const blob = file.slice(start, end);

        await uploadChunkWithRetry(sid, index, blob, signal, file.size);

        uploadedCount++;
        setCurrentChunk(uploadedCount);
        setPhaseMessage(`Uploading (${uploadedCount}/${chunks})`);
      }
    };

    const workers = Array.from(
      { length: Math.min(UPLOAD_CONCURRENCY, queue.length) },
      () => worker()
    );
    await Promise.all(workers);
  };

  const runComplete = async (sid: string) => {
    setPhase("merging");
    setPhaseMessage(PHASE_LABELS.merging);
    setProgress(75);
    startStatusPolling(sid);

    const completeController = new AbortController();
    const completeTimeout = setTimeout(() => {
      completeController.abort();
    }, COMPLETE_TIMEOUT_MS);

    try {
      const completeRes = await fetch("/api/admin/sounds/zip-upload/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid }),
        signal: completeController.signal,
      });

      const completeData = await completeRes.json();
      stopPolling();

      if (!completeRes.ok || !completeData.success) {
        if (completeData.missingChunks?.length) {
          throw new Error(
            `Missing chunks: ${completeData.missingChunks.map((i: number) => i + 1).join(", ")}`
          );
        }
        throw new Error(completeData.message || "Failed to process ZIP");
      }

      setPhase("completed");
      setPhaseMessage(PHASE_LABELS.completed);
      setProgress(100);
      setResult(completeData.data);

      if (completeData.data.summary.imported > 0) {
        toast.success(completeData.data.message);
        router.refresh();
      } else {
        toast.error(completeData.data.message || "No sounds were imported");
      }
    } catch (fetchErr) {
      stopPolling();
      if (completeController.signal.aborted) {
        throw new Error("Upload processing timed out. You can retry processing without re-uploading chunks.");
      }
      throw fetchErr;
    } finally {
      clearTimeout(completeTimeout);
    }
  };

  const handleCancel = async () => {
    abortRef.current?.abort();
    stopPolling();

    if (sessionId) {
      try {
        await fetch(`/api/admin/sounds/zip-upload/${sessionId}`, { method: "DELETE" });
      } catch {
        // ignore cleanup errors
      }
    }

    setUploading(false);
    setPhase("failed");
    setErrorMessage("Upload cancelled");
    setPhaseMessage("Failed");
    toast.error("Upload cancelled");
  };

  const handleUpload = async (resumeMode = false) => {
    if (!zipFile) {
      toast.error("Please select a ZIP file");
      return;
    }

    abortRef.current?.abort();
    stopPolling();
    const abortController = new AbortController();
    abortRef.current = abortController;
    const { signal } = abortController;

    setUploading(true);
    setResult(null);
    setErrorMessage("");
    if (!resumeMode) resetProgress();

    const chunks = computeTotalChunks(zipFile.size);
    let sid = resumeMode ? sessionId : null;

    try {
      if (resumeMode && sid) {
        const existing = await fetchSessionStatus(sid, signal);
        if (!existing) {
          throw new Error("Previous upload session expired. Starting a fresh upload.");
        }

        if (existing.allChunksReady) {
          await runComplete(sid);
          return;
        }

        const missing = existing.missingChunks ?? [];
        setPhase("uploading");
        setTotalChunks(chunks);
        await uploadChunks(zipFile, sid, chunks, signal, missing);
        await waitForAllChunksOnServer(sid, chunks, signal);
        await runComplete(sid);
        return;
      }

      setPhase("uploading");
      setPhaseMessage(PHASE_LABELS.uploading);
      setTotalChunks(chunks);
      setBytesUploaded(0);

      const initRes = await fetch("/api/admin/sounds/zip-upload/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: zipFile.name,
          fileSize: zipFile.size,
          totalChunks: chunks,
          mimeType: zipFile.type || "application/zip",
          defaultCategoryId: defaultCategoryId || undefined,
          status,
        }),
        signal,
      });

      const initData = await initRes.json();
      if (!initData.success) {
        throw new Error(initData.message || "Failed to initialize upload");
      }

      sid = initData.data.sessionId;
      setSessionId(sid);

      await uploadChunks(zipFile, sid!, chunks, signal);
      await waitForAllChunksOnServer(sid!, chunks, signal);
      await runComplete(sid!);
    } catch (err) {
      stopPolling();

      if (sid) {
        try {
          await fetchSessionStatus(sid);
        } catch {
          // ignore status fetch errors
        }
      }

      const message =
        err instanceof Error
          ? err.message
          : "Network error during ZIP upload";

      setPhase("failed");
      setPhaseMessage("Failed");
      setFailedAtPhase(phase);
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setUploading(false);
      abortRef.current = null;
    }
  };

  if (loading) return <PageLoader />;

  const showProgress = uploading || phase === "completed" || phase === "failed";

  return (
    <div>
      <PageHeader
        title="ZIP Upload"
        subtitle="Upload a ZIP of sound files. Folder names become categories automatically."
        breadcrumbs={["Dashboard", "Sounds", "ZIP Upload"]}
        actions={
          <Link href="/admin/sounds">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-4 h-4" /> Back to Sounds
            </Button>
          </Link>
        }
      />

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={cn(
              "relative bg-white rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
              dragOver ? "border-violet-400 bg-violet-50" : "border-slate-200 hover:border-violet-300",
              uploading && "opacity-60 pointer-events-none"
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />

            <div className="w-16 h-16 bg-violet-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <FolderArchive className="w-8 h-8 text-violet-600" />
            </div>

            {zipFile ? (
              <div className="flex items-center justify-center gap-3 mb-4">
                <Archive className="w-5 h-5 text-violet-600" />
                <div className="text-left">
                  <p className="text-sm font-medium text-slate-900">{zipFile.name}</p>
                  <p className="text-xs text-slate-500">{formatFileSize(zipFile.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setZipFile(null); setResult(null); resetProgress(); }}
                  className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50"
                  disabled={uploading}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <p className="text-slate-900 font-medium mb-1">Drag & drop your ZIP file here</p>
                <p className="text-sm text-slate-500 mb-4">or click to browse — max 500MB</p>
              </>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="gap-2"
            >
              <Upload className="w-4 h-4" />
              {zipFile ? "Choose Different ZIP" : "Select ZIP File"}
            </Button>
          </div>

          {showProgress && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {phase === "completed" ? (
                    <CheckCircle className="w-5 h-5 text-green-500" />
                  ) : phase === "failed" ? (
                    <AlertCircle className="w-5 h-5 text-red-500" />
                  ) : (
                    <Loader2 className="w-5 h-5 text-violet-600 animate-spin" />
                  )}
                  <span className="font-medium text-slate-900">
                    {phaseMessage || PHASE_LABELS[phase]}
                  </span>
                </div>
                <span className="text-sm font-semibold text-violet-600">{progress}%</span>
              </div>

              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    phase === "failed" ? "bg-red-500" : phase === "completed" ? "bg-green-500" : "bg-violet-600"
                  )}
                  style={{ width: `${Math.min(progress, 100)}%` }}
                />
              </div>

              {totalChunks > 0 && phase !== "completed" && phase !== "failed" && phase !== "idle" && (
                <p className="text-xs text-slate-500">
                  {phase === "uploading"
                    ? `Chunk ${currentChunk} of ${totalChunks}${bytesUploaded > 0 ? ` · ${formatFileSize(bytesUploaded)} uploaded` : ""}`
                    : PHASE_LABELS[phase]}
                </p>
              )}

              {phase === "failed" && errorMessage && (
                <div className="flex items-start gap-2 p-3 bg-red-50 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-red-700">{errorMessage}</p>
                </div>
              )}

              {(uploading || phase === "failed") && (
                <div className="flex gap-2">
                  {uploading && (
                    <Button variant="outline" size="sm" onClick={handleCancel} className="text-red-600 border-red-200 hover:bg-red-50">
                      Cancel Upload
                    </Button>
                  )}
                  {phase === "failed" && zipFile && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUpload(true)}
                        className="gap-1.5"
                      >
                        <Upload className="w-4 h-4" />
                        {sessionId && failedAtPhase !== "idle" && failedAtPhase !== "uploading"
                          ? "Retry Processing"
                          : "Resume Upload"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSessionId(null);
                          handleUpload(false);
                        }}
                        className="gap-1.5"
                      >
                        Start Fresh
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-semibold text-slate-900 mb-3">Upload Options</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <Select
                label="Default Category (for root-level files)"
                value={defaultCategoryId}
                onChange={(e) => setDefaultCategoryId(e.target.value)}
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
              <Select
                label="Status for imported sounds"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={[
                  { value: "Active", label: "Active" },
                  { value: "Inactive", label: "Inactive" },
                ]}
              />
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Files inside folders use the folder name as category. Root-level files use the default category above.
            </p>
          </div>

          <Button
            onClick={() => handleUpload(false)}
            loading={uploading}
            disabled={!zipFile || uploading}
            className="w-full sm:w-auto gap-2"
            size="lg"
          >
            <FolderArchive className="w-5 h-5" />
            {uploading ? "Processing ZIP..." : "Upload & Extract Sounds"}
          </Button>
        </div>

        <div className="space-y-4">
          <div className="bg-violet-50 rounded-xl border border-violet-100 p-5">
            <h3 className="font-semibold text-violet-900 mb-3">How it works</h3>
            <ul className="space-y-2 text-sm text-violet-800">
              {[
                "Large ZIPs upload in 5MB chunks with retry",
                "Folder names inside ZIP become categories",
                "Supports .mp3, .wav, .ogg, .m4a only",
                "Ignores images, text, .DS_Store, __MACOSX",
                "Skips duplicate sounds in same category",
                "Auto-assigns order within each category",
              ].map((text) => (
                <li key={text} className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          {result && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <h3 className="font-semibold text-slate-900">Upload Results</h3>

              <div className="grid grid-cols-3 gap-2">
                <div className="text-center p-3 bg-green-50 rounded-lg">
                  <p className="text-lg font-bold text-green-700">{result.summary.imported}</p>
                  <p className="text-xs text-green-600">Imported</p>
                </div>
                <div className="text-center p-3 bg-amber-50 rounded-lg">
                  <p className="text-lg font-bold text-amber-700">{result.summary.skipped}</p>
                  <p className="text-xs text-amber-600">Skipped</p>
                </div>
                <div className="text-center p-3 bg-red-50 rounded-lg">
                  <p className="text-lg font-bold text-red-700">{result.summary.failed}</p>
                  <p className="text-xs text-red-600">Failed</p>
                </div>
              </div>

              {result.summary.categoriesCreated.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-2">Categories Created</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.summary.categoriesCreated.map((slug) => (
                      <Badge key={slug} variant="info">{slug}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {result.imported.length > 0 && (
                <div className="max-h-48 overflow-y-auto">
                  <p className="text-xs font-medium text-slate-500 mb-2">Imported Sounds</p>
                  <ul className="space-y-1">
                    {result.imported.slice(0, 20).map((item) => (
                      <li key={item.soundId || item.path} className="text-xs text-slate-600 flex items-center gap-1.5">
                        <CheckCircle className="w-3 h-3 text-green-500 flex-shrink-0" />
                        <span className="truncate">{item.name}</span>
                        <span className="text-slate-400">({item.categoryName})</span>
                      </li>
                    ))}
                    {result.imported.length > 20 && (
                      <li className="text-xs text-slate-400">+{result.imported.length - 20} more</li>
                    )}
                  </ul>
                </div>
              )}

              {result.skipped.length > 0 && (
                <div className="max-h-32 overflow-y-auto">
                  <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1">
                    <FileWarning className="w-3 h-3" /> Skipped
                  </p>
                  <ul className="space-y-1">
                    {result.skipped.slice(0, 10).map((item, i) => (
                      <li key={i} className="text-xs text-amber-700">{item.path}: {item.reason}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.failed.length > 0 && (
                <div className="max-h-32 overflow-y-auto">
                  <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Failed
                  </p>
                  <ul className="space-y-1">
                    {result.failed.map((item, i) => (
                      <li key={i} className="text-xs text-red-600">{item.path}: {item.error}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.summary.imported > 0 && (
                <Button variant="outline" className="w-full" onClick={() => router.push("/admin/sounds")}>
                  View Sounds List
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
