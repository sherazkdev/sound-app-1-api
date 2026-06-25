import { NextRequest } from "next/server";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { cleanupSession, getUploadSession, isValidSessionId } from "@/lib/zip-chunk-upload";

export const runtime = "nodejs";

export async function DELETE(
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

  await cleanupSession(sessionId);
  return apiSuccess({ message: "Upload session cancelled and cleaned up" });
}
