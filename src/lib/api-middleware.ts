import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  validateApiKey,
  incrementApiRequests,
  checkRateLimit,
  ensureAppSettings,
} from "@/lib/api-key";

export async function validateApiKeyMiddleware(
  request: NextRequest
): Promise<NextResponse | null> {
  await connectDB();
  await ensureAppSettings();

  const apiKey = request.headers.get("x-api-key");
  const isValid = await validateApiKey(apiKey);

  if (!isValid) {
    return NextResponse.json(
      { success: false, message: "Invalid or missing API key" },
      { status: 401 }
    );
  }

  const withinLimit = await checkRateLimit();
  if (!withinLimit) {
    return NextResponse.json(
      { success: false, message: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || undefined;
  await incrementApiRequests(request.nextUrl.pathname, request.method, ip || undefined);

  return null;
}
