import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { validateApiKey, ensureAppSettings, checkRateLimit, incrementApiRequests } from "@/lib/api-key";
import { getAdminSession } from "@/lib/auth";

export async function validateApiAccess(
  request: NextRequest,
  trackRequest = true
): Promise<NextResponse | null> {
  try {
    await connectDB();
  } catch (error) {
    console.error("[api-access] Database unavailable:", error);
    return NextResponse.json(
      { success: false, message: "Service temporarily unavailable" },
      { status: 503 }
    );
  }

  await ensureAppSettings();

  const session = await getAdminSession();
  if (session) return null;

  const apiKey = request.headers.get("x-api-key");
  const isValid = await validateApiKey(apiKey);

  if (!isValid) {
    return NextResponse.json(
      { success: false, message: "Invalid or missing API key" },
      { status: 401 }
    );
  }

  if (trackRequest) {
    const withinLimit = await checkRateLimit();
    if (!withinLimit) {
      return NextResponse.json(
        { success: false, message: "Rate limit exceeded" },
        { status: 429 }
      );
    }
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || undefined;
    await incrementApiRequests(request.nextUrl.pathname, request.method, ip || undefined);
  }

  return null;
}
