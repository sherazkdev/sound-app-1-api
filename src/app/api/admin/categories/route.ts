import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { SoundCategory, Sound } from "@/models";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { formatCategory, formatSound } from "@/lib/mongo-helpers";
import { categorySort, soundSort, getNextCategoryOrder, slugify } from "@/lib/sounds";

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const includeSounds = searchParams.get("includeSounds") === "true";
    const status = searchParams.get("status") || "";

    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const raw = await SoundCategory.find(filter).sort(categorySort).lean();

    const categories = await Promise.all(
      raw.map(async (cat) => {
        const soundCount = await Sound.countDocuments({ categoryId: cat._id });
        const base = formatCategory(cat, soundCount);
        if (includeSounds) {
          const sounds = await Sound.find({ categoryId: cat._id }).sort(soundSort).lean();
          return { ...base, sounds: sounds.map((s) => formatSound(s)) };
        }
        return base;
      })
    );

    return apiSuccess({ categories });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to list categories";
    return apiError(message, 500);
  }
}

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  try {
    const body = await request.json();
    const name = (body.name as string)?.trim();
    const status = (body.status as string) || "Active";

    if (!name) return apiError("Category name is required");

    const slug = slugify((body.slug as string) || name);
    const existing = await SoundCategory.findOne({ slug }).lean();
    if (existing) return apiError("A category with this slug already exists");

    const order = await getNextCategoryOrder();
    const category = await SoundCategory.create({ name, slug, status, order });

    return apiSuccess(formatCategory(category.toObject(), 0), 201);
  } catch (err) {
    console.error(err);
    return apiError("Failed to create category", 500);
  }
}
