import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Sound, SoundCategory } from "@/models";
import { apiError, apiSuccess } from "@/lib/api-utils";
import { validateApiKeyMiddleware } from "@/lib/api-middleware";
import { soundSort } from "@/lib/sounds";
import { buildSoundFilter, formatSound } from "@/lib/mongo-helpers";

export async function GET(request: NextRequest) {
  const authError = await validateApiKeyMiddleware(request);
  if (authError) return authError;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);

    // const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    // const perPage = Math.min(
    //   100,
    //   Math.max(1, parseInt(searchParams.get("per_page") || searchParams.get("limit") || "50"))
    // );
    const search = searchParams.get("search") || "";
    const categoryId = searchParams.get("categoryId") || searchParams.get("category") ||("");
    const categorySlug = searchParams.get("categorySlug") || searchParams.get("slug") || "";

    const filter = buildSoundFilter({ search, activeOnly: true });

    if (categoryId) {
      filter.categoryId = categoryId;
    } else if (categorySlug) {
      const cat = await SoundCategory.findOne({ slug: categorySlug, status: "Active" }).lean();
      if (!cat) {
        return apiSuccess({
          sounds: []
        });
      }
      filter.categoryId = cat._id;
    }

    const [raw, total] = await Promise.all([
      Sound.find(filter)
        .populate({ path: "categoryId", select: "name slug" })
        .sort(soundSort)
        // .skip((page - 1) * perPage)
        // .limit(perPage)
        .lean(),
      Sound.countDocuments(filter),
    ]);

    const sounds = raw.map((s) => formatSound(s));

    return apiSuccess({
      sounds,
      // pagination: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
    });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to list sounds";
    return apiError(message, 500);
  }
}
