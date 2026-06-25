import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { SoundCategory, Sound } from "@/models";
import { apiError, apiSuccess } from "@/lib/api-utils";
import { validateApiKeyMiddleware } from "@/lib/api-middleware";
import { formatCategory, formatSound } from "@/lib/mongo-helpers";
import { soundSort } from "@/lib/sounds";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await validateApiKeyMiddleware(request);
  if (authError) return authError;

  try {
    await connectDB();

    const { id } = await params;
    const status = new URL(request.url).searchParams.get("status") || "Active";

    const category = await SoundCategory.findById(id).lean();
    if (!category) return apiError("Category not found", 403);

    const soundFilter: Record<string, unknown> = { categoryId: category._id };
    if (status) soundFilter.status = status;

    const sounds = await Sound.find(soundFilter).sort(soundSort).lean();

    return apiSuccess({
      ...formatCategory(category),
      sounds: sounds.map((s) => formatSound(s)),
    });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to get category";
    return apiError(message, 500);
  }
}
