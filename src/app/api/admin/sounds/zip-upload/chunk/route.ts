import { NextRequest } from "next/server";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { saveChunk } from "@/lib/zip-chunk-upload";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    const formData = await request.formData();
    const sessionId = formData.get("sessionId") as string | null;
    const chunkIndexRaw = formData.get("chunkIndex") as string | null;
    const chunk = formData.get("chunk") as File | null;

    if (!sessionId) return apiError("sessionId is required");
    if (chunkIndexRaw === null || chunkIndexRaw === "") return apiError("chunkIndex is required");
    if (!chunk) return apiError("chunk data is required");

    const chunkIndex = parseInt(chunkIndexRaw, 10);
    if (Number.isNaN(chunkIndex)) return apiError("chunkIndex must be a number");

    const buffer = Buffer.from(await chunk.arrayBuffer());
    const status = await saveChunk(sessionId, chunkIndex, buffer);

    return apiSuccess(status);
  } catch (err) {
    console.error("[zip-upload] Chunk error:", err);
    const message = err instanceof Error ? err.message : "Failed to upload chunk";
    return apiError(message, 400);
  }
}
