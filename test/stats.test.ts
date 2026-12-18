import { describe, expect, it } from "vitest";
import { computeChoreStats, formatTotalMinutes } from "../src/shared/stats";
import type { Chore, CompletionRecord, HouseholdUser } from "../src/shared/types";

const USERS: HouseholdUser[] = [
  {
    id: "u1",
    email: "alex@example.com",
    displayName: "Alex",
    avatarColor: "#0d9488",
    nameConfirmed: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "u2",
    email: "sam@example.com",
    displayName: "Sam",
    avatarColor: "#d97706",
    nameConfirmed: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

function makeChore(overrides: Partial<Chore> & { id: string; name: string }): Chore {
  return {
    id: overrides.id,
    name: overrides.name,
    description: overrides.description ?? "",
    durationMinutes: overrides.durationMinutes ?? 15,
    isFullDay: overrides.isFullDay ?? false,
    frequencyValue: overrides.frequencyValue ?? 1,
    frequencyUnit: overrides.frequencyUnit ?? "weeks",
    lastCompletedAt: overrides.lastCompletedAt ?? null,
    lastCompletedByUserId: overrides.lastCompletedByUserId ?? null,
    lastCompletedByBoth: overrides.lastCompletedByBoth ?? false,
    lastCompletedByCleaner: overrides.lastCompletedByCleaner ?? false,
    doneByCleaner: overrides.doneByCleaner ?? false,
    nextDueAt: overrides.nextDueAt ?? null,
    pairedChoreIds: overrides.pairedChoreIds ?? [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("household chore stats engine", () => {
  it("formats total minutes cleanly into hours and minutes", () => {
    expect(formatTotalMinutes(0)).toBe("0m");
    expect(formatTotalMinutes(25)).toBe("25m");
    expect(formatTotalMinutes(60)).toBe("1h");
    expect(formatTotalMinutes(135)).toBe("2h 15m");
  });

  it("aggregates completions, time invested, contributors, top chores, and date ranges", () => {
    const nowMs = Date.parse("2026-12-07T18:00:00.000Z");

    const chores: Chore[] = [
      makeChore({
        id: "dishes",
        name: "Wash Dishes",
        durationMinutes: 15,
        lastCompletedAt: "2026-12-07T12:00:00.000Z",
        nextDueAt: "2026-12-09T12:00:00.000Z", // up to date
      }),
      makeChore({
        id: "lawn",
        name: "Mow Lawn",
        durationMinutes: 90,
        lastCompletedAt: "2026-12-05T14:00:00.000Z",
        nextDueAt: "2026-12-19T14:00:00.000Z", // up to date
      }),
      makeChore({
        id: "siding",
        name: "Wash Siding",
        durationMinutes: 480,
        isFullDay: true,
        lastCompletedAt: null,
        nextDueAt: null, // due & never completed
      }),
    ];

    const completions: CompletionRecord[] = [
      {
        id: "c1",
        choreId: "dishes",
        choreName: "Wash Dishes",
        choreDurationMinutes: 15,
        choreIsFullDay: false,
        completedByUserId: "u1",
        completedByUserName: "Alex",
        completedByBoth: false,
        completedByCleaner: false,
        completedAt: "2026-12-07T12:00:00.000Z",
        canUndo: true,
      },
      {
        id: "c2",
        choreId: "dishes",
        choreName: "Wash Dishes",
        choreDurationMinutes: 15,
        choreIsFullDay: false,
        completedByUserId: "u1",
        completedByUserName: "Alex",
        completedByBoth: false,
        completedByCleaner: false,
        completedAt: "2026-12-06T12:00:00.000Z",
        canUndo: false,
      },
      {
        id: "c3",
        choreId: "lawn",
        choreName: "Mow Lawn",
        choreDurationMinutes: 90,
        choreIsFullDay: false,
        completedByUserId: "u2",
        completedByUserName: "Sam",
        completedByBoth: false,
        completedByCleaner: false,
        completedAt: "2026-12-05T14:00:00.000Z",
        canUndo: true,
      },
      {
        id: "c4",
        choreId: "siding",
        choreName: "Wash Siding",
        choreDurationMinutes: 480,
        choreIsFullDay: true,
        completedByUserId: null,
        completedByUserName: null,
        completedByBoth: true,
        completedByCleaner: false,
        completedAt: "2026-10-01T15:00:00.000Z", // older than 30d
        canUndo: true,
      },
    ];

    const allTime = computeChoreStats(completions, chores, USERS, "all", nowMs);
    expect(allTime.totalCompletions).toBe(4);
    expect(allTime.totalMinutes).toBe(600); // 15 + 15 + 90 + 480
    expect(allTime.uniqueChoresCompleted).toBe(3);
    expect(allTime.activeDays).toBe(4);

    // Health check: 2 of 3 chores up to date (67%)
    expect(allTime.health.upToDateCount).toBe(2);
    expect(allTime.health.dueCount).toBe(1);
    expect(allTime.health.neverCompletedCount).toBe(1);
    expect(allTime.health.upToDatePercent).toBe(67);

    // Contributors breakdown
    const alex = allTime.contributors.find((c) => c.key === "u1")!;
    const sam = allTime.contributors.find((c) => c.key === "u2")!;
    const both = allTime.contributors.find((c) => c.isBoth)!;
    expect(alex.soloCount).toBe(2);
    expect(alex.soloMinutes).toBe(30);
    expect(alex.sharedCount).toBe(1);
    expect(sam.soloCount).toBe(1);
    expect(sam.soloMinutes).toBe(90);
    expect(both.soloCount).toBe(1);
    expect(both.soloMinutes).toBe(480);

    // Top by count vs top by minutes
    expect(allTime.topByCount[0].choreId).toBe("dishes");
    expect(allTime.topByMinutes[0].choreId).toBe("siding");

    // 7-day range excludes October completion
    const last7d = computeChoreStats(completions, chores, USERS, "7d", nowMs);
    expect(last7d.totalCompletions).toBe(3);
    expect(last7d.totalMinutes).toBe(120);
    expect(last7d.buckets).toHaveLength(7);
  });

  it("tracks cleaner completions under a dedicated Cleaner contributor without skewing household members", () => {
    const nowMs = Date.parse("2026-12-10T18:00:00.000Z");
    const chores: Chore[] = [
      makeChore({ id: "bath", name: "Clean Bathroom", durationMinutes: 30, doneByCleaner: true }),
      makeChore({ id: "vac", name: "Vacuum Great Room", durationMinutes: 45, doneByCleaner: true }),
    ];

    const completions: CompletionRecord[] = [
      {
        id: "c1",
        choreId: "bath",
        choreName: "Clean Bathroom",
        choreDurationMinutes: 30,
        choreIsFullDay: false,
        completedByUserId: "u1",
        completedByUserName: "Alex",
        completedByBoth: false,
        completedByCleaner: false,
        completedAt: "2026-12-08T12:00:00.000Z",
        canUndo: false,
      },
      {
        id: "c2",
        choreId: "vac",
        choreName: "Vacuum Great Room",
        choreDurationMinutes: 45,
        choreIsFullDay: false,
        completedByUserId: null,
        completedByUserName: null,
        completedByBoth: false,
        completedByCleaner: true,
        completedAt: "2026-12-10T12:00:00.000Z",
        canUndo: true,
      },
    ];

    const stats = computeChoreStats(completions, chores, USERS, "all", nowMs);
    const cleaner = stats.contributors.find((c) => c.key === "__cleaner__");
    const former = stats.contributors.find((c) => c.key === "__other__");
    const alex = stats.contributors.find((c) => c.key === "u1")!;

    expect(cleaner).toBeDefined();
    expect(cleaner!.label).toBe("Cleaner");
    expect(cleaner!.soloCount).toBe(1);
    expect(cleaner!.soloMinutes).toBe(45);
    expect(cleaner!.sharedCount).toBe(0);
    expect(former).toBeUndefined();
    expect(alex.soloCount).toBe(1);
    expect(alex.sharedCount).toBe(0);
  });
});
