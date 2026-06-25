import { NextRequest } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { Sound, SoundCategory } from "@/models";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { saveUploadedAudio } from "@/lib/upload";
import { getNextSoundOrder, soundSort } from "@/lib/sounds";
import { buildSoundFilter, formatSound } from "@/lib/mongo-helpers";

export async function GET(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50")));
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") ||("");
    const categoryId = searchParams.get("categoryId") || "";

    const filter = buildSoundFilter({ status, categoryId, search });

    const [raw, total] = await Promise.all([
      Sound.find(filter)
        .populate({ path: "categoryId", select: "name slug" })
        .sort(soundSort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Sound.countDocuments(filter),
    ]);

    const sounds = raw.map((s) => formatSound(s));

    return apiSuccess({ sounds, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to list sounds";
    return apiError(message, 500);
  }
}

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  try {
    const formData = await request.formData();
    const name = formData.get("name") as string;
    const status = (formData.get("status") as string) || "Active";
    const categoryId = formData.get("categoryId") as string;
    const file = formData.get("file") as File;

    if (!categoryId) return apiError("Category is required");
    if (!file) return apiError("Audio file is required");

    const category = await SoundCategory.findById(categoryId).lean();
    if (!category) return apiError("Category not found", 403);

    const uploaded = await saveUploadedAudio(file, category.slug, name);
    const order = await getNextSoundOrder(categoryId);

    const sound = await Sound.create({
      name: uploaded.name,
      url: uploaded.url,
      fileName: uploaded.fileName,
      fileSize: uploaded.fileSize,
      mimeType: uploaded.mimeType,
      status,
      categoryId: new Types.ObjectId(categoryId),
      order,
    });

    const populated = await Sound.findById(sound._id)
      .populate({ path: "categoryId", select: "name slug" })
      .lean();

    return apiSuccess(formatSound(populated!), 201);
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to create sound";
    return apiError(message, 500);
  }
}
