import { supabase } from "./supabase";

type SessionFetchInit = RequestInit & { timeoutMs?: number };

export async function sessionFetch(path: string, init?: SessionFetchInit): Promise<Response> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error("Войдите в аккаунт, чтобы продолжить");
  }

  const { timeoutMs, headers, signal, ...rest } = init ?? {};
  const timeout = timeoutMs && timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : null;
  const combined =
    timeout && signal ? AbortSignal.any([signal, timeout]) : timeout ?? signal;

  return fetch(path, {
    ...rest,
    signal: combined,
    headers: {
      ...headers,
      Authorization: `Bearer ${session.access_token}`,
    },
  });
}
