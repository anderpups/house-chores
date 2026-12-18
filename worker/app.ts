import { Hono } from "hono";
import { ensureDatabaseInitialized, normalizePairEdge } from "./db/seed";
import {
  authMiddleware,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionToken,
  ensureDefaultHouseholdUsers,
  getConfiguredCredentials,
  isSecureRequest,
  mapUserRow,
  timingSafeEqualStrings,
  type AuthVariables,
} from "./middleware/auth";
import { computeNextDueAt } from "../src/shared/scheduling";
import type {
  Chore,
  CompleteChoresInput,
  CompletionAttribution,
  CompletionRecord,
  CreateChoreInput,
  FrequencyUnit,
  HouseholdUser,
  UpdateChoreInput,
} from "../src/shared/types";

interface ChoreRow {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
  is_full_day: number;
  frequency_value: number;
  frequency_unit: FrequencyUnit;
  last_completed_at: string | null;
  last_completed_by_user_id: string | null;
  last_completed_by_both: number;
  last_completed_by_cleaner: number;
  done_by_cleaner: number;
  next_due_at: string | null;
  created_at: string;
  updated_at: string;
}

interface PairingRow {
  chore_a_id: string;
  chore_b_id: string;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  avatar_color: string;
  name_confirmed: number;
  created_at: string;
}

const VALID_UNITS = new Set<FrequencyUnit>(["days", "weeks", "months", "years"]);

function isValidFrequencyUnit(val: unknown): val is FrequencyUnit {
  return typeof val === "string" && VALID_UNITS.has(val as FrequencyUnit);
}

async function loadAllChoresWithPairings(db: D1Database): Promise<Chore[]> {
  const [choreRes, pairRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, name, description, duration_minutes, is_full_day,
                frequency_value, frequency_unit, last_completed_at,
                last_completed_by_user_id, last_completed_by_both,
                last_completed_by_cleaner, done_by_cleaner,
                next_due_at, created_at, updated_at
         FROM chores
         ORDER BY name COLLATE NOCASE ASC`,
      )
      .all<ChoreRow>(),
    db
      .prepare("SELECT chore_a_id, chore_b_id FROM chore_pairings")
      .all<PairingRow>(),
  ]);

  const pairingsMap = new Map<string, string[]>();
  for (const edge of pairRes.results ?? []) {
    const listA = pairingsMap.get(edge.chore_a_id) ?? [];
    listA.push(edge.chore_b_id);
    pairingsMap.set(edge.chore_a_id, listA);

    const listB = pairingsMap.get(edge.chore_b_id) ?? [];
    listB.push(edge.chore_a_id);
    pairingsMap.set(edge.chore_b_id, listB);
  }

  return (choreRes.results ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    durationMinutes: row.duration_minutes,
    isFullDay: row.is_full_day === 1,
    frequencyValue: row.frequency_value,
    frequencyUnit: row.frequency_unit,
    lastCompletedAt: row.last_completed_at,
    lastCompletedByUserId: row.last_completed_by_user_id,
    lastCompletedByBoth: row.last_completed_by_both === 1,
    lastCompletedByCleaner: row.last_completed_by_cleaner === 1,
    doneByCleaner: row.done_by_cleaner === 1,
    nextDueAt: row.next_due_at,
    pairedChoreIds: pairingsMap.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

async function loadHouseholdUsers(db: D1Database): Promise<HouseholdUser[]> {
  const res = await db
    .prepare(
      "SELECT id, email, display_name, avatar_color, name_confirmed, created_at FROM users ORDER BY created_at ASC",
    )
    .all<UserRow>();
  return (res.results ?? []).map(mapUserRow);
}

function validateChoreFields(body: {
  name?: unknown;
  description?: unknown;
  durationMinutes?: unknown;
  isFullDay?: unknown;
  frequencyValue?: unknown;
  frequencyUnit?: unknown;
}):
  | {
      ok: true;
      name: string;
      description: string;
      durationMinutes: number;
      isFullDay: boolean;
      frequencyValue: number;
      frequencyUnit: FrequencyUnit;
    }
  | { ok: false; error: string } {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return { ok: false, error: "Chore name is required." };
  }
  if (name.length > 140) {
    return { ok: false, error: "Chore name must be 140 characters or less." };
  }

  const description = typeof body.description === "string" ? body.description.trim() : "";
  const isFullDay = Boolean(body.isFullDay);
  const rawDuration = Number(body.durationMinutes);
  const durationMinutes = isFullDay ? 480 : Math.round(rawDuration);

  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    return { ok: false, error: "Duration must be between 1 and 1440 minutes." };
  }

  const frequencyValue = Math.round(Number(body.frequencyValue));
  if (!Number.isFinite(frequencyValue) || frequencyValue < 1 || frequencyValue > 365) {
    return { ok: false, error: "Frequency amount must be between 1 and 365." };
  }

  if (!isValidFrequencyUnit(body.frequencyUnit)) {
    return { ok: false, error: "Frequency unit must be days, weeks, months, or years." };
  }

  return {
    ok: true,
    name,
    description,
    durationMinutes,
    isFullDay,
    frequencyValue,
    frequencyUnit: body.frequencyUnit,
  };
}

function resolveAttributionColumns(
  attr: CompletionAttribution,
  validUserIds: Set<string>,
): { userId: string | null; byBoth: number; byCleaner: number } | { error: string } {
  if (attr.mode === "both") {
    return { userId: null, byBoth: 1, byCleaner: 0 };
  }
  if (attr.mode === "cleaner") {
    return { userId: null, byBoth: 0, byCleaner: 1 };
  }
  if (attr.mode === "user" && typeof attr.userId === "string" && validUserIds.has(attr.userId)) {
    return { userId: attr.userId, byBoth: 0, byCleaner: 0 };
  }
  return { error: "Selected user does not belong to this household." };
}

export const app = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

app.use("/api/*", async (c, next) => {
  const start = Date.now();
  try {
    await ensureDatabaseInitialized(c.env.DB);
    await next();
    console.log(
      JSON.stringify({
        message: "api_request",
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs: Date.now() - start,
      }),
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "api_unhandled_error",
        method: c.req.method,
        path: c.req.path,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return c.json({ error: "Internal server error" }, 500);
  }
});

app.use("/api/*", authMiddleware);

app.post("/api/auth/login", async (c) => {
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

  let body: { username?: unknown; password?: unknown };
  try {
    body = await c.req.json<{ username?: unknown; password?: unknown }>();
  } catch {
    return c.json({ error: "Invalid login payload." }, 400);
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password) {
    return c.json({ error: "Username and password are required." }, 400);
  }

  const [userOk, passOk] = await Promise.all([
    timingSafeEqualStrings(username.toLowerCase(), creds.username.toLowerCase()),
    timingSafeEqualStrings(password, creds.password),
  ]);

  if (!userOk || !passOk) {
    return c.json({ code: "INVALID_CREDENTIALS", error: "Invalid username or password." }, 401);
  }

  const token = await createSessionToken(creds.secret);
  c.header("Set-Cookie", buildSessionCookieHeader(token, isSecureRequest(c)));
  return c.json({ ok: true });
});

app.post("/api/auth/logout", (c) => {
  c.header("Set-Cookie", buildClearSessionCookieHeader(isSecureRequest(c)));
  return c.json({ ok: true });
});

app.get("/api/bootstrap", async (c) => {
  await ensureDefaultHouseholdUsers(c.env.DB);
  const [users, chores] = await Promise.all([
    loadHouseholdUsers(c.env.DB),
    loadAllChoresWithPairings(c.env.DB),
  ]);

  // Slide the persistent session cookie so a one-time login stays active indefinitely
  const token = c.get("sessionToken");
  if (token) {
    c.header("Set-Cookie", buildSessionCookieHeader(token, isSecureRequest(c)));
  }

  return c.json({
    users,
    chores,
  });
});

app.patch("/api/users/:id", async (c) => {
  const userId = c.req.param("id");
  const body = await c.req.json<{ displayName?: unknown; avatarColor?: unknown }>();
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";

  if (!displayName || displayName.length > 50) {
    return c.json({ error: "Display name must be between 1 and 50 characters." }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT id, avatar_color FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string; avatar_color: string }>();

  if (!existing) {
    return c.json({ error: "User not found." }, 404);
  }

  const avatarColor =
    typeof body.avatarColor === "string" && /^#[0-9a-fA-F]{6}$/.test(body.avatarColor)
      ? body.avatarColor
      : existing.avatar_color;

  await c.env.DB.prepare(
    "UPDATE users SET display_name = ?, avatar_color = ?, name_confirmed = 1 WHERE id = ?",
  )
    .bind(displayName, avatarColor, userId)
    .run();

  const users = await loadHouseholdUsers(c.env.DB);
  return c.json({ users });
});

app.post("/api/chores", async (c) => {
  const body = await c.req.json<CreateChoreInput>();
  const validated = validateChoreFields(body);
  if (!validated.ok) {
    return c.json({ error: validated.error }, 400);
  }

  const users = await loadHouseholdUsers(c.env.DB);
  const validUserIds = new Set(users.map((u) => u.id));

  const doneByCleaner = Boolean(body.doneByCleaner);

  let lastCompletedAt: string | null = null;
  let lastCompletedByUserId: string | null = null;
  let lastCompletedByBoth = 0;
  let lastCompletedByCleaner = 0;
  let nextDueAt: string | null = null;

  if (body.initialLastCompleted) {
    const parsedTime = Date.parse(body.initialLastCompleted.completedAt);
    if (Number.isNaN(parsedTime)) {
      return c.json({ error: "Invalid initial last-completed date." }, 400);
    }
    const attrCols = resolveAttributionColumns(
      body.initialLastCompleted.attributedTo,
      validUserIds,
    );
    if ("error" in attrCols) {
      return c.json({ error: attrCols.error }, 400);
    }
    lastCompletedAt = new Date(parsedTime).toISOString();
    lastCompletedByUserId = attrCols.userId;
    lastCompletedByBoth = attrCols.byBoth;
    lastCompletedByCleaner = attrCols.byCleaner;
    nextDueAt = computeNextDueAt(
      lastCompletedAt,
      validated.frequencyValue,
      validated.frequencyUnit,
    );
  }

  const existingIdsRes = await c.env.DB.prepare("SELECT id FROM chores").all<{ id: string }>();
  const validChoreIds = new Set((existingIdsRes.results ?? []).map((r) => r.id));

  const newId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const requestedPairIds = Array.isArray(body.pairedChoreIds)
    ? [...new Set(body.pairedChoreIds.filter((pid) => typeof pid === "string" && validChoreIds.has(pid)))]
    : [];

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO chores (
        id, name, description, duration_minutes, is_full_day,
        frequency_value, frequency_unit, last_completed_at,
        last_completed_by_user_id, last_completed_by_both,
        last_completed_by_cleaner, done_by_cleaner,
        next_due_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      newId,
      validated.name,
      validated.description,
      validated.durationMinutes,
      validated.isFullDay ? 1 : 0,
      validated.frequencyValue,
      validated.frequencyUnit,
      lastCompletedAt,
      lastCompletedByUserId,
      lastCompletedByBoth,
      lastCompletedByCleaner,
      doneByCleaner ? 1 : 0,
      nextDueAt,
      nowIso,
      nowIso,
    ),
  ];

  for (const pid of requestedPairIds) {
    const [a, b] = normalizePairEdge(newId, pid);
    statements.push(
      c.env.DB.prepare(
        "INSERT OR IGNORE INTO chore_pairings (chore_a_id, chore_b_id) VALUES (?, ?)",
      ).bind(a, b),
    );
  }

  await c.env.DB.batch(statements);

  const chores = await loadAllChoresWithPairings(c.env.DB);
  const created = chores.find((ch) => ch.id === newId) ?? null;
  return c.json({ chore: created, chores }, 201);
});

app.put("/api/chores/:id", async (c) => {
  const choreId = c.req.param("id");
  const existing = await c.env.DB.prepare(
    `SELECT id, done_by_cleaner, last_completed_at, last_completed_by_user_id,
            last_completed_by_both, last_completed_by_cleaner
     FROM chores WHERE id = ?`,
  )
    .bind(choreId)
    .first<{
      id: string;
      done_by_cleaner: number;
      last_completed_at: string | null;
      last_completed_by_user_id: string | null;
      last_completed_by_both: number;
      last_completed_by_cleaner: number;
    }>();

  if (!existing) {
    return c.json({ error: "Chore not found." }, 404);
  }

  const body = await c.req.json<UpdateChoreInput>();
  const validated = validateChoreFields(body);
  if (!validated.ok) {
    return c.json({ error: validated.error }, 400);
  }

  const users = await loadHouseholdUsers(c.env.DB);
  const validUserIds = new Set(users.map((u) => u.id));

  const doneByCleaner =
    body.doneByCleaner === undefined ? existing.done_by_cleaner === 1 : Boolean(body.doneByCleaner);

  let lastCompletedAt = existing.last_completed_at;
  let lastCompletedByUserId = existing.last_completed_by_user_id;
  let lastCompletedByBoth = existing.last_completed_by_both;
  let lastCompletedByCleaner = existing.last_completed_by_cleaner;

  const override = body.lastCompletedOverride ?? { mode: "keep" };
  if (override.mode === "reset") {
    lastCompletedAt = null;
    lastCompletedByUserId = null;
    lastCompletedByBoth = 0;
    lastCompletedByCleaner = 0;
  } else if (override.mode === "set") {
    const parsed = Date.parse(override.completedAt);
    if (Number.isNaN(parsed)) {
      return c.json({ error: "Invalid last-completed date." }, 400);
    }
    const attrCols = resolveAttributionColumns(override.attributedTo, validUserIds);
    if ("error" in attrCols) {
      return c.json({ error: attrCols.error }, 400);
    }
    lastCompletedAt = new Date(parsed).toISOString();
    lastCompletedByUserId = attrCols.userId;
    lastCompletedByBoth = attrCols.byBoth;
    lastCompletedByCleaner = attrCols.byCleaner;
  }

  const nextDueAt = lastCompletedAt
    ? computeNextDueAt(lastCompletedAt, validated.frequencyValue, validated.frequencyUnit)
    : null;

  const existingIdsRes = await c.env.DB.prepare("SELECT id FROM chores").all<{ id: string }>();
  const validChoreIds = new Set((existingIdsRes.results ?? []).map((r) => r.id));

  const requestedPairIds = Array.isArray(body.pairedChoreIds)
    ? [
        ...new Set(
          body.pairedChoreIds.filter(
            (pid) => typeof pid === "string" && pid !== choreId && validChoreIds.has(pid),
          ),
        ),
      ]
    : [];

  const nowIso = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE chores
       SET name = ?, description = ?, duration_minutes = ?, is_full_day = ?,
           frequency_value = ?, frequency_unit = ?, done_by_cleaner = ?,
           last_completed_at = ?, last_completed_by_user_id = ?,
           last_completed_by_both = ?, last_completed_by_cleaner = ?,
           next_due_at = ?, updated_at = ?
       WHERE id = ?`,
    ).bind(
      validated.name,
      validated.description,
      validated.durationMinutes,
      validated.isFullDay ? 1 : 0,
      validated.frequencyValue,
      validated.frequencyUnit,
      doneByCleaner ? 1 : 0,
      lastCompletedAt,
      lastCompletedByUserId,
      lastCompletedByBoth,
      lastCompletedByCleaner,
      nextDueAt,
      nowIso,
      choreId,
    ),
    c.env.DB.prepare("DELETE FROM chore_pairings WHERE chore_a_id = ? OR chore_b_id = ?").bind(
      choreId,
      choreId,
    ),
  ];

  for (const pid of requestedPairIds) {
    const [a, b] = normalizePairEdge(choreId, pid);
    statements.push(
      c.env.DB.prepare(
        "INSERT OR IGNORE INTO chore_pairings (chore_a_id, chore_b_id) VALUES (?, ?)",
      ).bind(a, b),
    );
  }

  await c.env.DB.batch(statements);

  const chores = await loadAllChoresWithPairings(c.env.DB);
  const updated = chores.find((ch) => ch.id === choreId) ?? null;
  return c.json({ chore: updated, chores });
});

app.patch("/api/chores/:id/cleaner", async (c) => {
  const choreId = c.req.param("id");
  const body = await c.req.json<{ doneByCleaner?: unknown }>();
  if (typeof body.doneByCleaner !== "boolean") {
    return c.json({ error: "doneByCleaner must be a boolean." }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT id FROM chores WHERE id = ?")
    .bind(choreId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: "Chore not found." }, 404);
  }

  await c.env.DB.prepare("UPDATE chores SET done_by_cleaner = ?, updated_at = ? WHERE id = ?")
    .bind(body.doneByCleaner ? 1 : 0, new Date().toISOString(), choreId)
    .run();

  const chores = await loadAllChoresWithPairings(c.env.DB);
  const updated = chores.find((ch) => ch.id === choreId) ?? null;
  return c.json({ chore: updated, chores });
});

app.post("/api/chores/:id/pairings", async (c) => {
  const choreId = c.req.param("id");
  const body = await c.req.json<{ targetChoreId?: unknown }>();
  const targetChoreId = typeof body.targetChoreId === "string" ? body.targetChoreId : "";

  if (!targetChoreId || targetChoreId === choreId) {
    return c.json({ error: "Select a different chore to pair with." }, 400);
  }

  const found = await c.env.DB.prepare("SELECT id FROM chores WHERE id IN (?, ?)")
    .bind(choreId, targetChoreId)
    .all<{ id: string }>();

  if ((found.results ?? []).length !== 2) {
    return c.json({ error: "One or both chores could not be found." }, 404);
  }

  const [a, b] = normalizePairEdge(choreId, targetChoreId);
  await c.env.DB.prepare(
    "INSERT OR IGNORE INTO chore_pairings (chore_a_id, chore_b_id) VALUES (?, ?)",
  )
    .bind(a, b)
    .run();

  const chores = await loadAllChoresWithPairings(c.env.DB);
  return c.json({ chores });
});

app.delete("/api/chores/:id/pairings/:targetId", async (c) => {
  const choreId = c.req.param("id");
  const targetChoreId = c.req.param("targetId");
  if (!targetChoreId || targetChoreId === choreId) {
    return c.json({ error: "Invalid pairing target." }, 400);
  }

  const [a, b] = normalizePairEdge(choreId, targetChoreId);
  await c.env.DB.prepare(
    "DELETE FROM chore_pairings WHERE chore_a_id = ? AND chore_b_id = ?",
  )
    .bind(a, b)
    .run();

  const chores = await loadAllChoresWithPairings(c.env.DB);
  return c.json({ chores });
});

app.delete("/api/chores/:id", async (c) => {
  const choreId = c.req.param("id");
  const existing = await c.env.DB.prepare("SELECT id FROM chores WHERE id = ?")
    .bind(choreId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: "Chore not found." }, 404);
  }

  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM chore_pairings WHERE chore_a_id = ? OR chore_b_id = ?").bind(
      choreId,
      choreId,
    ),
    c.env.DB.prepare("DELETE FROM completions WHERE chore_id = ?").bind(choreId),
    c.env.DB.prepare("DELETE FROM chores WHERE id = ?").bind(choreId),
  ]);

  const chores = await loadAllChoresWithPairings(c.env.DB);
  return c.json({ chores });
});

app.post("/api/completions", async (c) => {
  const body = await c.req.json<CompleteChoresInput>();
  const rawChoreIds = Array.isArray(body.choreIds) ? body.choreIds : [];
  const choreIds = [...new Set(rawChoreIds.filter((id): id is string => typeof id === "string" && id.length > 0))];

  if (choreIds.length === 0) {
    return c.json({ error: "At least one chore must be selected to complete." }, 400);
  }

  const users = await loadHouseholdUsers(c.env.DB);
  const validUserIds = new Set(users.map((u) => u.id));

  if (!body.attributedTo || typeof body.attributedTo !== "object") {
    return c.json({ error: "Completion attribution is required." }, 400);
  }

  const attrCols = resolveAttributionColumns(body.attributedTo, validUserIds);
  if ("error" in attrCols) {
    return c.json({ error: attrCols.error }, 400);
  }

  const completedAtMs = body.completedAt ? Date.parse(body.completedAt) : Date.now();
  if (Number.isNaN(completedAtMs)) {
    return c.json({ error: "Invalid completion timestamp." }, 400);
  }
  const completedAtIso = new Date(completedAtMs).toISOString();

  type TargetChoreRow = {
    id: string;
    frequency_value: number;
    frequency_unit: FrequencyUnit;
    last_completed_at: string | null;
    last_completed_by_user_id: string | null;
    last_completed_by_both: number;
    last_completed_by_cleaner: number;
    next_due_at: string | null;
  };

  const targetChores: TargetChoreRow[] = [];
  for (let i = 0; i < choreIds.length; i += 50) {
    const chunk = choreIds.slice(i, i + 50);
    const placeholders = chunk.map(() => "?").join(", ");
    const res = await c.env.DB.prepare(
      `SELECT id, frequency_value, frequency_unit,
              last_completed_at, last_completed_by_user_id, last_completed_by_both,
              last_completed_by_cleaner, next_due_at
       FROM chores
       WHERE id IN (${placeholders})`,
    )
      .bind(...chunk)
      .all<TargetChoreRow>();
    targetChores.push(...(res.results ?? []));
  }

  if (targetChores.length !== choreIds.length) {
    return c.json({ error: "One or more selected chores were not found." }, 404);
  }

  const statements: D1PreparedStatement[] = [];
  const createdCompletionIds: string[] = [];

  for (const ch of targetChores) {
    const completionId = crypto.randomUUID();
    createdCompletionIds.push(completionId);
    const nextDueAt = computeNextDueAt(completedAtIso, ch.frequency_value, ch.frequency_unit);

    statements.push(
      c.env.DB.prepare(
        `INSERT INTO completions (
          id, chore_id, completed_by_user_id, completed_by_both, completed_by_cleaner, completed_at,
          prev_last_completed_at, prev_last_completed_by_user_id, prev_last_completed_by_both,
          prev_last_completed_by_cleaner, prev_next_due_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        completionId,
        ch.id,
        attrCols.userId,
        attrCols.byBoth,
        attrCols.byCleaner,
        completedAtIso,
        ch.last_completed_at,
        ch.last_completed_by_user_id,
        ch.last_completed_by_both,
        ch.last_completed_by_cleaner,
        ch.next_due_at,
      ),
      c.env.DB.prepare(
        `UPDATE chores
         SET last_completed_at = ?, last_completed_by_user_id = ?, last_completed_by_both = ?,
             last_completed_by_cleaner = ?, next_due_at = ?, updated_at = ?
         WHERE id = ?`,
      ).bind(
        completedAtIso,
        attrCols.userId,
        attrCols.byBoth,
        attrCols.byCleaner,
        nextDueAt,
        new Date().toISOString(),
        ch.id,
      ),
    );
  }

  await c.env.DB.batch(statements);

  const chores = await loadAllChoresWithPairings(c.env.DB);
  return c.json({ completionIds: createdCompletionIds, chores }, 201);
});

app.get("/api/completions", async (c) => {
  const limitParam = c.req.query("limit");
  const parsedLimit = limitParam ? Number(limitParam) : 5000;
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 10000
      ? Math.floor(parsedLimit)
      : 5000;

  const rows = await c.env.DB.prepare(
    `SELECT comp.id, comp.chore_id, ch.name as chore_name,
            ch.duration_minutes as chore_duration_minutes,
            ch.is_full_day as chore_is_full_day,
            comp.completed_by_user_id, u.display_name as completed_by_user_name,
            comp.completed_by_both, comp.completed_by_cleaner, comp.completed_at
     FROM completions comp
     JOIN chores ch ON ch.id = comp.chore_id
     LEFT JOIN users u ON u.id = comp.completed_by_user_id
     ORDER BY comp.completed_at DESC, comp.rowid DESC
     LIMIT ?`,
  )
    .bind(limit)
    .all<{
      id: string;
      chore_id: string;
      chore_name: string;
      chore_duration_minutes: number;
      chore_is_full_day: number;
      completed_by_user_id: string | null;
      completed_by_user_name: string | null;
      completed_by_both: number;
      completed_by_cleaner: number;
      completed_at: string;
    }>();

  const seenChoreIds = new Set<string>();
  const completions: CompletionRecord[] = (rows.results ?? []).map((row) => {
    const isLatestForChore = !seenChoreIds.has(row.chore_id);
    seenChoreIds.add(row.chore_id);
    return {
      id: row.id,
      choreId: row.chore_id,
      choreName: row.chore_name,
      choreDurationMinutes: row.chore_duration_minutes,
      choreIsFullDay: row.chore_is_full_day === 1,
      completedByUserId: row.completed_by_user_id,
      completedByUserName: row.completed_by_user_name,
      completedByBoth: row.completed_by_both === 1,
      completedByCleaner: row.completed_by_cleaner === 1,
      completedAt: row.completed_at,
      canUndo: isLatestForChore,
    };
  });

  return c.json({ completions });
});

app.post("/api/completions/undo", async (c) => {
  const body = await c.req.json<{ completionIds?: unknown }>();
  const rawIds = Array.isArray(body.completionIds) ? body.completionIds : [];
  const completionIds = [
    ...new Set(rawIds.filter((id): id is string => typeof id === "string" && id.length > 0)),
  ];

  if (completionIds.length === 0) {
    return c.json({ error: "At least one completion ID is required to undo." }, 400);
  }

  type UndoCompletionRow = {
    id: string;
    chore_id: string;
    completed_at: string;
    rowid: number;
    prev_last_completed_at: string | null;
    prev_last_completed_by_user_id: string | null;
    prev_last_completed_by_both: number;
    prev_last_completed_by_cleaner: number;
    prev_next_due_at: string | null;
  };

  const foundRows: UndoCompletionRow[] = [];
  for (let i = 0; i < completionIds.length; i += 50) {
    const chunk = completionIds.slice(i, i + 50);
    const placeholders = chunk.map(() => "?").join(", ");
    const res = await c.env.DB.prepare(
      `SELECT id, chore_id, completed_at, rowid, prev_last_completed_at,
              prev_last_completed_by_user_id, prev_last_completed_by_both,
              prev_last_completed_by_cleaner, prev_next_due_at
       FROM completions
       WHERE id IN (${placeholders})`,
    )
      .bind(...chunk)
      .all<UndoCompletionRow>();
    foundRows.push(...(res.results ?? []));
  }

  if (foundRows.length !== completionIds.length) {
    return c.json({ error: "One or more completion records were not found." }, 404);
  }

  foundRows.sort(
    (a, b) => b.completed_at.localeCompare(a.completed_at) || b.rowid - a.rowid,
  );

  const byChore = new Map<string, UndoCompletionRow[]>();
  for (const row of foundRows) {
    const list = byChore.get(row.chore_id) ?? [];
    list.push(row);
    byChore.set(row.chore_id, list);
  }

  const nowIso = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];

  for (const [choreId, group] of byChore.entries()) {
    const latestRes = await c.env.DB.prepare(
      `SELECT id FROM completions
       WHERE chore_id = ?
       ORDER BY completed_at DESC, rowid DESC
       LIMIT ?`,
    )
      .bind(choreId, group.length)
      .all<{ id: string }>();

    const latestIds = new Set((latestRes.results ?? []).map((r) => r.id));
    if (latestIds.size !== group.length || !group.every((g) => latestIds.has(g.id))) {
      return c.json(
        { error: "Only the most recent completion for a chore can be undone." },
        400,
      );
    }

    const oldestUndone = group[group.length - 1];
    statements.push(
      c.env.DB.prepare(
        `UPDATE chores
         SET last_completed_at = ?, last_completed_by_user_id = ?,
             last_completed_by_both = ?, last_completed_by_cleaner = ?,
             next_due_at = ?, updated_at = ?
         WHERE id = ?`,
      ).bind(
        oldestUndone.prev_last_completed_at,
        oldestUndone.prev_last_completed_by_user_id,
        oldestUndone.prev_last_completed_by_both,
        oldestUndone.prev_last_completed_by_cleaner,
        oldestUndone.prev_next_due_at,
        nowIso,
        choreId,
      ),
    );

    for (const item of group) {
      statements.push(c.env.DB.prepare("DELETE FROM completions WHERE id = ?").bind(item.id));
    }
  }

  await c.env.DB.batch(statements);

  const chores = await loadAllChoresWithPairings(c.env.DB);
  return c.json({ chores });
});

app.post("/api/completions/:id/undo", async (c) => {
  const completionId = c.req.param("id");
  const comp = await c.env.DB.prepare(
    `SELECT id, chore_id, prev_last_completed_at, prev_last_completed_by_user_id,
            prev_last_completed_by_both, prev_last_completed_by_cleaner, prev_next_due_at
     FROM completions
     WHERE id = ?`,
  )
    .bind(completionId)
    .first<{
      id: string;
      chore_id: string;
      prev_last_completed_at: string | null;
      prev_last_completed_by_user_id: string | null;
      prev_last_completed_by_both: number;
      prev_last_completed_by_cleaner: number;
      prev_next_due_at: string | null;
    }>();

  if (!comp) {
    return c.json({ error: "Completion record not found." }, 404);
  }

  const latestForChore = await c.env.DB.prepare(
    `SELECT id FROM completions
     WHERE chore_id = ?
     ORDER BY completed_at DESC, rowid DESC
     LIMIT 1`,
  )
    .bind(comp.chore_id)
    .first<{ id: string }>();

  if (!latestForChore || latestForChore.id !== completionId) {
    return c.json(
      { error: "Only the most recent completion for a chore can be undone." },
      400,
    );
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE chores
       SET last_completed_at = ?, last_completed_by_user_id = ?,
           last_completed_by_both = ?, last_completed_by_cleaner = ?,
           next_due_at = ?, updated_at = ?
       WHERE id = ?`,
    ).bind(
      comp.prev_last_completed_at,
      comp.prev_last_completed_by_user_id,
      comp.prev_last_completed_by_both,
      comp.prev_last_completed_by_cleaner,
      comp.prev_next_due_at,
      new Date().toISOString(),
      comp.chore_id,
    ),
    c.env.DB.prepare("DELETE FROM completions WHERE id = ?").bind(completionId),
  ]);

  const chores = await loadAllChoresWithPairings(c.env.DB);
  return c.json({ chores });
});
