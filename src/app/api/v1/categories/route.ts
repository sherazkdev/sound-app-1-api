import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { SoundCategory, Sound } from "@/models";
import { apiError, apiSuccess } from "@/lib/api-utils";
import { validateApiKeyMiddleware } from "@/lib/api-middleware";
import { categorySort, soundSort } from "@/lib/sounds";
import { formatCategory, formatSound } from "@/lib/mongo-helpers";

export async function GET(request: NextRequest) {
  const authError = await validateApiKeyMiddleware(request);
  if (authError) return authError;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const includeSounds = searchParams.get("includeSounds") !== "false";
    const status = searchParams.get("status") || "Active";

    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const raw = await SoundCategory.find(filter).sort(categorySort).lean();

    const categories = await Promise.all(
      raw.map(async (cat) => {
        if (includeSounds) {
          const sounds = await Sound.find({ categoryId: cat._id, status: "Active" })
            .populate({ path: "categoryId", select: "name slug" })
            .sort(soundSort)
            .lean();
          return {
            ...formatCategory(cat),
            sounds: sounds.map((s) => formatSound(s)),
          };
        }
        const soundCount = await Sound.countDocuments({ categoryId: cat._id, status: "Active" });
        return formatCategory(cat, soundCount);
      })
    );

    return apiSuccess({ categories });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to list categories";
    return apiError(message, 500);
  }
}
