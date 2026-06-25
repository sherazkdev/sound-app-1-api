import { open, readFile, writeFile, appendFile, mkdir, readdir, rm, stat } from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import AdmZip from "adm-zip";
import { isValidZipFile, MAX_ZIP_SIZE, processZipUpload, ZipUploadResult } from "./zip-upload";

export const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB
export const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour
export const MAX_COMPLETE_DURATION_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_MERGE_DURATION_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_CHUNK_RETRIES = 3;

const LOG_PREFIX = "[zip-upload]";
const TEMP_ROOT = path.join(process.cwd(), "tmp", "zip-chunks");

export type UploadPhase =
  | "uploading"
  | "merging"
  | "validating"
  | "extracting"
  | "processing"
  | "saving"
  | "completed"
  | "failed";

export interface UploadSession {
  sessionId: string;
  fileName: string;
  fileSize: number;
  totalChunks: number;
  mimeType?: string;
  defaultCategoryId?: string;
  status: string;
  receivedChunks: Set<number>;
  mergeStarted: boolean;
  createdAt: number;
  updatedAt: number;
  phase: UploadPhase;
  phaseMessage: string;
  progress: number;
  error?: string;
  result?: ZipUploadResult;
}

export interface InitSessionInput {
  fileName: string;
  fileSize: number;
  totalChunks: number;
  mimeType?: string;
  defaultCategoryId?: string;
  status?: string;
}

export interface SessionStatus {
  sessionId: string;
  phase: UploadPhase;
  phaseMessage: string;
  progress: number;
  uploadedChunks: number;
  totalChunks: number;
  missingChunks: number[];
  allChunksReady: boolean;
  error?: string;
}

export class MissingChunksError extends Error {
  readonly missingIndices: number[];

  constructor(missingIndices: number[]) {
    const preview = missingIndices.slice(0, 10).join(", ");
    const suffix = missingIndices.length > 10 ? "..." : "";
    super(`Missing chunks: ${preview}${suffix}. Upload all chunks before completing.`);
    this.name = "MissingChunksError";
    this.missingIndices = missingIndices;
  }
}

export class MergeInProgressError extends Error {
  constructor() {
    super("Merge already in progress for this session.");
    this.name = "MergeInProgressError";
  }
}

const sessions = new Map<string, UploadSession>();
const completeLocks = new Map<string, Promise<{ session: UploadSession; result: ZipUploadResult }>>();

function log(message: string, data?: Record<string, unknown>) {
  if (data) {
    console.log(`${LOG_PREFIX} ${message}`, data);
  } else {
    console.log(`${LOG_PREFIX} ${message}`);
  }
}

function logError(message: string, err?: unknown) {
  console.error(`${LOG_PREFIX} ${message}`, err instanceof Error ? err.message : err);
}

export function isValidSessionId(sessionId: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId);
}

function getSessionDir(sessionId: string): string {
  if (!isValidSessionId(sessionId)) {
    throw new Error("Invalid session ID");
  }
  const resolved = path.resolve(TEMP_ROOT, sessionId);
  if (!resolved.startsWith(path.resolve(TEMP_ROOT) + path.sep)) {
    throw new Error("Invalid session path");
  }
  return resolved;
}

function getChunkPath(sessionId: string, chunkIndex: number): string {
  const sessionDir = getSessionDir(sessionId);
  return path.join(sessionDir, `chunk-${chunkIndex}`);
}

function getMergedPath(sessionId: string): string {
  return path.join(getSessionDir(sessionId), "merged.zip");
}

function expectedChunkSize(session: UploadSession, chunkIndex: number): number {
  const isLastChunk = chunkIndex === session.totalChunks - 1;
  return isLastChunk
    ? session.fileSize - CHUNK_SIZE * (session.totalChunks - 1)
    : CHUNK_SIZE;
}

export function getSessionStatus(session: UploadSession): SessionStatus {
  const missing: number[] = [];
  for (let i = 0; i < session.totalChunks; i++) {
    if (!session.receivedChunks.has(i)) missing.push(i);
  }

  return {
    sessionId: session.sessionId,
    phase: session.phase,
    phaseMessage: session.phaseMessage,
    progress: session.progress,
    uploadedChunks: session.receivedChunks.size,
    totalChunks: session.totalChunks,
    missingChunks: missing,
    allChunksReady: missing.length === 0 && session.receivedChunks.size === session.totalChunks,
    error: session.error,
  };
}

/** Reconcile in-memory chunk tracking with files on disk. */
export async function syncSessionChunksFromDisk(session: UploadSession): Promise<number[]> {
  const missing: number[] = [];
  const corrupted: string[] = [];

  for (let i = 0; i < session.totalChunks; i++) {
    const result = await verifyChunkOnDisk(session, i);
    if (result.ok) {
      session.receivedChunks.add(i);
    } else if (result.reason.startsWith("missing")) {
      session.receivedChunks.delete(i);
      missing.push(i);
    } else {
      session.receivedChunks.delete(i);
      corrupted.push(result.reason);
    }
  }

  if (corrupted.length > 0) {
    throw new Error(`Corrupted chunks detected: ${corrupted.slice(0, 3).join("; ")}`);
  }

  if (session.phase === "uploading" || session.phase === "failed") {
    session.progress = Math.round((session.receivedChunks.size / session.totalChunks) * 70);
    session.phaseMessage = `Uploading chunks (${session.receivedChunks.size}/${session.totalChunks})`;
  }

  session.updatedAt = Date.now();
  return missing;
}

function updateSessionPhase(
  session: UploadSession,
  phase: UploadPhase,
  phaseMessage: string,
  progress: number
) {
  session.phase = phase;
  session.phaseMessage = phaseMessage;
  session.progress = progress;
  session.updatedAt = Date.now();
  log(`Session ${session.sessionId}: ${phase} - ${phaseMessage}`, { progress });
}

async function syncFileToDisk(filePath: string): Promise<void> {
  const handle = await open(filePath, "r+");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function writeChunkToDisk(chunkPath: string, chunkData: Buffer): Promise<void> {
  await writeFile(chunkPath, chunkData);
  await syncFileToDisk(chunkPath);
  const written = await stat(chunkPath);
  if (written.size !== chunkData.length) {
    throw new Error(`Chunk write verification failed: expected ${chunkData.length} bytes, got ${written.size}`);
  }
}

export async function cleanupSession(sessionId: string): Promise<void> {
  if (!isValidSessionId(sessionId)) return;
  sessions.delete(sessionId);
  completeLocks.delete(sessionId);
  const sessionDir = path.join(TEMP_ROOT, sessionId);
  await rm(sessionDir, { recursive: true, force: true }).catch(() => {});
  log(`Cleaned up session ${sessionId}`);
}

async function cleanupChunkFiles(sessionId: string): Promise<void> {
  const sessionDir = getSessionDir(sessionId);
  const entries = await readdir(sessionDir).catch(() => [] as string[]);
  await Promise.all(
    entries
      .filter((name) => name.startsWith("chunk-") || name === "merged.zip")
      .map((name) => rm(path.join(sessionDir, name), { force: true }).catch(() => {}))
  );
}

export async function cleanupStaleSessions(): Promise<void> {
  const now = Date.now();
  for (const [sessionId, session] of sessions.entries()) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      log(`Expiring stale session ${sessionId}`);
      await cleanupSession(sessionId);
    }
  }

  try {
    await mkdir(TEMP_ROOT, { recursive: true });
    const dirs = await readdir(TEMP_ROOT);
    for (const dir of dirs) {
      if (!isValidSessionId(dir)) {
        await rm(path.join(TEMP_ROOT, dir), { recursive: true, force: true }).catch(() => {});
        continue;
      }
      if (!sessions.has(dir)) {
        const dirPath = path.join(TEMP_ROOT, dir);
        const dirStat = await stat(dirPath).catch(() => null);
        if (dirStat && now - dirStat.mtimeMs > SESSION_TTL_MS) {
          await rm(dirPath, { recursive: true, force: true }).catch(() => {});
        }
      }
    }
  } catch {
    // temp root may not exist yet
  }
}

export async function initUploadSession(input: InitSessionInput): Promise<UploadSession> {
  await cleanupStaleSessions();

  const { fileName, fileSize, totalChunks, mimeType, defaultCategoryId, status } = input;

  if (!fileName || fileSize <= 0 || totalChunks <= 0) {
    throw new Error("Invalid upload parameters");
  }

  if (fileSize > MAX_ZIP_SIZE) {
    throw new Error(`ZIP file exceeds ${Math.round(MAX_ZIP_SIZE / 1024 / 1024)}MB limit.`);
  }

  if (!isValidZipFile(fileName, mimeType)) {
    throw new Error("Invalid file. Only .zip files are allowed.");
  }

  const expectedChunks = Math.ceil(fileSize / CHUNK_SIZE);
  if (totalChunks !== expectedChunks) {
    throw new Error(`Chunk count mismatch. Expected ${expectedChunks}, got ${totalChunks}.`);
  }

  const sessionId = uuidv4();
  const sessionDir = getSessionDir(sessionId);
  await mkdir(sessionDir, { recursive: true });

  const session: UploadSession = {
    sessionId,
    fileName,
    fileSize,
    totalChunks,
    mimeType,
    defaultCategoryId,
    status: status || "Active",
    receivedChunks: new Set(),
    mergeStarted: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    phase: "uploading",
    phaseMessage: "Uploading chunks",
    progress: 0,
  };

  sessions.set(sessionId, session);
  log(`Created upload session ${sessionId}`, {
    fileName,
    fileSize,
    totalChunks,
  });

  return session;
}

export function getUploadSession(sessionId: string): UploadSession | null {
  if (!isValidSessionId(sessionId)) return null;
  const session = sessions.get(sessionId);
  if (!session) return null;

  if (Date.now() - session.updatedAt > SESSION_TTL_MS) {
    void cleanupSession(sessionId);
    return null;
  }

  return session;
}

async function verifyChunkOnDisk(
  session: UploadSession,
  chunkIndex: number
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const chunkPath = getChunkPath(session.sessionId, chunkIndex);
  const chunkStat = await stat(chunkPath).catch(() => null);
  if (!chunkStat) {
    return { ok: false, reason: `missing file chunk-${chunkIndex}` };
  }

  const expectedSize = expectedChunkSize(session, chunkIndex);
  if (chunkStat.size !== expectedSize) {
    return {
      ok: false,
      reason: `corrupted chunk-${chunkIndex}: expected ${expectedSize} bytes, got ${chunkStat.size}`,
    };
  }

  return { ok: true };
}

export async function verifyAllChunksOnDisk(session: UploadSession): Promise<number[]> {
  const missing: number[] = [];
  const corrupted: string[] = [];

  for (let i = 0; i < session.totalChunks; i++) {
    const result = await verifyChunkOnDisk(session, i);
    if (!result.ok) {
      if (result.reason.startsWith("missing")) {
        missing.push(i);
      } else {
        corrupted.push(result.reason);
      }
    }
  }

  if (corrupted.length > 0) {
    throw new Error(`Corrupted chunks detected: ${corrupted.slice(0, 3).join("; ")}`);
  }

  return missing;
}

export async function saveChunk(
  sessionId: string,
  chunkIndex: number,
  chunkData: Buffer
): Promise<SessionStatus> {
  const session = getUploadSession(sessionId);
  if (!session) {
    throw new Error("Upload session not found or expired. Please start a new upload.");
  }

  if (session.phase !== "uploading" && session.phase !== "failed") {
    throw new Error("Upload session is no longer accepting chunks.");
  }

  if (session.mergeStarted) {
    throw new Error("Upload session is being merged. Cannot accept new chunks.");
  }

  if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
    throw new Error(`Invalid chunk index: ${chunkIndex}. Expected 0-${session.totalChunks - 1}.`);
  }

  if (chunkData.length === 0) {
    throw new Error("Chunk data is empty");
  }

  const maxChunkSize = expectedChunkSize(session, chunkIndex);
  const isLastChunk = chunkIndex === session.totalChunks - 1;

  if (chunkData.length > maxChunkSize) {
    throw new Error(`Chunk ${chunkIndex} exceeds maximum allowed size (${maxChunkSize} bytes)`);
  }

  if (!isLastChunk && chunkData.length !== CHUNK_SIZE) {
    throw new Error(`Chunk ${chunkIndex} must be exactly ${CHUNK_SIZE} bytes`);
  }

  if (isLastChunk && chunkData.length !== maxChunkSize) {
    throw new Error(
      `Last chunk ${chunkIndex} must be exactly ${maxChunkSize} bytes, received ${chunkData.length}`
    );
  }

  const chunkPath = getChunkPath(sessionId, chunkIndex);

  if (session.receivedChunks.has(chunkIndex)) {
    const existing = await verifyChunkOnDisk(session, chunkIndex);
    if (existing.ok) {
      log(`Chunk ${chunkIndex} already uploaded for session ${sessionId}, idempotent skip`);
    } else {
      await writeChunkToDisk(chunkPath, chunkData);
      session.receivedChunks.add(chunkIndex);
    }
  } else {
    await writeChunkToDisk(chunkPath, chunkData);
    session.receivedChunks.add(chunkIndex);
  }

  if (session.phase === "failed") {
    session.phase = "uploading";
    session.error = undefined;
  }

  session.updatedAt = Date.now();
  session.progress = Math.round((session.receivedChunks.size / session.totalChunks) * 70);
  session.phaseMessage = `Uploading chunks (${session.receivedChunks.size}/${session.totalChunks})`;

  log(`Saved chunk ${chunkIndex}/${session.totalChunks - 1} for session ${sessionId}`, {
    size: chunkData.length,
    progress: session.progress,
  });

  return getSessionStatus(session);
}

export function validateZipMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)} seconds.`));
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function mergeChunksToFile(session: UploadSession, outputPath: string): Promise<void> {
  updateSessionPhase(session, "merging", "Merging chunks", 75);

  try {
    for (let i = 0; i < session.totalChunks; i++) {
      const chunkPath = getChunkPath(session.sessionId, i);
      const expectedSize = expectedChunkSize(session, i);
      const chunkStat = await stat(chunkPath).catch(() => null);
      if (!chunkStat) {
        throw new MissingChunksError([i]);
      }
      if (chunkStat.size !== expectedSize) {
        throw new Error(
          `Corrupted chunk-${i}: expected ${expectedSize} bytes, got ${chunkStat.size} bytes`
        );
      }

      const data = await readFile(chunkPath);
      if (i === 0) {
        await writeFile(outputPath, data);
      } else {
        await appendFile(outputPath, data);
      }

      updateSessionPhase(
        session,
        "merging",
        `Merging chunks (${i + 1}/${session.totalChunks})`,
        75 + Math.round(((i + 1) / session.totalChunks) * 5)
      );
    }
  } catch (err) {
    await rm(outputPath, { force: true }).catch(() => {});
    throw err;
  }

  const mergedStat = await stat(outputPath);
  if (mergedStat.size !== session.fileSize) {
    await rm(outputPath, { force: true }).catch(() => {});
    throw new Error(
      `Merged file size mismatch: expected ${session.fileSize} bytes, got ${mergedStat.size} bytes.`
    );
  }

  log(`Merged ${session.totalChunks} chunks for session ${session.sessionId}`, {
    size: mergedStat.size,
  });
}

async function validateMergedZipFile(session: UploadSession, mergedPath: string): Promise<void> {
  updateSessionPhase(session, "validating", "Validating ZIP", 85);

  const handle = await open(mergedPath, "r");
  try {
    const header = Buffer.alloc(4);
    await handle.read(header, 0, 4, 0);
    if (!validateZipMagicBytes(header)) {
      throw new Error("Invalid or corrupted ZIP file. The file does not appear to be a valid ZIP archive.");
    }
  } finally {
    await handle.close();
  }

  try {
    const zip = new AdmZip(mergedPath);
    const entries = zip.getEntries();
    if (entries.length === 0) {
      throw new Error("ZIP file is empty or contains no entries.");
    }
    log(`ZIP validated for session ${session.sessionId}`, { entries: entries.length });
  } catch (err) {
    if (err instanceof Error && err.message.includes("Invalid or corrupted")) {
      throw err;
    }
    throw new Error("Invalid or corrupted ZIP file. Unable to read archive contents.");
  }
}

async function doCompleteUploadSession(sessionId: string): Promise<{
  session: UploadSession;
  result: ZipUploadResult;
}> {
  const session = getUploadSession(sessionId);
  if (!session) {
    throw new Error("Upload session not found or expired. Please start a new upload.");
  }

  if (session.phase === "completed" && session.result) {
    return { session, result: session.result };
  }

  if (
    session.mergeStarted &&
    session.phase !== "failed" &&
    session.phase !== "completed"
  ) {
    throw new MergeInProgressError();
  }

  if (session.phase !== "uploading" && session.phase !== "failed") {
    throw new Error("Upload session is already being processed.");
  }

  const startTime = Date.now();
  const checkTimeout = () => {
    if (Date.now() - startTime > MAX_COMPLETE_DURATION_MS) {
      throw new Error("Upload processing timed out after 10 minutes. Please try again.");
    }
  };

  session.mergeStarted = true;
  session.error = undefined;
  session.updatedAt = Date.now();

  const mergedPath = getMergedPath(session.sessionId);

  try {
    await syncSessionChunksFromDisk(session);
    const missingOnDisk = await verifyAllChunksOnDisk(session);
    if (missingOnDisk.length > 0 || session.receivedChunks.size !== session.totalChunks) {
      const missingSet = new Set(missingOnDisk);
      for (let i = 0; i < session.totalChunks; i++) {
        if (!session.receivedChunks.has(i)) missingSet.add(i);
      }
      throw new MissingChunksError(Array.from(missingSet).sort((a, b) => a - b));
    }

    checkTimeout();
    await rm(mergedPath, { force: true }).catch(() => {});
    await withTimeout(
      mergeChunksToFile(session, mergedPath),
      MAX_MERGE_DURATION_MS,
      "Merge"
    );

    checkTimeout();
    await validateMergedZipFile(session, mergedPath);

    checkTimeout();
    updateSessionPhase(session, "extracting", "Extracting files", 90);

    const result = await processZipUpload(mergedPath, {
      defaultCategoryId: session.defaultCategoryId,
      status: session.status,
      onPhase: (phase) => {
        checkTimeout();
        if (phase === "extracting") {
          updateSessionPhase(session, "extracting", "Extracting files", 90);
        } else if (phase === "saving") {
          updateSessionPhase(session, "processing", "Processing sounds", 95);
        }
      },
    });

    updateSessionPhase(session, "completed", "Completed", 100);
    session.result = result;
    log(`Upload completed for session ${sessionId}`, {
      imported: result.imported.length,
      skipped: result.skipped.length,
      failed: result.failed.length,
    });

    await cleanupChunkFiles(sessionId);
    await cleanupSession(sessionId);

    return { session, result };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process ZIP upload";
    session.phase = "failed";
    session.phaseMessage = "Failed";
    session.error = message;
    session.progress = 0;
    session.mergeStarted = false;
    session.updatedAt = Date.now();
    logError(`Upload failed for session ${sessionId}`, err);
    await rm(mergedPath, { force: true }).catch(() => {});
    throw err instanceof Error ? err : new Error(message);
  }
}

export async function completeUploadSession(sessionId: string): Promise<{
  session: UploadSession;
  result: ZipUploadResult;
}> {
  const existing = completeLocks.get(sessionId);
  if (existing) {
    return existing;
  }

  const promise = doCompleteUploadSession(sessionId).finally(() => {
    completeLocks.delete(sessionId);
  });

  completeLocks.set(sessionId, promise);
  return promise;
}
