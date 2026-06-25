import { writeFile, mkdir, unlink } from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { buildSoundPublicUrl } from "./sound-url";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "sounds");

const VALID_AUDIO_EXTENSIONS = ["mp3", "wav", "ogg", "m4a", "aac", "flac"];
const VALID_AUDIO_MIMES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/aac",
  "audio/flac",
  "application/octet-stream",
];
const MAX_AUDIO_SIZE = 50 * 1024 * 1024; // 50MB

export async function ensureUploadDir(categorySlug?: string) {
  const dir = categorySlug ? path.join(UPLOAD_DIR, categorySlug) : UPLOAD_DIR;
  await mkdir(dir, { recursive: true });
  return dir;
}

export function isValidAudioFile(fileName: string): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return VALID_AUDIO_EXTENSIONS.includes(ext || "");
}

export function isValidAudioMime(mimeType: string): boolean {
  return VALID_AUDIO_MIMES.includes(mimeType);
}

export function getAudioMimeType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase();
  const mimeMap: Record<string, string> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
  };
  return mimeMap[ext || ""] || "audio/mpeg";
}

export function formatSoundNameFromFileName(fileName: string): string {
  const base = path.parse(fileName).name;
  return base
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function formatCategoryNameFromSlug(slug: string): string {
  const nameMap: Record<string, string> = {
    fire: "Fire",
    meditation: "Meditation",
    nature: "Nature",
    ocean: "Ocean",
    sleepsound: "Sleep Sound",
    whitenoise: "White Noise",
  };
  return nameMap[slug] || slug.charAt(0).toUpperCase() + slug.slice(1);
}

export async function saveUploadedAudio(
  file: File,
  categorySlug: string,
  customName?: string
): Promise<{
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  name: string;
}> {
  if (!isValidAudioFile(file.name)) {
    throw new Error("Invalid audio format. Supported: MP3, WAV, OGG, M4A, AAC, FLAC.");
  }
  if (file.type && !isValidAudioMime(file.type)) {
    throw new Error("Invalid audio MIME type.");
  }
  if (file.size > MAX_AUDIO_SIZE) {
    throw new Error("Audio file exceeds 50MB limit.");
  }

  const dir = await ensureUploadDir(categorySlug);
  const ext = file.name.split(".").pop()?.toLowerCase() || "mp3";
  const fileName = `${uuidv4()}.${ext}`;
  const filePath = path.join(dir, fileName);
  const publicUrl = buildSoundPublicUrl(categorySlug, fileName);
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(filePath, buffer);

  return {
    url: publicUrl,
    fileName: `${categorySlug}/${fileName}`.replace(/\\/g, "/"),
    fileSize: buffer.length,
    mimeType: getAudioMimeType(file.name),
    name: customName?.trim() || formatSoundNameFromFileName(file.name),
  };
}


export async function deleteAudioFile(fileName: string): Promise<void> {
  try {
    await unlink(path.join(process.cwd(), "public", "uploads", "sounds", fileName));
  } catch {
    // file may not exist
  }
}

export function getAudioFilePath(fileName: string): string {
  const normalized = fileName.replace(/\\/g, "/").replace(/^\/+/, "");
  return path.join(process.cwd(), "public", "uploads", "sounds", normalized);
}
