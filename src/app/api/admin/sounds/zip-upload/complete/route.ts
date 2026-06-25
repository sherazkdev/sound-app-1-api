import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import {
  completeUploadSession,
  MissingChunksError,
  MergeInProgressError,
} from "@/lib/zip-chunk-upload";

export const runtime = "nodejs";
export const maxDuration = 600;

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    const body = await request.json();
    const { sessionId } = body;

    if (!sessionId || typeof sessionId !== "string") {
      return apiError("sessionId is required");
    }

    const { result } = await completeUploadSession(sessionId);

    const partial = result.failed.length > 0 || result.skipped.some((s) => s.reason.includes("Duplicate"));
    const message =
      result.imported.length === 0
        ? "No sounds were imported."
        : partial
          ? `Imported ${result.imported.length} sound(s) with ${result.skipped.length} skipped and ${result.failed.length} failed.`
          : `Successfully imported ${result.imported.length} sound(s).`;

    return apiSuccess(
      {
        message,
        phase: "completed",
        progress: 100,
        summary: {
          imported: result.imported.length,
          skipped: result.skipped.length,
          failed: result.failed.length,
          totalFilesInZip: result.totalFilesInZip,
          audioFilesFound: result.audioFilesFound,
          categoriesCreated: result.categoriesCreated,
          categoriesUsed: result.categoriesUsed,
        },
        imported: result.imported,
        skipped: result.skipped,
        failed: result.failed,
      },
      result.imported.length > 0 ? 201 : 200
    );
  } catch (err) {
    console.error("[zip-upload] Complete error:", err);
    const message = err instanceof Error ? err.message : "Failed to complete ZIP upload";

    if (err instanceof MissingChunksError) {
      return NextResponse.json(
        {
          success: false,
          message,
          missingChunks: err.missingIndices,
        },
        { status: 400 }
      );
    }

    if (err instanceof MergeInProgressError) {
      return apiError(message, 409);
    }

    return apiError(message, 400);
  }
}
