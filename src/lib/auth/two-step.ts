/**
 * Two-step sign-in for staff (2 Dec 2026). Admins, counsellors and content editors confirm each
 * sign-in with a 6-digit code from an authenticator app. A session that has done this carries
 * "aal2" in its signed token; the website and the database rules both check it.
 */
export const STAFF_ROLES = ["admin", "counsellor", "editor"] as const;

export const isStaffRole = (role: string | null | undefined) => !!role && (STAFF_ROLES as readonly string[]).includes(role);

/** Has this (verified) session passed the second step? */
export const passedTwoStep = (claims: { aal?: unknown } | null | undefined) => claims?.aal === "aal2";

export const twoStepPath = (next: string) => `/two-step?next=${encodeURIComponent(next)}`;
