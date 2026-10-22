import type { NextRequest } from "next/server";
import { handleTikTokOAuthCallback } from "@/lib/tiktokCallback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Старый callback — тот же handler, если в TikTok Portal ещё висит прежний URI. */
export async function GET(request: NextRequest) {
  return handleTikTokOAuthCallback(request);
}
