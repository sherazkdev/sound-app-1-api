import { Sound, SoundCategory } from "@/models";
import { formatSound, formatCategory } from "./mongo-helpers";

export async function getNextSoundOrder(categoryId: string): Promise<number> {
  const latest = await Sound.findOne({ categoryId })
    .sort({ order: -1 })
    .select("order")
    .lean();
  return (latest?.order ?? 0) + 1;
}

export async function getNextCategoryOrder(): Promise<number> {
  const latest = await SoundCategory.findOne()
    .sort({ order: -1 })
    .select("order")
    .lean();
  return (latest?.order ?? 0) + 1;
}

export async function reorderSounds(categoryId: string, orderedIds: string[]) {
  const sounds = await Sound.find({ categoryId }).select("_id").sort({ order: 1 }).lean();
  const existingIds = new Set(sounds.map((s) => String(s._id)));

  if (orderedIds.length !== existingIds.size) {
    throw new Error("Invalid reorder payload: count mismatch");
  }
  for (const id of orderedIds) {
    if (!existingIds.has(id)) {
      throw new Error("Invalid reorder payload: unknown sound id");
    }
  }

  await Sound.bulkWrite(
    orderedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { order: index + 1 } },
      },
    }))
  );

  const updated = await Sound.find({ categoryId })
    .populate({ path: "categoryId", select: "name slug" })
    .sort({ order: 1, createdAt: 1 })
    .lean();

  return updated.map((s) => formatSound(s));
}

export async function reorderCategories(orderedIds: string[]) {
  const categories = await SoundCategory.find().select("_id").sort({ order: 1 }).lean();
  const existingIds = new Set(categories.map((c) => String(c._id)));

  if (orderedIds.length !== existingIds.size) {
    throw new Error("Invalid reorder payload: count mismatch");
  }
  for (const id of orderedIds) {
    if (!existingIds.has(id)) {
      throw new Error("Invalid reorder payload: unknown category id");
    }
  }

  await SoundCategory.bulkWrite(
    orderedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { order: index + 1 } },
      },
    }))
  );

  const updated = await SoundCategory.find()
    .sort({ order: 1 })
    .lean();

  return Promise.all(
    updated.map(async (cat) => {
      const soundCount = await Sound.countDocuments({ categoryId: cat._id });
      return formatCategory(cat, soundCount);
    })
  );
}

export async function normalizeCategoryOrders() {
  const categories = await SoundCategory.find().sort({ order: 1, name: 1 }).lean();
  if (categories.length === 0) return;

  await SoundCategory.bulkWrite(
    categories.map((cat, index) => ({
      updateOne: {
        filter: { _id: cat._id },
        update: { $set: { order: index + 1 } },
      },
    }))
  );
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
}

export const soundSort = { order: 1 as const, createdAt: 1 as const };
export const categorySort = { order: 1 as const, name: 1 as const };
