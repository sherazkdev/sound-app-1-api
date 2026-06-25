import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { reorderSounds } from "@/lib/sounds";

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  try {
    const body = await request.json();
    const categoryId = body.categoryId as string;
    const orderedIds = body.orderedIds as string[];

    if (!categoryId) return apiError("Category ID is required");
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return apiError("orderedIds must be a non-empty array");
    }

    const sounds = await reorderSounds(categoryId, orderedIds);
    return apiSuccess({ sounds });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to reorder sounds";
    return apiError(message, 400);
  }
}
