export const CREDIT_COSTS = {
  GENERATION_PHOTO: 10, // Flux.1 [dev] (Create Content)
  GENERATION_3D: 30, // 3D Model / Asset (GLB/USDZ)
  GENERATION_VIDEO: 50, // Kling AI (5 сек видео)
  SHOPIFY_SYNC: 2, // Публикация карточки в магазин
  SOCIAL_PUBLISH: 3, // Авто-постинг в соцсети
  AB_TEST_START: 15, // Запуск 1 A/B теста
} as const;

export const PLAN_LIMITS = {
  free: {
    initialCredits: 12,
    maxStores: 0,
    maxSocialAccounts: 0,
    maxAbTestsPerMonth: 0,
    allowVideo: false,
    allow3D: false,
  },
  pro: {
    monthlyCredits: 1200,
    maxStores: 1,
    maxSocialAccounts: 1,
    maxAbTestsPerMonth: 5,
    allowVideo: true,
    allow3D: true,
  },
  scale: {
    monthlyCredits: 5000,
    maxStores: 1,
    maxSocialAccounts: 3,
    maxAbTestsPerMonth: 15,
    allowVideo: true,
    allow3D: true,
  },
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;
export type PlanTier = keyof typeof PLAN_LIMITS;

export function isPlanTier(value: unknown): value is PlanTier {
  return value === "free" || value === "pro" || value === "scale";
}

export function planLimits(tier: PlanTier) {
  return PLAN_LIMITS[tier];
}

export function creditCap(tier: PlanTier): number {
  if (tier === "free") return PLAN_LIMITS.free.initialCredits;
  return PLAN_LIMITS[tier].monthlyCredits;
}
