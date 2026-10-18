import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Кавычки и переносы из Vercel ломают JWT: Supabase отвечает Invalid API key. */
function sanitizeEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^['"]+|['"]+$/g, "").replace(/\s+/g, "");
}

function projectRefFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.split(".")[0] || null;
  } catch {
    return null;
  }
}

function readJwtPayload(token: string): { role?: string; ref?: string } | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString()) as { role?: string; ref?: string };
  } catch {
    return null;
  }
}

function adminUrl(): string {
  return sanitizeEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) || sanitizeEnv(process.env.SUPABASE_URL);
}

function adminKey(): string {
  return sanitizeEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || sanitizeEnv(process.env.SUPABASE_SERVICE_KEY);
}

/** Почему admin-клиент не создался или ключ не от того проекта. */
export function supabaseAdminIssue(): string | null {
  const url = adminUrl();
  const key = adminKey();
  if (!url) return "На сервере нет NEXT_PUBLIC_SUPABASE_URL";
  if (!key) {
    return "На сервере нет SUPABASE_SERVICE_ROLE_KEY. Добавьте её в Vercel → Environment Variables и сделайте Redeploy.";
  }

  const urlRef = projectRefFromUrl(url);
  const payload = readJwtPayload(key);
  if (!payload) {
    return "SUPABASE_SERVICE_ROLE_KEY не похож на JWT. Вставьте service_role из Supabase → Settings → API, без кавычек.";
  }
  if (payload.role && payload.role !== "service_role") {
    return `В Vercel вставлен ключ ${payload.role}, нужен именно service_role, не anon.`;
  }
  if (urlRef && payload.ref && urlRef !== payload.ref) {
    return `Ключ service_role от другого проекта Supabase (${payload.ref}), чем NEXT_PUBLIC_SUPABASE_URL (${urlRef}). Вставьте пару URL+ключ из одного проекта.`;
  }
  return null;
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (supabaseAdminIssue()) return null;

  return createClient(adminUrl(), adminKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
