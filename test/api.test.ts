import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { app } from "../worker/app";
import { createLocalD1Database } from "../scripts/local-d1";
import type { BootstrapResponse, Chore, CompletionRecord } from "../src/shared/types";

function makeTestEnv(db = createLocalD1Database(":memory:")): Env {
  return {
    DB: db,
    AUTH_USERNAME: "household",
    AUTH_PASSWORD: "secret-password",
    AUTH_SECRET: "",
  };
}

async function loginAndGetCookie(env: Env): Promise<string> {
  const res = await app.fetch(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: env.AUTH_USERNAME,
        password: env.AUTH_PASSWORD,
      }),
    }),
    env,
  );
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  return setCookie!.split(";")[0];
}

async function callApi<T>(
  env: Env,
  path: string,
  init?: RequestInit,
  cookie?: string,
): Promise<{ status: number; body: T; headers: Headers }> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (cookie) {
    headers.set("Cookie", cookie);
  }
  const req = new Request(`http://localhost${path}`, { ...init, headers });
  const res = await app.fetch(req, env);
  const body = (await res.json()) as T;
  return { status: res.status, body, headers: res.headers };
}

describe("Worker API & D1 integration", () => {
  it("auto-seeds 52 chores, room-dusting descriptions, and 3 symmetric pairings on first request", async () => {
    const env = makeTestEnv();
    const cookie = await loginAndGetCookie(env);
    const { status, body } = await callApi<BootstrapResponse>(
      env,
      "/api/bootstrap",
      undefined,
      cookie,
    );

    expect(status).toBe(200);
    expect(body.users).toHaveLength(2);
    expect(body.chores).toHaveLength(52);

    const dustGreatRoom = body.chores.find((c) => c.id === "dust-great-room")!;
    expect(dustGreatRoom.description).toContain("Baseboards, window sills, ceiling fan blades");

    const dustTrusses = body.chores.find((c) => c.id === "dust-trusses")!;
    expect(dustTrusses.description).toBe("");

    const washDogs = body.chores.find((c) => c.id === "wash-dogs")!;
    expect(washDogs.pairedChoreIds.sort()).toEqual(["brush-dogs", "cut-dog-nails"]);

    const washSheets = body.chores.find((c) => c.id === "wash-sheets")!;
    expect(washSheets.pairedChoreIds).toEqual(["rotate-mattress"]);
  });

  it("enforces shared username/password login with persistent session cookies and logout", async () => {
    const db = createLocalD1Database(":memory:");

    // Unconfigured credentials -> 503 AUTH_SETUP_REQUIRED
    const unconfiguredEnv: Env = {
      DB: db,
      AUTH_USERNAME: "",
      AUTH_PASSWORD: "",
      AUTH_SECRET: "",
    };
    const res503 = await app.fetch(new Request("http://localhost/api/bootstrap"), unconfiguredEnv);
    expect(res503.status).toBe(503);
    const json503 = (await res503.json()) as { code: string };
    expect(json503.code).toBe("AUTH_SETUP_REQUIRED");

    // Configured credentials without session cookie -> 401 UNAUTHORIZED
    const env = makeTestEnv(db);
    const res401 = await app.fetch(new Request("http://localhost/api/bootstrap"), env);
    expect(res401.status).toBe(401);
    const json401 = (await res401.json()) as { code: string };
    expect(json401.code).toBe("UNAUTHORIZED");

    // Invalid password -> 401 INVALID_CREDENTIALS
    const badLogin = await callApi<{ code: string }>(env, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "household", password: "wrong-password" }),
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.code).toBe("INVALID_CREDENTIALS");

    // Valid login (case-insensitive username) -> 200 + persistent HttpOnly cookie
    const goodLogin = await callApi<{ ok: boolean }>(env, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "Household", password: "secret-password" }),
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.ok).toBe(true);
    const setCookie = goodLogin.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("chore_tracker_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Max-Age=34560000");

    const cookiePair = setCookie.split(";")[0];

    // Authenticated bootstrap succeeds and refreshes the persistent cookie
    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap", undefined, cookiePair);
    expect(boot.status).toBe(200);
    expect(boot.headers.get("set-cookie")).toContain("Max-Age=34560000");

    // Tampered cookie -> 401
    const tampered = await callApi<{ code: string }>(
      env,
      "/api/bootstrap",
      undefined,
      `${cookiePair}tampered`,
    );
    expect(tampered.status).toBe(401);

    // Changing the configured password invalidates old sessions
    const rotatedEnv: Env = { ...env, AUTH_PASSWORD: "new-password" };
    const afterRotate = await callApi<{ code: string }>(
      rotatedEnv,
      "/api/bootstrap",
      undefined,
      cookiePair,
    );
    expect(afterRotate.status).toBe(401);

    // Logout clears the session cookie
    const logoutRes = await callApi<{ ok: boolean }>(
      env,
      "/api/auth/logout",
      { method: "POST" },
      cookiePair,
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("supports creating, editing all fields, pairing/unpairing symmetrically, and deleting chores", async () => {
    const env = makeTestEnv();
    const cookie = await loginAndGetCookie(env);
    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap", undefined, cookie);
    const user1 = boot.body.users[0];

    // 1. Add a new chore paired with Wash Towels
    const createRes = await callApi<{ chore: Chore; chores: Chore[] }>(
      env,
      "/api/chores",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Wash Bath Mats",
          description: "Shake outside before washing",
          durationMinutes: 10,
          isFullDay: false,
          frequencyValue: 4,
          frequencyUnit: "weeks",
          pairedChoreIds: ["wash-towels"],
          initialLastCompleted: {
            completedAt: "2026-12-01T12:00:00.000Z",
            attributedTo: { mode: "user", userId: user1.id },
          },
        }),
      },
      cookie,
    );

    expect(createRes.status).toBe(201);
    expect(createRes.body.chores).toHaveLength(53);
    const created = createRes.body.chore;
    expect(created.pairedChoreIds).toEqual(["wash-towels"]);
    expect(created.lastCompletedByUserId).toBe(user1.id);

    const washTowels = createRes.body.chores.find((c) => c.id === "wash-towels")!;
    expect(washTowels.pairedChoreIds).toContain(created.id);

    // 2. Edit all fields + switch pairings (unpair wash-towels, pair clean-shower) + reset history
    const editRes = await callApi<{ chore: Chore; chores: Chore[] }>(
      env,
      `/api/chores/${created.id}`,
      {
        method: "PUT",
        body: JSON.stringify({
          name: "Wash All Bath Mats",
          description: "Master + guest bath mats",
          durationMinutes: 20,
          isFullDay: false,
          frequencyValue: 1,
          frequencyUnit: "months",
          pairedChoreIds: ["clean-shower"],
          lastCompletedOverride: { mode: "reset" },
        }),
      },
      cookie,
    );

    expect(editRes.status).toBe(200);
    expect(editRes.body.chore.name).toBe("Wash All Bath Mats");
    expect(editRes.body.chore.durationMinutes).toBe(20);
    expect(editRes.body.chore.frequencyUnit).toBe("months");
    expect(editRes.body.chore.lastCompletedAt).toBeNull();
    expect(editRes.body.chore.pairedChoreIds).toEqual(["clean-shower"]);
    expect(
      editRes.body.chores.find((c) => c.id === "wash-towels")!.pairedChoreIds,
    ).not.toContain(created.id);
    expect(editRes.body.chores.find((c) => c.id === "clean-shower")!.pairedChoreIds).toContain(
      created.id,
    );

    // 3. Quick-unpair endpoint removes link symmetrically
    const unpairRes = await callApi<{ chores: Chore[] }>(
      env,
      `/api/chores/${created.id}/pairings/clean-shower`,
      { method: "DELETE" },
      cookie,
    );
    expect(unpairRes.status).toBe(200);
    expect(unpairRes.body.chores.find((c) => c.id === created.id)!.pairedChoreIds).toEqual([]);
    expect(unpairRes.body.chores.find((c) => c.id === "clean-shower")!.pairedChoreIds).toEqual([]);

    // 4. Quick-pair endpoint adds link symmetrically
    const pairRes = await callApi<{ chores: Chore[] }>(
      env,
      `/api/chores/${created.id}/pairings`,
      {
        method: "POST",
        body: JSON.stringify({ targetChoreId: "wash-towels" }),
      },
      cookie,
    );
    expect(pairRes.status).toBe(200);
    expect(pairRes.body.chores.find((c) => c.id === "wash-towels")!.pairedChoreIds).toContain(
      created.id,
    );

    // 5. Delete chore cascades pairings cleanly
    const delRes = await callApi<{ chores: Chore[] }>(
      env,
      `/api/chores/${created.id}`,
      { method: "DELETE" },
      cookie,
    );
    expect(delRes.status).toBe(200);
    expect(delRes.body.chores).toHaveLength(52);
    expect(delRes.body.chores.find((c) => c.id === "wash-towels")!.pairedChoreIds).toEqual([]);
  });

  it("completes bundled chores, tracks 'Both' attribution, lists history, and undoes accurately", async () => {
    const env = makeTestEnv();
    const cookie = await loginAndGetCookie(env);
    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap", undefined, cookie);
    const [user1, user2] = boot.body.users;

    // Complete Wash Sheets + Rotate Mattress together as User 2
    const comp1 = await callApi<{ completionIds: string[]; chores: Chore[] }>(
      env,
      "/api/completions",
      {
        method: "POST",
        body: JSON.stringify({
          choreIds: ["wash-sheets", "rotate-mattress"],
          attributedTo: { mode: "user", userId: user2.id },
          completedAt: "2026-12-06T15:00:00.000Z",
        }),
      },
      cookie,
    );
    expect(comp1.status).toBe(201);
    expect(comp1.body.completionIds).toHaveLength(2);

    const sheetsAfter1 = comp1.body.chores.find((c) => c.id === "wash-sheets")!;
    expect(sheetsAfter1.lastCompletedByUserId).toBe(user2.id);
    expect(sheetsAfter1.nextDueAt).toBe("2026-12-20T15:00:00.000Z");

    // Complete Wash Siding as "Both"
    const compBoth = await callApi<{ completionIds: string[]; chores: Chore[] }>(
      env,
      "/api/completions",
      {
        method: "POST",
        body: JSON.stringify({
          choreIds: ["wash-siding"],
          attributedTo: { mode: "both" },
          completedAt: "2026-12-06T16:00:00.000Z",
        }),
      },
      cookie,
    );
    expect(compBoth.status).toBe(201);
    expect(compBoth.body.chores.find((c) => c.id === "wash-siding")!.lastCompletedByBoth).toBe(
      true,
    );

    // Complete Wash Sheets a second time as User 1, then undo it -> restores User 2's completion!
    const comp2 = await callApi<{ completionIds: string[]; chores: Chore[] }>(
      env,
      "/api/completions",
      {
        method: "POST",
        body: JSON.stringify({
          choreIds: ["wash-sheets"],
          attributedTo: { mode: "user", userId: user1.id },
          completedAt: "2026-12-21T15:00:00.000Z",
        }),
      },
      cookie,
    );

    const historyRes = await callApi<{ completions: CompletionRecord[] }>(
      env,
      "/api/completions",
      undefined,
      cookie,
    );
    expect(historyRes.body.completions).toHaveLength(4);
    expect(historyRes.body.completions[0].canUndo).toBe(true);
    expect(historyRes.body.completions[0].choreDurationMinutes).toBeGreaterThan(0);
    expect(typeof historyRes.body.completions[0].choreIsFullDay).toBe("boolean");

    const undoRes = await callApi<{ chores: Chore[] }>(
      env,
      `/api/completions/${comp2.body.completionIds[0]}/undo`,
      { method: "POST" },
      cookie,
    );
    expect(undoRes.status).toBe(200);
    const restoredSheets = undoRes.body.chores.find((c) => c.id === "wash-sheets")!;
    expect(restoredSheets.lastCompletedByUserId).toBe(user2.id);
    expect(restoredSheets.nextDueAt).toBe("2026-12-20T15:00:00.000Z");
  });

  it("toggles cleaner chores, logs a cleaner visit, records Cleaner history, and batch-undoes cleanly", async () => {
    const env = makeTestEnv();
    const cookie = await loginAndGetCookie(env);
    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap", undefined, cookie);
    const [user1] = boot.body.users;

    // 1. Toggle doneByCleaner via PATCH /api/chores/:id/cleaner
    const toggle1 = await callApi<{ chore: Chore; chores: Chore[] }>(
      env,
      "/api/chores/clean-shower/cleaner",
      {
        method: "PATCH",
        body: JSON.stringify({ doneByCleaner: true }),
      },
      cookie,
    );
    expect(toggle1.status).toBe(200);
    expect(toggle1.body.chore.doneByCleaner).toBe(true);

    const toggle2 = await callApi<{ chore: Chore; chores: Chore[] }>(
      env,
      "/api/chores/vacuum-great-room/cleaner",
      {
        method: "PATCH",
        body: JSON.stringify({ doneByCleaner: true }),
      },
      cookie,
    );
    expect(toggle2.status).toBe(200);
    expect(toggle2.body.chore.doneByCleaner).toBe(true);

    // 2. Complete clean-shower as User 1 first so we can verify batch-undo restores prior user state
    await callApi(
      env,
      "/api/completions",
      {
        method: "POST",
        body: JSON.stringify({
          choreIds: ["clean-shower"],
          attributedTo: { mode: "user", userId: user1.id },
          completedAt: "2026-12-01T12:00:00.000Z",
        }),
      },
      cookie,
    );

    // 3. Log a cleaner visit completing both cleaner chores
    const cleanerVisit = await callApi<{ completionIds: string[]; chores: Chore[] }>(
      env,
      "/api/completions",
      {
        method: "POST",
        body: JSON.stringify({
          choreIds: ["clean-shower", "vacuum-great-room"],
          attributedTo: { mode: "cleaner" },
          completedAt: "2026-12-10T15:00:00.000Z",
        }),
      },
      cookie,
    );
    expect(cleanerVisit.status).toBe(201);
    expect(cleanerVisit.body.completionIds).toHaveLength(2);

    const showerAfter = cleanerVisit.body.chores.find((c) => c.id === "clean-shower")!;
    const greatRoomAfter = cleanerVisit.body.chores.find((c) => c.id === "vacuum-great-room")!;
    expect(showerAfter.lastCompletedByCleaner).toBe(true);
    expect(showerAfter.lastCompletedByUserId).toBeNull();
    expect(showerAfter.nextDueAt).toBe("2026-12-24T15:00:00.000Z");
    expect(greatRoomAfter.lastCompletedByCleaner).toBe(true);

    // 4. Verify history lists completedByCleaner: true
    const history = await callApi<{ completions: CompletionRecord[] }>(
      env,
      "/api/completions",
      undefined,
      cookie,
    );
    const cleanerRecords = history.body.completions.filter((r) => r.completedByCleaner);
    expect(cleanerRecords).toHaveLength(2);

    // 5. Batch-undo the entire cleaner visit in a single request
    const undoBatch = await callApi<{ chores: Chore[] }>(
      env,
      "/api/completions/undo",
      {
        method: "POST",
        body: JSON.stringify({ completionIds: cleanerVisit.body.completionIds }),
      },
      cookie,
    );
    expect(undoBatch.status).toBe(200);

    const showerRestored = undoBatch.body.chores.find((c) => c.id === "clean-shower")!;
    const greatRoomRestored = undoBatch.body.chores.find((c) => c.id === "vacuum-great-room")!;
    expect(showerRestored.lastCompletedByCleaner).toBe(false);
    expect(showerRestored.lastCompletedByUserId).toBe(user1.id);
    expect(showerRestored.lastCompletedAt).toBe("2026-12-01T12:00:00.000Z");
    expect(greatRoomRestored.lastCompletedAt).toBeNull();
    expect(greatRoomRestored.lastCompletedByCleaner).toBe(false);
  });

  it("automatically upgrades a pre-existing v1 database schema to support cleaner columns", async () => {
    const db = createLocalD1Database(":memory:");
    const schemaV1 = readFileSync(
      resolve(process.cwd(), "migrations/0001_initial_schema.sql"),
      "utf8",
    );
    const seedV1 = readFileSync(
      resolve(process.cwd(), "migrations/0002_seed_chores.sql"),
      "utf8",
    );
    await db.exec(schemaV1);
    await db.exec(seedV1);

    const env = makeTestEnv(db);
    const cookie = await loginAndGetCookie(env);

    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap", undefined, cookie);
    expect(boot.status).toBe(200);
    expect(boot.body.chores).toHaveLength(52);
    expect(boot.body.chores.every((c) => c.doneByCleaner === false)).toBe(true);

    const patched = await callApi<{ chore: Chore }>(
      env,
      "/api/chores/dust-bathrooms/cleaner",
      {
        method: "PATCH",
        body: JSON.stringify({ doneByCleaner: true }),
      },
      cookie,
    );
    expect(patched.status).toBe(200);
    expect(patched.body.chore.doneByCleaner).toBe(true);
  });
});
