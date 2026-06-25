import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { SoundCategory, Sound } from "@/models";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { formatCategory, formatSound } from "@/lib/mongo-helpers";
import { slugify, soundSort, normalizeCategoryOrders } from "@/lib/sounds";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    await connectDB();

    const { id } = await params;
    const category = await SoundCategory.findById(id).lean();
    if (!category) return apiError("Category not found", 403);

    const sounds = await Sound.find({ categoryId: category._id }).sort(soundSort).lean();
    const soundCount = sounds.length;

    return apiSuccess({
      ...formatCategory(category, soundCount),
      sounds: sounds.map((s) => formatSound(s)),
    });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to get category";
    return apiError(message, 500);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  const { id } = await params;
  const existing = await SoundCategory.findById(id).lean();
  if (!existing) return apiError("Category not found", 403);

  try {
    const body = await request.json();
    const updateData: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = (body.name as string).trim();
      if (!name) return apiError("Category name is required");
      updateData.name = name;
    }
    if (body.status !== undefined) updateData.status = body.status;
    if (body.order !== undefined) updateData.order = Number(body.order);
    if (body.slug !== undefined) {
      const slug = slugify(body.slug as string);
      const slugTaken = await SoundCategory.findOne({
        slug,
        _id: { $ne: new Types.ObjectId(id) },
      }).lean();
      if (slugTaken) return apiError("Slug already in use");
      updateData.slug = slug;
    }

    const category = await SoundCategory.findByIdAndUpdate(id, updateData, { new: true }).lean();
    const soundCount = await Sound.countDocuments({ categoryId: id });

    return apiSuccess(formatCategory(category!, soundCount));
  } catch (err) {
    console.error(err);
    return apiError("Failed to update category", 500);
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  const { id } = await params;
  const existing = await SoundCategory.findById(id).lean();
  if (!existing) return apiError("Category not found", 403);

  const sounds = await Sound.find({ categoryId: id }).select("fileName").lean();
  await Sound.deleteMany({ categoryId: id });
  await SoundCategory.findByIdAndDelete(id);
  await normalizeCategoryOrders();

  const { deleteAudioFile } = await import("@/lib/upload");
  for (const sound of sounds) {
    await deleteAudioFile(sound.fileName);
  }

  return apiSuccess({ message: "Category deleted" });
}
