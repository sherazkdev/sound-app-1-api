import { NextRequest } from "next/server";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { CHUNK_SIZE, initUploadSession } from "@/lib/zip-chunk-upload";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    const body = await request.json();
    const { fileName, fileSize, totalChunks, mimeType, defaultCategoryId, status } = body;

    if (!fileName || typeof fileSize !== "number" || typeof totalChunks !== "number") {
      return apiError("fileName, fileSize, and totalChunks are required");
    }

    const session = await initUploadSession({
      fileName,
      fileSize,
      totalChunks,
      mimeType,
      defaultCategoryId: defaultCategoryId || undefined,
      status: status || "Active",
    });

    return apiSuccess({
      sessionId: session.sessionId,
      chunkSize: CHUNK_SIZE,
      totalChunks: session.totalChunks,
    });
  } catch (err) {
    console.error("[zip-upload] Init error:", err);
    const message = err instanceof Error ? err.message : "Failed to initialize upload session";
    return apiError(message, 400);
  }
}
