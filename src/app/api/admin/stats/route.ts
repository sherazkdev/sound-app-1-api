import { connectDB } from "@/lib/mongodb";
import { Sound, SoundCategory, AppSettings } from "@/models";
import { requireAdmin, apiSuccess } from "@/lib/api-utils";
import { ensureAppSettings } from "@/lib/api-key";

export async function GET() {
  const authError = await requireAdmin();
  if (authError) return authError;

  await connectDB();
  await ensureAppSettings();

  const [total, active, inactive, categories, storageAgg, settings] = await Promise.all([
    Sound.countDocuments(),
    Sound.countDocuments({ status: "Active" }),
    Sound.countDocuments({ status: "Inactive" }),
    SoundCategory.countDocuments(),
    Sound.aggregate([{ $group: { _id: null, total: { $sum: "$fileSize" } } }]),
    AppSettings.findById("default").lean(),
  ]);

  const storageUsed = (storageAgg[0] as { total?: number } | undefined)?.total || 0;

  return apiSuccess({
    totalSounds: total,
    activeSounds: active,
    inactiveSounds: inactive,
    totalCategories: categories,
    storageUsed,
    apiStatus: "Active",
    totalApiRequests: settings?.totalRequests || 0,
  });
}
