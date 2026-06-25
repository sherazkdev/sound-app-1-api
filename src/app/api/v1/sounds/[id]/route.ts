import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Sound } from "@/models";
import { apiError, apiSuccess } from "@/lib/api-utils";
import { validateApiKeyMiddleware } from "@/lib/api-middleware";
import { formatSound } from "@/lib/mongo-helpers";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await validateApiKeyMiddleware(request);
  if (authError) return authError;

  try {
    await connectDB();

    const { id } = await params;
    const sound = await Sound.findOne({ _id: id, status: "Active" })
      .populate({ path: "categoryId", select: "name slug" })
      .lean();

    if (!sound) return apiError("Sound not found", 403);
    return apiSuccess(formatSound(sound));
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to get sound";
    return apiError(message, 500);
  }
}
