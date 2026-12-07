import type { Context, Next } from "hono";
import type { HouseholdUser } from "../../src/shared/types";

export const SESSION_COOKIE_NAME = "chore_tracker_session";
// 400 days — maximum cookie lifetime honored by modern browsers; refreshed on every bootstrap.
export const SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

const DEFAULT_HOUSEHOLD_USERS: Array<{
  email: string;
  displayName: string;
  avatarColor: string;
}> = [
  { email: "partner1@household.local", displayName: "Partner 1", avatarColor: "#0f766e" },
  { email: "partner2@household.local", displayName: "Partner 2", avatarColor: "#c2410c" },
];

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  avatar_color: string;
  name_confirmed: number;
  created_at: string;
}

export function mapUserRow(row: UserRow): HouseholdUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarColor: row.avatar_color,
    nameConfirmed: row.name_confirmed === 1,
    createdAt: row.created_at,
  };
}

export async function ensureDefaultHouseholdUsers(db: D1Database): Promise<void> {
  const existing = await db
    .prepare("SELECT id, email FROM users ORDER BY created_at ASC")
    .all<{ id: string; email: string }>();

  const rows = existing.results ?? [];
  if (rows.length >= 2) {
    return;
  }

  const existingEmails = new Set(rows.map((r) => r.email.toLowerCase()));
  const statements: D1PreparedStatement[] = [];
  const baseTime = Date.now();

  let needed = 2 - rows.length;
  for (let i = 0; i < DEFAULT_HOUSEHOLD_USERS.length && needed > 0; i++) {
    const preset = DEFAULT_HOUSEHOLD_USERS[i];
    if (existingEmails.has(preset.email)) {
      continue;
    }
    const createdAt = new Date(baseTime + i).toISOString();
    statements.push(
      db
        .prepare(
          `INSERT INTO users (id, email, display_name, avatar_color, name_confirmed, created_at)
           VALUES (?, ?, ?, ?, 0, ?)`,
        )
        .bind(crypto.randomUUID(), preset.email, preset.displayName, preset.avatarColor, createdAt),
    );
    existingEmails.add(preset.email);
    needed--;
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }
}

export function getConfiguredCredentials(env: Env): {
  username: string;
  password: string;
  secret: string;
} | null {
  const username = env.AUTH_USERNAME?.trim();
  const password = env.AUTH_PASSWORD?.trim();
  if (!username || !password) {
    return null;
  }
  const secret = env.AUTH_SECRET?.trim() || `${username}\0${password}\0chore-tracker-v1`;
  return { username, password, secret };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Buffer(value: string): Promise<ArrayBuffer> {
  const data = new TextEncoder().encode(value);
  return crypto.subtle.digest("SHA-256", data);
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Buffer(a), sha256Buffer(b)]);
  return constantTimeEqualBytes(new Uint8Array(hashA), new Uint8Array(hashB));
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const keyMaterial = await sha256Buffer(secret);
  return crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function createSessionToken(secret: string): Promise<string> {
  const payload = `v1.${Date.now()}`;
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const sig = toBase64Url(new Uint8Array(sigBuf));
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    return false;
  }
  const [version, iat, providedSig] = parts;
  if (!iat || !providedSig) {
    return false;
  }

  const payload = `${version}.${iat}`;
  const key = await importHmacKey(secret);
  const expectedBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const expectedSig = toBase64Url(new Uint8Array(expectedBuf));
  return timingSafeEqualStrings(providedSig, expectedSig);
}

export function readCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function isSecureRequest(c: Context): boolean {
  const forwardedProto = c.req.header("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(c.req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function buildSessionCookieHeader(token: string, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export interface AuthVariables {
  sessionToken: string;
}

export async function authMiddleware(
  c: Context<{ Bindings: Env; Variables: AuthVariables }>,
  next: Next,
) {
  if (c.req.path === "/api/auth/login" || c.req.path === "/api/auth/logout") {
    return next();
  }

  const creds = getConfiguredCredentials(c.env);
  if (!creds) {
    return c.json(
      {
        code: "AUTH_SETUP_REQUIRED",
        error:
          "Shared login credentials (AUTH_USERNAME and AUTH_PASSWORD) must be configured on the Worker.",
      },
      503,
    );
  }

  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE_NAME);
  if (!token) {
    return c.json(
      {
        code: "UNAUTHORIZED",
        error: "Please sign in to access House Chores.",
      },
      401,
    );
  }

  const valid = await verifySessionToken(token, creds.secret);
  if (!valid) {
    return c.json(
      {
        code: "UNAUTHORIZED",
        error: "Your session is no longer valid. Please sign in again.",
      },
      401,
    );
  }

  c.set("sessionToken", token);
  return next();
}
