import type { NextRequest } from "next/server";
import { handleTikTokOAuthCallback } from "@/lib/tiktokCallback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Redirect URI для TikTok Login Kit (Web):
 * https://flonex.vercel.app/api/auth/tiktok/callback
 */
export async function GET(request: NextRequest) {
  return handleTikTokOAuthCallback(request);
}
