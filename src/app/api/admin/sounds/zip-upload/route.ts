import { requireAdmin, apiError } from "@/lib/api-utils";

export const runtime = "nodejs";

export async function POST() {
  const authError = await requireAdmin();
  if (authError) return authError;

  return apiError(
    "Direct single-request ZIP upload is no longer supported. Use the chunk-based upload flow.",
    410
  );
}
