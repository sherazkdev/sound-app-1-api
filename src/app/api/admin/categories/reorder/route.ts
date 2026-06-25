import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { requireAdmin, apiError, apiSuccess } from "@/lib/api-utils";
import { reorderCategories } from "@/lib/sounds";

export async function POST(request: NextRequest) {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  try {
    const body = await request.json();
    const orderedIds = body.orderedIds as string[];

    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return apiError("orderedIds must be a non-empty array");
    }

    const categories = await reorderCategories(orderedIds);
    return apiSuccess({ categories });
  } catch (err) {
    console.error(err);
    const message = err instanceof Error ? err.message : "Failed to reorder categories";
    return apiError(message, 400);
  }
}
