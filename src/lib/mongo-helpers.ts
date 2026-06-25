import { Types } from "mongoose";
import { normalizeSoundUrl } from "./sound-url";

type LeanDoc = Record<string, unknown>;

export function toId(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value instanceof Types.ObjectId) return value.toString();
  if (typeof value === "object" && value !== null && "_id" in value) {
    return toId((value as LeanDoc)._id);
  }
  return String(value);
}

export function formatCategory(doc: unknown, soundCount?: number) {
  const d = doc as LeanDoc;
  return {
    id: toId(d._id),
    name: d.name as string,
    slug: d.slug as string,
    order: d.order as number,
    status: d.status as string,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    ...(soundCount !== undefined ? { _count: { sounds: soundCount } } : {}),
  };
}

export function formatSound(doc: unknown) {
  const d = doc as LeanDoc;
  const cat = d.categoryId;
  let category: { id: string; name: string; slug: string } | undefined;

  if (cat && typeof cat === "object" && cat !== null && "_id" in (cat as LeanDoc)) {
    const c = cat as LeanDoc;
    category = { id: toId(c._id), name: c.name as string, slug: c.slug as string };
  }

  const fileName = (d.fileName as string) || "";
  const url = normalizeSoundUrl((d.url as string) || "", fileName);

  return {
    id: toId(d._id),
    name: d.name as string,
    url,
    fileName,
    fileSize: d.fileSize as number,
    mimeType: d.mimeType as string,
    order: d.order as number,
    status: d.status as string,
    categoryId: category?.id ?? toId(d.categoryId),
    ...(category ? { category } : {}),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export function buildSoundFilter(params: {
  status?: string;
  categoryId?: string;
  categorySlug?: string;
  search?: string;
  activeOnly?: boolean;
}): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (params.activeOnly) filter.status = "Active";
  else if (params.status) filter.status = params.status;

  if (params.categoryId) {
    filter.categoryId = new Types.ObjectId(params.categoryId);
  }

  if (params.search) {
    filter.$or = [
      { name: { $regex: params.search, $options: "i" } },
      { fileName: { $regex: params.search, $options: "i" } },
    ];
  }

  return filter;
}
