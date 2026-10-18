import type { SupabaseClient } from "@supabase/supabase-js";
import { CanvaApiError, canvaClientSecret, refreshCanvaToken, type CanvaTokens } from "./canva";
import { decryptToken, encryptToken } from "./tokenCrypto";

/**
 * Токены Canva лежат в `canva_connections` шифротекстом. Строку читает и
 * пишет сам пользователь (RLS: user_id = auth.uid()).
 */
const TABLE = "canva_connections";
const CRYPTO_LABEL = "flonex:canva-token:v1";

/** Обновляем токен заранее, чтобы он не истёк посреди загрузки или экспорта. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

interface CanvaConnectionRow {
  user_id: string;
  display_name: string | null;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  scopes: string;
  connected_at: string;
}

export interface CanvaConnectionStatus {
  connected: boolean;
  displayName: string | null;
  connectedAt: string | null;
}

export class CanvaNotConnectedError extends CanvaApiError {
  constructor(message = "Canva не подключена — нажмите Connect Canva") {
    super(message, 409, "not_connected");
    this.name = "CanvaNotConnectedError";
  }
}

const encrypt = (token: string) => encryptToken(token, canvaClientSecret, CRYPTO_LABEL);
const decrypt = (token: string) => decryptToken(token, canvaClientSecret, CRYPTO_LABEL);

function canvaDbError(action: string, message: string): never {
  if (/permission denied|row-level security|42501/i.test(message)) {
    throw new Error(`${action}: откройте Supabase → SQL Editor и выполните supabase/canva_rls.sql`);
  }
  throw new Error(`${action}: ${message}`);
}

function tokenColumns(tokens: CanvaTokens) {
  return {
    access_token: encrypt(tokens.accessToken),
    refresh_token: encrypt(tokens.refreshToken),
    expires_at: tokens.expiresAt.toISOString(),
    scopes: tokens.scope,
    updated_at: new Date().toISOString(),
  };
}

export async function saveCanvaConnection(
  admin: SupabaseClient,
  userId: string,
  tokens: CanvaTokens,
  displayName: string | null
): Promise<void> {
  const { error } = await admin.from(TABLE).upsert(
    {
      user_id: userId,
      display_name: displayName,
      connected_at: new Date().toISOString(),
      ...tokenColumns(tokens),
    },
    { onConflict: "user_id" }
  );
  if (error) canvaDbError("Не удалось сохранить подключение Canva", error.message);
}

async function readConnection(admin: SupabaseClient, userId: string): Promise<CanvaConnectionRow | null> {
  const { data, error } = await admin
    .from(TABLE)
    .select("user_id, display_name, access_token, refresh_token, expires_at, scopes, connected_at")
    .eq("user_id", userId)
    .maybeSingle()
    .overrideTypes<CanvaConnectionRow | null, { merge: false }>();
  if (error) canvaDbError("Не удалось прочитать подключение Canva", error.message);
  return data;
}

export async function getCanvaStatus(admin: SupabaseClient, userId: string): Promise<CanvaConnectionStatus> {
  const row = await readConnection(admin, userId);
  return {
    connected: Boolean(row),
    displayName: row?.display_name ?? null,
    connectedAt: row?.connected_at ?? null,
  };
}

/** Удаляет подключение и возвращает refresh-токен, чтобы отозвать его в Canva. */
export async function deleteCanvaConnection(admin: SupabaseClient, userId: string): Promise<string | null> {
  const row = await readConnection(admin, userId);
  const { error } = await admin.from(TABLE).delete().eq("user_id", userId);
  if (error) canvaDbError("Не удалось отключить Canva", error.message);
  if (!row) return null;

  try {
    return decrypt(row.refresh_token);
  } catch {
    return null;
  }
}

/** Живой access-токен пользователя; при необходимости обновляет его через refresh. */
export async function getCanvaAccessToken(admin: SupabaseClient, userId: string): Promise<string> {
  const row = await readConnection(admin, userId);
  if (!row) throw new CanvaNotConnectedError();

  let accessToken: string;
  let refreshToken: string;
  try {
    accessToken = decrypt(row.access_token);
    refreshToken = decrypt(row.refresh_token);
  } catch {
    await admin.from(TABLE).delete().eq("user_id", userId);
    throw new CanvaNotConnectedError("Подключение Canva устарело — подключите аккаунт заново");
  }

  if (new Date(row.expires_at).getTime() - REFRESH_MARGIN_MS > Date.now()) {
    return accessToken;
  }

  let tokens: CanvaTokens;
  try {
    tokens = await refreshCanvaToken(refreshToken);
  } catch (error) {
    if (error instanceof CanvaApiError && (error.code === "invalid_grant" || error.status === 401)) {
      await admin.from(TABLE).delete().eq("user_id", userId);
      throw new CanvaNotConnectedError("Доступ к Canva отозван — подключите аккаунт заново");
    }
    throw error;
  }

  const { error } = await admin.from(TABLE).update(tokenColumns(tokens)).eq("user_id", userId);
  if (error) canvaDbError("Не удалось обновить токен Canva", error.message);
  return tokens.accessToken;
}
