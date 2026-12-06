import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Context, Next } from "hono";
import type { HouseholdUser } from "../../src/shared/types";

const DEFAULT_COLORS = ["#0f766e", "#c2410c"];
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getRemoteJwks(teamDomain: string) {
  const normalized = teamDomain.replace(/\/+$/, "");
  let cached = jwksCache.get(normalized);
  if (!cached) {
    cached = createRemoteJWKSet(new URL(`${normalized}/cdn-cgi/access/certs`));
    jwksCache.set(normalized, cached);
  }
  return { jwks: cached, issuer: normalized };
}

function defaultDisplayNameFromEmail(email: string): string {
  const local = email.split("@")[0] || "Partner";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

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

async function resolveOrCreateHouseholdUser(
  db: D1Database,
  rawEmail: string,
): Promise<{ user: HouseholdUser } | { error: "HOUSEHOLD_FULL" }> {
  const email = rawEmail.trim().toLowerCase();

  const existing = await db
    .prepare(
      "SELECT id, email, display_name, avatar_color, name_confirmed, created_at FROM users WHERE email = ?",
    )
    .bind(email)
    .first<UserRow>();

  if (existing) {
    return { user: mapUserRow(existing) };
  }

  const allUsers = await db
    .prepare(
      "SELECT id, email, display_name, avatar_color, name_confirmed, created_at FROM users ORDER BY created_at ASC",
    )
    .all<UserRow>();

  const currentUsers = allUsers.results ?? [];
  if (currentUsers.length >= 2) {
    return { error: "HOUSEHOLD_FULL" };
  }

  const newUser: UserRow = {
    id: crypto.randomUUID(),
    email,
    display_name: defaultDisplayNameFromEmail(email),
    avatar_color: DEFAULT_COLORS[currentUsers.length] ?? DEFAULT_COLORS[0],
    name_confirmed: 0,
    created_at: new Date().toISOString(),
  };

  await db
    .prepare(
      `INSERT INTO users (id, email, display_name, avatar_color, name_confirmed, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      newUser.id,
      newUser.email,
      newUser.display_name,
      newUser.avatar_color,
      newUser.name_confirmed,
      newUser.created_at,
    )
    .run();

  return { user: mapUserRow(newUser) };
}

export interface AuthVariables {
  currentUser: HouseholdUser;
  devMode: boolean;
}

export async function authMiddleware(
  c: Context<{ Bindings: Env; Variables: AuthVariables }>,
  next: Next,
) {
  const isDevBypass = c.env.DEV_AUTH_BYPASS === "true";

  if (isDevBypass) {
    const devEmail1 = (c.env.DEV_USER_1_EMAIL || "partner1@household.local").trim().toLowerCase();
    const devEmail2 = (c.env.DEV_USER_2_EMAIL || "partner2@household.local").trim().toLowerCase();

    // Ensure both dev household users exist so local testing can switch freely
    await resolveOrCreateHouseholdUser(c.env.DB, devEmail1);
    await resolveOrCreateHouseholdUser(c.env.DB, devEmail2);

    const requestedEmail =
      c.req.header("x-dev-user-email")?.trim().toLowerCase() || devEmail1;

    const resolved = await resolveOrCreateHouseholdUser(c.env.DB, requestedEmail);
    if ("error" in resolved) {
      return c.json(
        {
          code: "HOUSEHOLD_FULL",
          error: "This household already has 2 registered users.",
        },
        403,
      );
    }

    c.set("currentUser", resolved.user);
    c.set("devMode", true);
    return next();
  }

  const teamDomain = c.env.TEAM_DOMAIN?.trim();
  const policyAud = c.env.POLICY_AUD?.trim();

  if (!teamDomain || !policyAud) {
    return c.json(
      {
        code: "ACCESS_SETUP_REQUIRED",
        error:
          "Cloudflare Access environment variables (TEAM_DOMAIN and POLICY_AUD) must be configured on the Worker.",
      },
      503,
    );
  }

  const token = c.req.header("cf-access-jwt-assertion");
  if (!token) {
    return c.json(
      {
        code: "MISSING_ACCESS_TOKEN",
        error: "Missing Cf-Access-Jwt-Assertion header from Cloudflare Access.",
      },
      403,
    );
  }

  try {
    const { jwks, issuer } = getRemoteJwks(teamDomain);
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: policyAud,
    });

    const email = typeof payload.email === "string" ? payload.email : null;
    if (!email) {
      return c.json(
        {
          code: "INVALID_ACCESS_PAYLOAD",
          error: "Authenticated Access token did not contain an email claim.",
        },
        403,
      );
    }

    const resolved = await resolveOrCreateHouseholdUser(c.env.DB, email);
    if ("error" in resolved) {
      return c.json(
        {
          code: "HOUSEHOLD_FULL",
          error: "Access denied: this household tracker is limited to 2 users.",
        },
        403,
      );
    }

    c.set("currentUser", resolved.user);
    c.set("devMode", false);
    return next();
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "Cloudflare Access JWT validation failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return c.json(
      {
        code: "INVALID_ACCESS_TOKEN",
        error: "Invalid or expired Cloudflare Access token.",
      },
      403,
    );
  }
}
