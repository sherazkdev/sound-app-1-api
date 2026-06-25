import AdmZip from "adm-zip";
import { copyFile, mkdir, rm, writeFile, stat } from "fs/promises";
import path from "path";
import os from "os";
import { v4 as uuidv4 } from "uuid";
import { Types } from "mongoose";
import { connectDB } from "./mongodb";
import { Sound, SoundCategory } from "@/models";
import {
  ensureUploadDir,
  formatSoundNameFromFileName,
  formatCategoryNameFromSlug,
  getAudioMimeType,
  isValidAudioFile,
} from "./upload";
import { buildSoundPublicUrl } from "./sound-url";
import { getNextSoundOrder, getNextCategoryOrder, slugify } from "./sounds";

export const MAX_ZIP_SIZE = 500 * 1024 * 1024; // 500MB
export const ZIP_AUDIO_EXTENSIONS = ["mp3", "wav", "ogg", "m4a"];

const IGNORED_FILE_NAMES = new Set([
  ".ds_store",
  "thumbs.db",
  "desktop.ini",
]);

const IGNORED_DIR_NAMES = new Set([
  "__macosx",
  ".git",
  "node_modules",
  "__pycache__",
]);

export interface ZipUploadOptions {
  defaultCategoryId?: string;
  status?: string;
  onPhase?: (phase: "extracting" | "saving") => void;
}

export interface ZipFileResult {
  path: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  soundId?: string;
}

export interface ZipSkippedFile {
  path: string;
  reason: string;
}

export interface ZipFailedFile {
  path: string;
  error: string;
}

export interface ZipUploadResult {
  imported: ZipFileResult[];
  skipped: ZipSkippedFile[];
  failed: ZipFailedFile[];
  categoriesCreated: string[];
  categoriesUsed: string[];
  totalFilesInZip: number;
  audioFilesFound: number;
}

export function isValidZipFile(fileName: string, mimeType?: string): boolean {
  const ext = path.extname(fileName).toLowerCase();
  if (ext !== ".zip") return false;
  if (mimeType && mimeType !== "application/zip" && mimeType !== "application/x-zip-compressed" && mimeType !== "application/octet-stream") {
    return false;
  }
  return true;
}

export function isZipAudioExtension(fileName: string): boolean {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  return ZIP_AUDIO_EXTENSIONS.includes(ext);
}

export function isSafeZipEntryPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) return false;
  if (/^[a-zA-Z]:/.test(normalized)) return false;
  const segments = normalized.split("/");
  for (const segment of segments) {
    if (segment === ".." || segment === ".") return false;
  }
  return true;
}

export function shouldIgnoreZipEntry(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, "/");
  const parts = normalized.split("/").filter(Boolean);
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (IGNORED_DIR_NAMES.has(lower)) return true;
    if (IGNORED_FILE_NAMES.has(lower)) return true;
    if (lower.startsWith("._")) return true;
  }
  return false;
}

export function stripCommonRootFolder(relativePaths: string[]): string[] {
  if (relativePaths.length === 0) return relativePaths;
  const splitPaths = relativePaths.map((p) => p.replace(/\\/g, "/").split("/").filter(Boolean));
  const firstSegment = splitPaths[0][0];
  if (!firstSegment) return relativePaths;
  const allShareRoot = splitPaths.every((parts) => parts.length > 1 && parts[0] === firstSegment);
  if (!allShareRoot) return relativePaths;
  return splitPaths.map((parts) => parts.slice(1).join("/"));
}

export function getCategorySlugFromRelativePath(relativePath: string): string | null {
  const normalized = relativePath.replace(/\\/g, "/");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length <= 1) return null;
  return slugify(parts[0]);
}

async function ensureCategoryBySlug(slug: string): Promise<{ id: string; slug: string; name: string; created: boolean }> {
  const existing = await SoundCategory.findOne({ slug }).lean();
  if (existing) {
    return { id: String(existing._id), slug: existing.slug, name: existing.name, created: false };
  }
  const order = await getNextCategoryOrder();
  const name = formatCategoryNameFromSlug(slug);
  const category = await SoundCategory.create({ name, slug, order, status: "Active" });
  return { id: String(category._id), slug: category.slug, name: category.name, created: true };
}

async function resolveCategoryId(
  categorySlug: string | null,
  defaultCategoryId: string | undefined,
  categoriesCreated: Set<string>
): Promise<{ id: string; slug: string; name: string }> {
  if (categorySlug) {
    const cat = await ensureCategoryBySlug(categorySlug);
    if (cat.created) categoriesCreated.add(cat.slug);
    return { id: cat.id, slug: cat.slug, name: cat.name };
  }
  if (!defaultCategoryId) {
    throw new Error("ZIP contains files at root level. Please select a default category.");
  }
  const category = await SoundCategory.findById(defaultCategoryId).lean();
  if (!category) throw new Error("Selected default category not found.");
  return { id: String(category._id), slug: category.slug, name: category.name };
}

async function isDuplicateSound(categoryId: string, name: string): Promise<boolean> {
  const existing = await Sound.findOne({
    categoryId: new Types.ObjectId(categoryId),
    name,
  }).lean();
  return !!existing;
}

async function saveExtractedAudio(
  sourcePath: string,
  originalFileName: string,
  categorySlug: string
): Promise<{ url: string; fileName: string; fileSize: number; mimeType: string; name: string }> {
  await ensureUploadDir(categorySlug);
  const ext = path.extname(originalFileName).slice(1).toLowerCase() || "mp3";
  const storedName = `${uuidv4()}.${ext}`;
  const destPath = path.join(process.cwd(), "public", "uploads", "sounds", categorySlug, storedName);
  const publicUrl = buildSoundPublicUrl(categorySlug, storedName);
  await copyFile(sourcePath, destPath);
  const fileStat = await stat(destPath);
  return {
    url: publicUrl,
    fileName: `${categorySlug}/${storedName}`.replace(/\\/g, "/"),
    fileSize: fileStat.size,
    mimeType: getAudioMimeType(originalFileName),
    name: formatSoundNameFromFileName(originalFileName),
  };
}

export async function extractZipSafely(
  zip: AdmZip,
  extractDir: string
): Promise<{ entries: string[]; ignored: ZipSkippedFile[] }> {
  await mkdir(extractDir, { recursive: true });

  const entries = zip.getEntries();
  const extractedPaths: string[] = [];
  const ignored: ZipSkippedFile[] = [];

  for (const entry of entries) {
    if (entry.isDirectory) continue;

    const rawName = entry.entryName.replace(/\\/g, "/");
    if (!isSafeZipEntryPath(rawName)) {
      ignored.push({ path: rawName, reason: "Unsafe path (path traversal blocked)" });
      continue;
    }
    if (shouldIgnoreZipEntry(rawName)) {
      ignored.push({ path: rawName, reason: "Ignored system or hidden file" });
      continue;
    }
    if (!isZipAudioExtension(rawName)) {
      ignored.push({ path: rawName, reason: "Not a supported audio file (.mp3, .wav, .ogg, .m4a)" });
      continue;
    }

    const destPath = path.join(extractDir, ...rawName.split("/"));
    const destDir = path.dirname(destPath);
    const resolvedDest = path.resolve(destPath);
    const resolvedExtract = path.resolve(extractDir);

    if (!resolvedDest.startsWith(resolvedExtract + path.sep) && resolvedDest !== resolvedExtract) {
      ignored.push({ path: rawName, reason: "Unsafe path (outside extract directory)" });
      continue;
    }

    await mkdir(destDir, { recursive: true });
    await writeFile(destPath, entry.getData());
    extractedPaths.push(rawName);
  }

  return { entries: extractedPaths, ignored };
}

const IMPORT_CONCURRENCY = 5;

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let index = 0;
  async function next(): Promise<void> {
    while (index < items.length) {
      const current = index++;
      await worker(items[current], current);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => next())
  );
}

function openZipSource(zipSource: Buffer | string): AdmZip {
  return typeof zipSource === "string" ? new AdmZip(zipSource) : new AdmZip(zipSource);
}

export async function processZipUpload(
  zipSource: Buffer | string,
  options: ZipUploadOptions = {}
): Promise<ZipUploadResult> {
  const status = options.status || "Active";
  const tempRoot = path.join(os.tmpdir(), `sounds-zip-${uuidv4()}`);
  const extractDir = path.join(tempRoot, "extracted");

  const result: ZipUploadResult = {
    imported: [],
    skipped: [],
    failed: [],
    categoriesCreated: [],
    categoriesUsed: [],
    totalFilesInZip: 0,
    audioFilesFound: 0,
  };

  const categoriesCreatedSet = new Set<string>();
  const categoriesUsedSet = new Set<string>();
  const categoryCache = new Map<string, { id: string; slug: string; name: string }>();
  const orderCounters = new Map<string, number>();

  try {
    await connectDB();
    const zip = openZipSource(zipSource);
    result.totalFilesInZip = zip.getEntries().filter((e) => !e.isDirectory).length;

    options.onPhase?.("extracting");
    const { entries, ignored } = await extractZipSafely(zip, extractDir);
    result.skipped.push(...ignored);
    result.audioFilesFound = entries.length;

    if (entries.length === 0) {
      throw new Error("No valid audio files found in ZIP. Supported formats: .mp3, .wav, .ogg, .m4a");
    }

    const normalizedEntries = stripCommonRootFolder(entries);
    const entryPairs = entries.map((originalPath, index) => ({
      originalPath,
      normalizedPath: normalizedEntries[index] ?? originalPath,
    }));
    const hasRootLevelFiles = entryPairs.some(({ normalizedPath }) => !normalizedPath.includes("/"));
    if (hasRootLevelFiles && !options.defaultCategoryId) {
      throw new Error("ZIP contains audio files at root level. Please select a default category.");
    }

    const sortedPairs = [...entryPairs].sort((a, b) =>
      a.normalizedPath.localeCompare(b.normalizedPath)
    );

    // Pre-resolve categories and assign order sequentially (required for ordering).
    type ImportTask = {
      originalPath: string;
      normalizedPath: string;
      fileName: string;
      category: { id: string; slug: string; name: string };
      order: number;
      soundName: string;
    };

    const tasks: ImportTask[] = [];

    for (const { originalPath, normalizedPath } of sortedPairs) {
      const fileName = path.basename(normalizedPath);
      const categorySlugFromPath = getCategorySlugFromRelativePath(normalizedPath);
      const cacheKey = categorySlugFromPath || `default:${options.defaultCategoryId}`;

      let category = categoryCache.get(cacheKey);
      if (!category) {
        const resolved = await resolveCategoryId(
          categorySlugFromPath,
          options.defaultCategoryId,
          categoriesCreatedSet
        );
        category = resolved;
        categoryCache.set(cacheKey, category);
        orderCounters.set(category.id, await getNextSoundOrder(category.id));
      }

      categoriesUsedSet.add(category.slug);

      const soundName = formatSoundNameFromFileName(fileName);
      if (await isDuplicateSound(category.id, soundName)) {
        result.skipped.push({
          path: normalizedPath,
          reason: `Duplicate sound already exists in category "${category.name}"`,
        });
        continue;
      }

      const order = orderCounters.get(category.id)!;
      orderCounters.set(category.id, order + 1);

      tasks.push({
        originalPath,
        normalizedPath,
        fileName,
        category,
        order,
        soundName,
      });
    }

    options.onPhase?.("saving");

    await runPool(tasks, IMPORT_CONCURRENCY, async (task) => {
      try {
        const sourcePath = path.join(extractDir, ...task.originalPath.split("/"));
        const uploaded = await saveExtractedAudio(sourcePath, task.fileName, task.category.slug);

        const sound = await Sound.create({
          name: uploaded.name,
          url: uploaded.url,
          fileName: uploaded.fileName,
          fileSize: uploaded.fileSize,
          mimeType: uploaded.mimeType,
          order: task.order,
          status,
          categoryId: new Types.ObjectId(task.category.id),
        });

        result.imported.push({
          path: task.normalizedPath,
          name: sound.name,
          categorySlug: task.category.slug,
          categoryName: task.category.name,
          soundId: String(sound._id),
        });
      } catch (err) {
        result.failed.push({
          path: task.normalizedPath,
          error: err instanceof Error ? err.message : "Failed to import file",
        });
      }
    });

    result.imported.sort((a, b) => a.path.localeCompare(b.path));

    result.categoriesCreated = Array.from(categoriesCreatedSet);
    result.categoriesUsed = Array.from(categoriesUsedSet);

    if (result.imported.length === 0 && result.failed.length > 0) {
      throw new Error(
        `All ${result.failed.length} file(s) failed to import. First error: ${result.failed[0].error}`
      );
    }

    return result;
  } finally {
    await rm(tempRoot, { recursive: true, force: true }).catch(() => {});
  }
}
