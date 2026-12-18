import { describe, expect, it } from "vitest";
import {
  computeNextDueAt,
  evaluateChoreForUser,
  filterAndSortEvaluatedChores,
  rankChoreSuggestions,
} from "../src/shared/scheduling";
import type { Chore } from "../src/shared/types";

function makeChore(overrides: Partial<Chore> & { id: string; name: string }): Chore {
  return {
    id: overrides.id,
    name: overrides.name,
    description: overrides.description ?? "",
    durationMinutes: overrides.durationMinutes ?? 15,
    isFullDay: overrides.isFullDay ?? false,
    frequencyValue: overrides.frequencyValue ?? 2,
    frequencyUnit: overrides.frequencyUnit ?? "weeks",
    lastCompletedAt: overrides.lastCompletedAt ?? null,
    lastCompletedByUserId: overrides.lastCompletedByUserId ?? null,
    lastCompletedByBoth: overrides.lastCompletedByBoth ?? false,
    lastCompletedByCleaner: overrides.lastCompletedByCleaner ?? false,
    doneByCleaner: overrides.doneByCleaner ?? false,
    nextDueAt: overrides.nextDueAt ?? null,
    pairedChoreIds: overrides.pairedChoreIds ?? [],
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("scheduling & suggestion engine", () => {
  it("computes calendar-aware next due dates across days, weeks, months, and years", () => {
    expect(computeNextDueAt("2026-01-31T12:00:00.000Z", 1, "months")).toBe(
      "2026-02-28T12:00:00.000Z",
    );
    expect(computeNextDueAt("2026-12-06T12:00:00.000Z", 2, "weeks")).toBe(
      "2026-12-20T12:00:00.000Z",
    );
    expect(computeNextDueAt("2026-12-06T12:00:00.000Z", 1, "years")).toBe(
      "2027-12-06T12:00:00.000Z",
    );
  });

  it("prioritizes shorter-frequency chores on Day 1 when never completed", () => {
    const annual = makeChore({
      id: "wash-siding",
      name: "Wash Siding",
      durationMinutes: 480,
      isFullDay: true,
      frequencyValue: 1,
      frequencyUnit: "years",
    });
    const sixMonth = makeChore({
      id: "rotate-mattress",
      name: "Rotate Mattress",
      durationMinutes: 15,
      frequencyValue: 6,
      frequencyUnit: "months",
    });
    const weekly = makeChore({
      id: "master-bath",
      name: "Clean Fixtures Master Bathroom",
      durationMinutes: 15,
      frequencyValue: 1,
      frequencyUnit: "weeks",
    });

    const ranked = rankChoreSuggestions([annual, sixMonth, weekly], {
      maxDurationMinutes: null,
      currentUserId: "u1",
    });

    expect(ranked.map((r) => r.chore.id)).toEqual([
      "master-bath",
      "rotate-mattress",
      "wash-siding",
    ]);
  });

  it("applies the turn-taking bonus so chores done last by partner rank higher at equal urgency, without starving very overdue chores", () => {
    const nowMs = Date.parse("2026-12-20T12:00:00.000Z");

    const doneByMeJustDue = makeChore({
      id: "c-me",
      name: "Chore Done By Me",
      frequencyValue: 2,
      frequencyUnit: "weeks",
      lastCompletedAt: "2026-12-06T12:00:00.000Z",
      nextDueAt: "2026-12-20T12:00:00.000Z",
      lastCompletedByUserId: "u1",
    });

    const doneByPartnerJustDue = makeChore({
      id: "c-partner",
      name: "Chore Done By Partner",
      frequencyValue: 2,
      frequencyUnit: "weeks",
      lastCompletedAt: "2026-12-06T12:00:00.000Z",
      nextDueAt: "2026-12-20T12:00:00.000Z",
      lastCompletedByUserId: "u2",
    });

    const veryOverdueDoneByMe = makeChore({
      id: "c-very-late",
      name: "Very Overdue Chore",
      frequencyValue: 1,
      frequencyUnit: "weeks",
      lastCompletedAt: "2026-12-06T12:00:00.000Z",
      nextDueAt: "2026-12-13T12:00:00.000Z", // 100% overdue -> ratio 2.0
      lastCompletedByUserId: "u1",
    });

    const ranked = rankChoreSuggestions(
      [doneByMeJustDue, doneByPartnerJustDue, veryOverdueDoneByMe],
      {
        maxDurationMinutes: 30,
        currentUserId: "u1",
        nowMs,
      },
    );

    expect(ranked.map((r) => r.chore.id)).toEqual([
      "c-very-late",
      "c-partner",
      "c-me",
    ]);
    expect(ranked[1].partnerDidLast).toBe(true);
  });

  it("filters by 'Up to X' duration on the main chore while surfacing due paired add-ons even if combined time exceeds filter", () => {
    const washDogs = makeChore({
      id: "wash-dogs",
      name: "Wash Dogs",
      durationMinutes: 45,
      frequencyValue: 1,
      frequencyUnit: "months",
      pairedChoreIds: ["brush-dogs", "cut-dog-nails"],
    });
    const brushDogs = makeChore({
      id: "brush-dogs",
      name: "Brush Dogs",
      durationMinutes: 15,
      frequencyValue: 2,
      frequencyUnit: "weeks",
      pairedChoreIds: ["wash-dogs"],
    });
    const cutNails = makeChore({
      id: "cut-dog-nails",
      name: "Cut Dog Nails",
      durationMinutes: 15,
      frequencyValue: 2,
      frequencyUnit: "months",
      pairedChoreIds: ["wash-dogs"],
    });

    // Under <= 15m, Brush Dogs and Cut Dog Nails can still be suggested solo; Wash Dogs (45m) is excluded
    const under15 = rankChoreSuggestions([washDogs, brushDogs, cutNails], {
      maxDurationMinutes: 15,
      currentUserId: "u1",
    });
    expect(under15.map((r) => r.chore.id)).toEqual(["brush-dogs", "cut-dog-nails"]);
    expect(under15[0].duePairedChores.map((p) => p.id)).toEqual(["wash-dogs"]);

    // Under <= 45m, Wash Dogs is included AND shows both due paired add-ons (+15m each = 75m combined)
    const under45 = rankChoreSuggestions([washDogs, brushDogs, cutNails], {
      maxDurationMinutes: 45,
      currentUserId: "u1",
    });
    const washSuggestion = under45.find((r) => r.chore.id === "wash-dogs")!;
    expect(washSuggestion).toBeDefined();
    expect(washSuggestion.duePairedChores.map((p) => p.id)).toEqual([
      "brush-dogs",
      "cut-dog-nails",
    ]);
  });

  it("supports Get Ahead mode when all matching chores are upcoming", () => {
    const nowMs = Date.parse("2026-12-10T00:00:00.000Z");
    const dueSoon = makeChore({
      id: "due-soon",
      name: "Due Soon",
      durationMinutes: 15,
      frequencyValue: 1,
      frequencyUnit: "weeks",
      lastCompletedAt: "2026-12-04T00:00:00.000Z",
      nextDueAt: "2026-12-11T00:00:00.000Z",
    });
    const dueLater = makeChore({
      id: "due-later",
      name: "Due Later",
      durationMinutes: 15,
      frequencyValue: 2,
      frequencyUnit: "weeks",
      lastCompletedAt: "2026-12-09T00:00:00.000Z",
      nextDueAt: "2026-12-23T00:00:00.000Z",
    });

    expect(
      rankChoreSuggestions([dueSoon, dueLater], {
        maxDurationMinutes: 15,
        currentUserId: "u1",
        includeUpcoming: false,
        nowMs,
      }),
    ).toHaveLength(0);

    const getAhead = rankChoreSuggestions([dueSoon, dueLater], {
      maxDurationMinutes: 15,
      currentUserId: "u1",
      includeUpcoming: true,
      nowMs,
    });
    expect(getAhead.map((r) => r.chore.id)).toEqual(["due-soon", "due-later"]);
  });

  it("searches and sorts All Chores by A-Z, duration, and frequency in both directions", () => {
    const chores = [
      makeChore({
        id: "zebra",
        name: "Wipe Counters",
        description: "Kitchen granite",
        durationMinutes: 5,
        frequencyValue: 2,
        frequencyUnit: "days",
      }),
      makeChore({
        id: "alpha",
        name: "Air Filter Swap",
        description: "HVAC intake",
        durationMinutes: 20,
        frequencyValue: 3,
        frequencyUnit: "months",
      }),
      makeChore({
        id: "full",
        name: "Deep Garage Cleanout",
        durationMinutes: 480,
        isFullDay: true,
        frequencyValue: 1,
        frequencyUnit: "years",
      }),
    ];

    const choresById = new Map(chores.map((c) => [c.id, c]));
    const evaluated = chores.map((c) => evaluateChoreForUser(c, choresById, "u1"));

    // Multi-token search across name + description + duration/frequency text
    expect(
      filterAndSortEvaluatedChores(evaluated, {
        search: "kitchen 5 min",
        choresById,
      }).map((i) => i.chore.id),
    ).toEqual(["zebra"]);

    // Name A-Z & Z-A
    expect(
      filterAndSortEvaluatedChores(evaluated, {
        sortBy: "name",
        sortDir: "asc",
      }).map((i) => i.chore.id),
    ).toEqual(["alpha", "full", "zebra"]);

    expect(
      filterAndSortEvaluatedChores(evaluated, {
        sortBy: "name",
        sortDir: "desc",
      }).map((i) => i.chore.id),
    ).toEqual(["zebra", "full", "alpha"]);

    // Duration shortest -> longest & longest -> shortest
    expect(
      filterAndSortEvaluatedChores(evaluated, {
        sortBy: "duration",
        sortDir: "asc",
      }).map((i) => i.chore.id),
    ).toEqual(["zebra", "alpha", "full"]);

    expect(
      filterAndSortEvaluatedChores(evaluated, {
        sortBy: "duration",
        sortDir: "desc",
      }).map((i) => i.chore.id),
    ).toEqual(["full", "alpha", "zebra"]);

    // Frequency most frequent -> least frequent & reverse
    expect(
      filterAndSortEvaluatedChores(evaluated, {
        sortBy: "frequency",
        sortDir: "asc",
      }).map((i) => i.chore.id),
    ).toEqual(["zebra", "alpha", "full"]);

    expect(
      filterAndSortEvaluatedChores(evaluated, {
        sortBy: "frequency",
        sortDir: "desc",
      }).map((i) => i.chore.id),
    ).toEqual(["full", "alpha", "zebra"]);
  });

  it("gives neutral turn bonus for cleaner completions and filters/searches cleaner chores", () => {
    const nowMs = Date.parse("2026-12-20T12:00:00.000Z");
    const cleanerChore = makeChore({
      id: "bath",
      name: "Clean Fixtures Master Bathroom",
      doneByCleaner: true,
      lastCompletedAt: "2026-12-06T12:00:00.000Z",
      nextDueAt: "2026-12-20T12:00:00.000Z",
      lastCompletedByCleaner: true,
    });
    const regularChore = makeChore({
      id: "dog-poop",
      name: "Clean up Dog Poop",
      doneByCleaner: false,
    });

    const chores = [cleanerChore, regularChore];
    const choresById = new Map(chores.map((c) => [c.id, c]));
    const evalCleaner = evaluateChoreForUser(cleanerChore, choresById, "u1", nowMs);

    expect(evalCleaner.turnBonus).toBe(0.12);
    expect(evalCleaner.partnerDidLast).toBe(false);

    const evaluated = chores.map((c) => evaluateChoreForUser(c, choresById, "u1", nowMs));
    expect(
      filterAndSortEvaluatedChores(evaluated, { statusFilter: "cleaner", choresById }).map(
        (i) => i.chore.id,
      ),
    ).toEqual(["bath"]);

    expect(
      filterAndSortEvaluatedChores(evaluated, { search: "cleaner", choresById }).map(
        (i) => i.chore.id,
      ),
    ).toEqual(["bath"]);
  });
});
