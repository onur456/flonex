import type { SupabaseClient } from "@supabase/supabase-js";
import type { MetaPage } from "./meta";
import {
  SOCIAL_PLATFORMS,
  disconnectedAccount,
  isSocialPlatform,
  type SocialAccount,
  type SocialPlatform,
} from "./social";
import { adminUpsert, getSupabaseAdmin } from "./supabaseAdmin";
import { formatSupabaseError } from "./supabaseConfig";

const TABLE = "social_accounts";

/** Токены платформ: доступны только service_role, у таблицы нет RLS-политик. */
const SECRETS_TABLE = "social_account_secrets";

interface SocialAccountRow {
  platform: string;
  username: string | null;
  avatar_url: string | null;
  auto_publish: boolean;
  connected_at: string;
}

/**
 * Заглушка профиля без OAuth. Все три платформы теперь подключаются настоящим
 * входом, эта функция оставлена только на случай ручного upsert.
 */
const MOCK_USERNAMES: Record<SocialPlatform, string> = {
  instagram: "@flonex.studio",
  facebook: "Flonex Store",
  tiktok: "@flonex",
};

function toAccount(row: SocialAccountRow): SocialAccount {
  return {
    platform: row.platform as SocialPlatform,
    status: "connected",
    username: row.username,
    avatarUrl: row.avatar_url,
    autoPublish: row.auto_publish,
    connectedAt: row.connected_at,
  };
}

const ROW_COLUMNS = "platform, username, avatar_url, auto_publish, connected_at";

/** Возвращает все платформы: у неподключённых — заготовка со статусом disconnected. */
export async function listSocialAccounts(
  client: SupabaseClient,
  userId: string
): Promise<SocialAccount[]> {
  const { data, error } = await client
    .from(TABLE)
    .select(ROW_COLUMNS)
    .eq("user_id", userId);

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  const connected = new Map<string, SocialAccount>(
    (data ?? []).map((row) => [row.platform, toAccount(row as SocialAccountRow)])
  );

  const accounts = SOCIAL_PLATFORMS.map(
    (platform) => connected.get(platform.id) ?? disconnectedAccount(platform.id)
  );

  return mergeTikTokFromConnections(accounts, userId);
}

export async function connectSocialAccount(
  client: SupabaseClient,
  userId: string,
  platform: SocialPlatform
): Promise<SocialAccount> {
  // auto_publish намеренно не передаём: при повторном подключении настройка
  // пользователя должна сохраниться, а у новой строки сработает default false.
  const { data, error } = await client
    .from(TABLE)
    .upsert(
      {
        user_id: userId,
        platform,
        username: MOCK_USERNAMES[platform],
        avatar_url: null,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "user_id,platform" }
    )
    .select(ROW_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseError(error ?? "Could not connect the account"));
  }

  return toAccount(data as SocialAccountRow);
}

interface MetaAccountRow {
  user_id: string;
  platform: SocialPlatform;
  username: string | null;
  avatar_url: string | null;
  platform_account_id: string;
  page_id: string;
  connected_at: string;
}

/**
 * Записывает результат Meta OAuth. Вызывается из callback-а, где токена
 * пользователя нет, поэтому клиент обязан быть service-role: RLS не пропустит
 * запись от чужого имени, а таблицу с токенами пользователь не видит вовсе.
 *
 * Возвращает платформы, которые удалось подключить: Instagram появляется только
 * если к странице привязан профессиональный аккаунт.
 */
export async function saveMetaConnection(
  admin: SupabaseClient,
  userId: string,
  page: MetaPage,
  allowPlatforms?: string[]
): Promise<SocialPlatform[]> {
  const connectedAt = new Date().toISOString();

  const rows: MetaAccountRow[] = [
    {
      user_id: userId,
      platform: "facebook",
      username: page.name,
      avatar_url: null,
      platform_account_id: page.id,
      page_id: page.id,
      connected_at: connectedAt,
    },
  ];

  if (page.instagram) {
    rows.push({
      user_id: userId,
      platform: "instagram",
      username: page.instagram.username,
      avatar_url: page.instagram.avatarUrl,
      platform_account_id: page.instagram.id,
      page_id: page.id,
      connected_at: connectedAt,
    });
  }

  const limited = allowPlatforms
    ? rows.filter((row) => allowPlatforms.includes(row.platform))
    : rows;
  if (limited.length === 0) {
    throw new Error("Your plan’s social-account limit does not allow connecting these accounts");
  }
  const rowsToSave = limited;

  // auto_publish намеренно не передаём: при переподключении выбор пользователя
  // должен сохраниться, а у новой строки сработает default false.
  const { error } = await admin
    .from(TABLE)
    .upsert(rowsToSave, { onConflict: "user_id,platform" });

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  // Токеном страницы публикуются и посты страницы, и Instagram.
  const { error: secretsError } = await admin.from(SECRETS_TABLE).upsert(
    rowsToSave.map((row) => ({
      user_id: userId,
      platform: row.platform,
      access_token: page.accessToken,
      updated_at: connectedAt,
    })),
    { onConflict: "user_id,platform" }
  );

  if (secretsError) {
    throw new Error(formatSupabaseError(secretsError));
  }

  return rowsToSave.map((row) => row.platform);
}

const CONNECTIONS_TABLE = "social_connections";

async function saveTikTokSocialConnection(
  userId: string,
  profile: TikTokConnection,
  connectedAt: string
): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  const { error } = await admin.from(CONNECTIONS_TABLE).upsert(
    {
      user_id: userId,
      provider: "tiktok",
      external_account_id: profile.openId || profile.username || "tiktok",
      page_id: null,
      page_name: profile.username,
      access_token: profile.accessToken,
      instagram_account_id: null,
      instagram_username: profile.username,
      instagram_avatar_url: profile.avatarUrl,
      scopes: "user.info.basic",
      updated_at: connectedAt,
    },
    { onConflict: "user_id,provider,external_account_id" }
  );

  if (error) {
    console.warn("[social_connections] tiktok upsert skipped", formatSupabaseError(error));
  }
}

async function mergeTikTokFromConnections(
  accounts: SocialAccount[],
  userId: string
): Promise<SocialAccount[]> {
  const current = accounts.find((account) => account.platform === "tiktok");
  if (!current || current.status === "connected") return accounts;

  const admin = getSupabaseAdmin();
  if (!admin) return accounts;

  const { data, error } = await admin
    .from(CONNECTIONS_TABLE)
    .select("page_name, instagram_username, instagram_avatar_url, updated_at")
    .eq("user_id", userId)
    .eq("provider", "tiktok")
    .limit(1)
    .maybeSingle();

  if (error || !data) return accounts;

  return accounts.map((account) =>
    account.platform === "tiktok"
      ? {
          ...account,
          status: "connected",
          username: data.page_name || data.instagram_username || "TikTok",
          avatarUrl: data.instagram_avatar_url,
          connectedAt: data.updated_at,
        }
      : account
  );
}

/**
 * Дополнительная таблица: все выбранные Pages, не только первая.
 * Если миграция ещё не применена — не валим callback.
 */
export async function saveSocialConnections(
  admin: SupabaseClient,
  userId: string,
  pages: MetaPage[],
  options?: { scopes?: string[]; expiresIn?: number | null }
): Promise<void> {
  const now = new Date();
  const tokenExpiresAt =
    options?.expiresIn && options.expiresIn > 0
      ? new Date(now.getTime() + options.expiresIn * 1000).toISOString()
      : null;
  const scopes = options?.scopes?.join(",") ?? null;

  const rows = pages.flatMap((page) => {
    const facebook = {
      user_id: userId,
      provider: "facebook",
      external_account_id: page.id,
      page_id: page.id,
      page_name: page.name,
      access_token: page.accessToken,
      instagram_account_id: page.instagram?.id ?? null,
      instagram_username: page.instagram?.username ?? null,
      instagram_avatar_url: page.instagram?.avatarUrl ?? null,
      token_expires_at: tokenExpiresAt,
      scopes,
      updated_at: now.toISOString(),
    };

    if (!page.instagram) return [facebook];

    return [
      facebook,
      {
        user_id: userId,
        provider: "instagram",
        external_account_id: page.instagram.id,
        page_id: page.id,
        page_name: page.name,
        access_token: page.accessToken,
        instagram_account_id: page.instagram.id,
        instagram_username: page.instagram.username,
        instagram_avatar_url: page.instagram.avatarUrl,
        token_expires_at: tokenExpiresAt,
        scopes,
        updated_at: now.toISOString(),
      },
    ];
  });

  const { error } = await admin.from(CONNECTIONS_TABLE).upsert(rows, {
    onConflict: "user_id,provider,external_account_id",
  });

  if (error) {
    console.warn("[social_connections] upsert skipped", formatSupabaseError(error));
  }
}

export interface TikTokConnection {
  openId: string;
  username: string | null;
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string | null;
}

export async function saveTikTokConnection(
  userId: string,
  profile: TikTokConnection
): Promise<void> {
  const connectedAt = new Date().toISOString();

  await adminUpsert(
    TABLE,
    {
      user_id: userId,
      platform: "tiktok",
      username: profile.username,
      avatar_url: profile.avatarUrl,
      platform_account_id: profile.openId,
      page_id: null,
      connected_at: connectedAt,
    },
    "user_id,platform"
  );
  await adminUpsert(
    SECRETS_TABLE,
    {
      user_id: userId,
      platform: "tiktok",
      access_token: profile.accessToken,
      refresh_token: profile.refreshToken,
      updated_at: connectedAt,
    },
    "user_id,platform"
  );

  await saveTikTokSocialConnection(userId, profile, connectedAt);
}

export async function updateTikTokTokens(
  admin: SupabaseClient,
  userId: string,
  tokens: { accessToken: string; refreshToken: string | null }
): Promise<void> {
  const { error } = await admin
    .from(SECRETS_TABLE)
    .update({
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("platform", "tiktok");

  if (error) {
    throw new Error(formatSupabaseError(error));
  }
}

export interface PublishTarget {
  /** id объекта публикации: страница Facebook, аккаунт Instagram или open_id TikTok. */
  accountId: string | null;
  accessToken: string | null;
  refreshToken: string | null;
}

/**
 * Всё, что нужно для публикации, по подключённым платформам. Токены лежат в
 * закрытой таблице, поэтому клиент здесь тоже обязан быть service-role.
 */
export async function getPublishTargets(
  admin: SupabaseClient,
  userId: string
): Promise<Map<SocialPlatform, PublishTarget>> {
  const [accounts, secrets] = await Promise.all([
    admin
      .from(TABLE)
      .select("platform, platform_account_id")
      .eq("user_id", userId),
    admin.from(SECRETS_TABLE).select("platform, access_token, refresh_token").eq("user_id", userId),
  ]);

  if (accounts.error) {
    throw new Error(formatSupabaseError(accounts.error));
  }

  if (secrets.error) {
    throw new Error(formatSupabaseError(secrets.error));
  }

  const tokens = new Map<
    string,
    { accessToken: string; refreshToken: string | null }
  >(
    (secrets.data ?? []).map((row) => [
      row.platform as string,
      {
        accessToken: row.access_token as string,
        refreshToken: (row.refresh_token as string | null) ?? null,
      },
    ])
  );

  const targets = new Map<SocialPlatform, PublishTarget>();

  for (const row of accounts.data ?? []) {
    const platform = row.platform as unknown;
    if (!isSocialPlatform(platform)) continue;

    const secret = tokens.get(platform);

    targets.set(platform, {
      accountId: (row.platform_account_id as string | null) ?? null,
      accessToken: secret?.accessToken ?? null,
      refreshToken: secret?.refreshToken ?? null,
    });
  }

  if (!targets.has("tiktok") || !targets.get("tiktok")?.accessToken) {
    const { data } = await admin
      .from(CONNECTIONS_TABLE)
      .select("external_account_id, access_token")
      .eq("user_id", userId)
      .eq("provider", "tiktok")
      .limit(1)
      .maybeSingle();

    if (data?.access_token) {
      const existing = targets.get("tiktok");
      targets.set("tiktok", {
        accountId: existing?.accountId || (data.external_account_id as string | null) || null,
        accessToken: existing?.accessToken || (data.access_token as string),
        refreshToken: existing?.refreshToken ?? null,
      });
    }
  }

  return targets;
}

export async function disconnectSocialAccount(
  client: SupabaseClient,
  userId: string,
  platform: SocialPlatform
): Promise<void> {
  const { error } = await client
    .from(TABLE)
    .delete()
    .eq("user_id", userId)
    .eq("platform", platform);

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  const admin = getSupabaseAdmin();
  if (!admin) return;

  const { error: connectionsError } = await admin
    .from(CONNECTIONS_TABLE)
    .delete()
    .eq("user_id", userId)
    .eq("provider", platform);

  if (connectionsError) {
    console.warn("[social_connections] disconnect skipped", formatSupabaseError(connectionsError));
  }
}

/** `null`, если аккаунт ещё не подключён — включать авто-публикацию нечему. */
export async function setAutoPublish(
  client: SupabaseClient,
  userId: string,
  platform: SocialPlatform,
  autoPublish: boolean
): Promise<SocialAccount | null> {
  const { data, error } = await client
    .from(TABLE)
    .update({ auto_publish: autoPublish })
    .eq("user_id", userId)
    .eq("platform", platform)
    .select(ROW_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return data ? toAccount(data as SocialAccountRow) : null;
}
