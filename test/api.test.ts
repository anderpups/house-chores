import { describe, expect, it } from "vitest";
import { app } from "../worker/app";
import { createLocalD1Database } from "../scripts/local-d1";
import type { BootstrapResponse, Chore, CompletionRecord } from "../src/shared/types";

function makeDevEnv(db = createLocalD1Database(":memory:")): Env {
  return {
    DB: db,
    DEV_AUTH_BYPASS: "true",
    DEV_USER_1_EMAIL: "alex@house.local",
    DEV_USER_2_EMAIL: "sam@house.local",
    TEAM_DOMAIN: "",
    POLICY_AUD: "",
  };
}

async function callApi<T>(
  env: Env,
  path: string,
  init?: RequestInit,
  devEmail = "alex@house.local",
): Promise<{ status: number; body: T }> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (devEmail) {
    headers.set("X-Dev-User-Email", devEmail);
  }
  const req = new Request(`http://localhost${path}`, { ...init, headers });
  const res = await app.fetch(req, env);
  const body = (await res.json()) as T;
  return { status: res.status, body };
}

describe("Worker API & D1 integration", () => {
  it("auto-seeds 52 chores, room-dusting descriptions, and 3 symmetric pairings on first request", async () => {
    const env = makeDevEnv();
    const { status, body } = await callApi<BootstrapResponse>(env, "/api/bootstrap");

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

  it("enforces Cloudflare Access lock-down in production mode and blocks a 3rd household user", async () => {
    const db = createLocalD1Database(":memory:");

    // Unconfigured production mode -> 503 ACCESS_SETUP_REQUIRED
    const unconfiguredProd: Env = {
      DB: db,
      DEV_AUTH_BYPASS: "false",
      DEV_USER_1_EMAIL: "",
      DEV_USER_2_EMAIL: "",
      TEAM_DOMAIN: "",
      POLICY_AUD: "",
    };
    const res503 = await app.fetch(new Request("http://localhost/api/bootstrap"), unconfiguredProd);
    expect(res503.status).toBe(503);
    const json503 = (await res503.json()) as { code: string };
    expect(json503.code).toBe("ACCESS_SETUP_REQUIRED");

    // Configured production mode without JWT -> 403 MISSING_ACCESS_TOKEN
    const configuredProd: Env = {
      ...unconfiguredProd,
      TEAM_DOMAIN: "https://example.cloudflareaccess.com",
      POLICY_AUD: "aud123",
    };
    const res403 = await app.fetch(new Request("http://localhost/api/bootstrap"), configuredProd);
    expect(res403.status).toBe(403);

    // 3rd user rejected when 2 users already exist
    const devEnv = makeDevEnv(db);
    await callApi(devEnv, "/api/bootstrap");
    const intruder = await callApi<{ code: string }>(
      devEnv,
      "/api/bootstrap",
      undefined,
      "stranger@outside.com",
    );
    expect(intruder.status).toBe(403);
    expect(intruder.body.code).toBe("HOUSEHOLD_FULL");
  });

  it("supports creating, editing all fields, pairing/unpairing symmetrically, and deleting chores", async () => {
    const env = makeDevEnv();
    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap");
    const user1 = boot.body.users[0];

    // 1. Add a new chore paired with Wash Towels
    const createRes = await callApi<{ chore: Chore; chores: Chore[] }>(env, "/api/chores", {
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
    });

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
    );
    expect(pairRes.status).toBe(200);
    expect(pairRes.body.chores.find((c) => c.id === "wash-towels")!.pairedChoreIds).toContain(
      created.id,
    );

    // 5. Delete chore cascades pairings cleanly
    const delRes = await callApi<{ chores: Chore[] }>(env, `/api/chores/${created.id}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.chores).toHaveLength(52);
    expect(delRes.body.chores.find((c) => c.id === "wash-towels")!.pairedChoreIds).toEqual([]);
  });

  it("completes bundled chores, tracks 'Both' attribution, lists history, and undoes accurately", async () => {
    const env = makeDevEnv();
    const boot = await callApi<BootstrapResponse>(env, "/api/bootstrap");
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
    );

    const historyRes = await callApi<{ completions: CompletionRecord[] }>(env, "/api/completions");
    expect(historyRes.body.completions).toHaveLength(4);
    expect(historyRes.body.completions[0].canUndo).toBe(true);

    const undoRes = await callApi<{ chores: Chore[] }>(
      env,
      `/api/completions/${comp2.body.completionIds[0]}/undo`,
      { method: "POST" },
    );
    expect(undoRes.status).toBe(200);
    const restoredSheets = undoRes.body.chores.find((c) => c.id === "wash-sheets")!;
    expect(restoredSheets.lastCompletedByUserId).toBe(user2.id);
    expect(restoredSheets.nextDueAt).toBe("2026-12-20T15:00:00.000Z");
  });
});
