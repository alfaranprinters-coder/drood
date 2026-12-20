import crypto from "crypto";

// Unambiguous base32-style alphabet (excludes O, 0, I, 1, L)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function getPepper(): string {
  return process.env.RECOVERY_CODE_PEPPER || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-fallback-pepper";
}

function randomChunk(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

/**
 * Generates a high-entropy private member recovery code formatted as:
 * DRD-XXXX-XXXX-XXXX (~60 bits of CSPRNG entropy, rate-limited on verification).
 */
export function generateRecoveryCode(): string {
  return `DRD-${randomChunk(4)}-${randomChunk(4)}-${randomChunk(4)}`;
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Produces a server-peppered SHA-256 hash so raw recovery codes are NEVER stored in the DB.
 */
export function hashRecoveryCode(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  return crypto
    .createHmac("sha256", getPepper())
    .update(`durood-recovery-v1:${normalized}`)
    .digest("hex");
}

/**
 * Returns only the non-sensitive tail hint so a member can identify which code they saved.
 */
export function getRecoveryCodeHint(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  const parts = normalized.split("-");
  const tail = parts[parts.length - 1] ?? "XXXX";
  return `DRD-••••-••••-${tail}`;
}

export function hashIdentifier(raw: string): string {
  return crypto
    .createHmac("sha256", getPepper())
    .update(`durood-id-v1:${raw}`)
    .digest("hex");
}

/**
 * Generates a synthetic non-deliverable internal email and strong random password
 * for name-only Supabase Auth accounts (member never sees or uses these).
 */
export function generateInternalMemberCredentials() {
  const nonce = crypto.randomUUID();
  const email = `m-${nonce}@member.durood.internal`;
  const password = crypto.randomBytes(32).toString("base64url");
  return { email, password };
}

export function generateStrongPassword(): string {
  return crypto.randomBytes(32).toString("base64url");
}
