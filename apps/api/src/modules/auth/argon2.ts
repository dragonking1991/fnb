/**
 * Argon2id with the OWASP Password Storage Cheat Sheet baseline
 * (m = 19 MiB, t = 2, p = 1). Raise memoryCost when hardware allows.
 */
export const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
