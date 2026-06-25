import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { Sound, SoundCategory } from "@/models";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { saveUploadedAudio, deleteAudioFile } from "@/lib/upload";
import { formatSound } from "@/lib/mongo-helpers";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    await connectDB();

    const { id } = await params;
    const sound = await Sound.findById(id)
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

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  const { id } = await params;
  const existing = await Sound.findById(id)
    .populate({ path: "categoryId", select: "name slug" })
    .lean();
  if (!existing) return apiError("Sound not found", 403);

  try {
    const formData = await request.formData();
    const name = formData.get("name") as string | null;
    const status = formData.get("status") as string | null;
    const categoryId = formData.get("categoryId") as string | null;
    const order = formData.get("order") as string | null;
    const file = formData.get("file") as File | null;

    const updateData: Record<string, unknown> = {};
    if (name?.trim()) updateData.name = name.trim();
    if (status) updateData.status = status;
    if (order) updateData.order = parseInt(order, 10);

    const existingCat = existing.categoryId as { slug?: string; _id?: unknown };
    let categorySlug = existingCat?.slug || "";

    if (categoryId && categoryId !== String(existingCat?._id ?? existing.categoryId)) {
      const category = await SoundCategory.findById(categoryId).lean();
      if (!category) return apiError("Category not found", 403);
      updateData.categoryId = new Types.ObjectId(categoryId);
      categorySlug = category.slug;
    }

    if (file && file.size > 0) {
      const uploaded = await saveUploadedAudio(file, categorySlug, name || existing.name);
      updateData.url = uploaded.url;
      updateData.fileName = uploaded.fileName;
      updateData.fileSize = uploaded.fileSize;
      updateData.mimeType = uploaded.mimeType;
      if (!name?.trim()) updateData.name = uploaded.name;
      await deleteAudioFile(existing.fileName);
    }

    await Sound.findByIdAndUpdate(id, updateData);
    const sound = await Sound.findById(id)
      .populate({ path: "categoryId", select: "name slug" })
      .lean();

    return apiSuccess(formatSound(sound!));
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to update sound";
    return apiError(message, 500);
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
  const existing = await Sound.findById(id).lean();
  if (!existing) return apiError("Sound not found", 403);

  await Sound.findByIdAndDelete(id);
  await deleteAudioFile(existing.fileName);

  const remaining = await Sound.find({ categoryId: existing.categoryId })
    .sort({ order: 1 })
    .select("_id")
    .lean();

  await Sound.bulkWrite(
    remaining.map((s, index) => ({
      updateOne: {
        filter: { _id: s._id },
        update: { $set: { order: index + 1 } },
      },
    }))
  );

  return apiSuccess({ message: "Sound deleted" });
}
