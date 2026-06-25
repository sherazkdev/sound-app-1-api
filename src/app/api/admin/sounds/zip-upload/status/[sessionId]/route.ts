import { NextRequest } from "next/server";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import {
  getUploadSession,
  getSessionStatus,
  isValidSessionId,
  syncSessionChunksFromDisk,
} from "@/lib/zip-chunk-upload";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { sessionId } = await params;

  if (!isValidSessionId(sessionId)) {
    return apiError("Invalid session ID", 400);
  }

  const session = getUploadSession(sessionId);
  if (!session) {
    return apiError("Upload session not found or expired", 404);
  }

  try {
    if (session.phase === "uploading" || session.phase === "failed") {
      await syncSessionChunksFromDisk(session);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to verify chunks";
    return apiError(message, 400);
  }

  return apiSuccess(getSessionStatus(session));
}
