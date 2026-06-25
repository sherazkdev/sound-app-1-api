import { connectDB } from "@/lib/mongodb";
import { AppSettings } from "@/models";
import { requireAdmin, apiSuccess } from "@/lib/api-utils";
import { generateApiKey } from "@/lib/api-key";

export async function POST() {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();

  const newKey = generateApiKey();
  await AppSettings.findOneAndUpdate(
    { _id: "default" },
    { apiKey: newKey },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return apiSuccess({ apiKey: newKey });
}
