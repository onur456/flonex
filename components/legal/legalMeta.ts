/** Facts that cannot be verified from the Flonex codebase. Fill these in before treating the pages as final. */
export const LEGAL_PLACEHOLDERS = {
  entity: "[LEGAL ENTITY NAME]",
  email: "[PRIVACY / LEGAL CONTACT EMAIL]",
  address: "[REGISTERED ADDRESS]",
  law: "[GOVERNING LAW]",
  venue: "[COURTS / VENUE]",
} as const;

export const LEGAL_UPDATED = "23 October 2026";

export const LEGAL_DRAFT_NOTICE =
  "This page is a working draft based on Flonex’s current product behavior. It has not been reviewed by counsel and is not a legally approved policy.";
