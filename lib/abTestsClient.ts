import type { ABTest, StartABTestInput } from "./abTests";
import { supabase } from "./supabase";

export class ABTestApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ABTestApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new ABTestApiError("Войдите в аккаунт, чтобы управлять A/B тестами", 401);
  }

  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };

  if (!res.ok) {
    throw new ABTestApiError(data.error || `Status ${res.status}`, res.status);
  }

  return data;
}

export async function fetchABTests(): Promise<ABTest[]> {
  const { tests } = await request<{ tests: ABTest[] }>("/api/ab-tests");
  return tests;
}

export async function startABTest(input: StartABTestInput): Promise<ABTest> {
  const { test } = await request<{ test: ABTest }>("/api/ab-tests", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return test;
}

/** Ставит картинку победителя главной у товара в Shopify и завершает тест. */
export async function applyABTestWinner(testId: string): Promise<ABTest> {
  const { test } = await request<{ test: ABTest }>(
    `/api/ab-tests/${encodeURIComponent(testId)}/apply`,
    { method: "POST" }
  );
  return test;
}
