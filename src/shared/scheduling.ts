import type { Chore, ChoreScoreDetails, FrequencyUnit } from "./types";

const MS_PER_DAY = 86_400_000;

export function frequencyToApproxDays(value: number, unit: FrequencyUnit): number {
  switch (unit) {
    case "days":
      return value;
    case "weeks":
      return value * 7;
    case "months":
      return value * 30.4375;
    case "years":
      return value * 365.25;
  }
}

/**
 * Adds a frequency interval to a completion timestamp in UTC-safe calendar arithmetic.
 * Rolling from completion date prevents late chores from immediately re-triggering.
 */
export function computeNextDueAt(
  completedAtIso: string,
  value: number,
  unit: FrequencyUnit,
): string {
  const start = new Date(completedAtIso);
  if (Number.isNaN(start.getTime())) {
    throw new Error(`Invalid completedAt timestamp: ${completedAtIso}`);
  }

  const next = new Date(start.getTime());
  switch (unit) {
    case "days":
      next.setUTCDate(next.getUTCDate() + value);
      break;
    case "weeks":
      next.setUTCDate(next.getUTCDate() + value * 7);
      break;
    case "months": {
      const originalDay = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + value);
      const daysInTargetMonth = new Date(
        Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
      ).getUTCDate();
      next.setUTCDate(Math.min(originalDay, daysInTargetMonth));
      break;
    }
    case "years": {
      const originalDay = next.getUTCDate();
      const targetMonth = next.getUTCMonth();
      next.setUTCDate(1);
      next.setUTCFullYear(next.getUTCFullYear() + value);
      const daysInTargetMonth = new Date(
        Date.UTC(next.getUTCFullYear(), targetMonth + 1, 0),
      ).getUTCDate();
      next.setUTCMonth(targetMonth, Math.min(originalDay, daysInTargetMonth));
      break;
    }
  }

  return next.toISOString();
}

export function isChoreDue(chore: Chore, nowMs: number = Date.now()): boolean {
  if (!chore.lastCompletedAt || !chore.nextDueAt) {
    return true;
  }
  const dueMs = Date.parse(chore.nextDueAt);
  if (Number.isNaN(dueMs)) {
    return true;
  }
  return nowMs >= dueMs;
}

export function evaluateChoreForUser(
  chore: Chore,
  choresById: ReadonlyMap<string, Chore>,
  currentUserId: string | null,
  nowMs: number = Date.now(),
): ChoreScoreDetails {
  const cycleDays = Math.max(1, frequencyToApproxDays(chore.frequencyValue, chore.frequencyUnit));
  let neverCompleted = false;
  let isDue = false;
  let progressRatio = 1;
  let baseScore = 1;

  if (!chore.lastCompletedAt || !chore.nextDueAt) {
    neverCompleted = true;
    isDue = true;
    progressRatio = 1;
    // Favor shorter-cycle chores on Day 1 (weekly = 2.0, 2-week = 1.5, 6-month = 1.04)
    baseScore = 1 + 7 / cycleDays;
  } else {
    const lastMs = Date.parse(chore.lastCompletedAt);
    const dueMs = Date.parse(chore.nextDueAt);
    const cycleMs = Math.max(MS_PER_DAY, dueMs - lastMs);
    const elapsedMs = Math.max(0, nowMs - lastMs);
    progressRatio = elapsedMs / cycleMs;
    isDue = nowMs >= dueMs;
    baseScore = progressRatio;
  }

  let turnBonus = 0.12;
  let partnerDidLast = false;

  if (currentUserId && chore.lastCompletedAt) {
    if (chore.lastCompletedByBoth || chore.lastCompletedByCleaner) {
      turnBonus = 0.12;
    } else if (chore.lastCompletedByUserId && chore.lastCompletedByUserId !== currentUserId) {
      turnBonus = 0.25;
      partnerDidLast = true;
    } else if (chore.lastCompletedByUserId === currentUserId) {
      turnBonus = 0;
    }
  }

  const duePairedChores: Chore[] = [];
  for (const pairedId of chore.pairedChoreIds) {
    const paired = choresById.get(pairedId);
    if (paired && isChoreDue(paired, nowMs)) {
      duePairedChores.push(paired);
    }
  }
  duePairedChores.sort((a, b) => a.durationMinutes - b.durationMinutes || a.name.localeCompare(b.name));

  return {
    chore,
    isDue,
    neverCompleted,
    progressRatio,
    baseScore,
    turnBonus,
    totalScore: baseScore + turnBonus,
    partnerDidLast,
    duePairedChores,
  };
}

export interface SuggestionQueryOptions {
  maxDurationMinutes: number | null;
  currentUserId: string | null;
  includeUpcoming?: boolean;
  nowMs?: number;
}

export function rankChoreSuggestions(
  chores: Chore[],
  options: SuggestionQueryOptions,
): ChoreScoreDetails[] {
  const nowMs = options.nowMs ?? Date.now();
  const choresById = new Map(chores.map((c) => [c.id, c]));

  const matchingDuration = chores.filter((chore) => {
    if (options.maxDurationMinutes === null) {
      return true;
    }
    if (chore.isFullDay) {
      return options.maxDurationMinutes >= 480;
    }
    return chore.durationMinutes <= options.maxDurationMinutes;
  });

  const evaluated = matchingDuration.map((chore) =>
    evaluateChoreForUser(chore, choresById, options.currentUserId, nowMs),
  );

  const filtered = options.includeUpcoming
    ? evaluated.filter((item) => !item.isDue)
    : evaluated.filter((item) => item.isDue);

  filtered.sort((a, b) => {
    if (Math.abs(b.totalScore - a.totalScore) > 1e-6) {
      return b.totalScore - a.totalScore;
    }
    if (a.chore.durationMinutes !== b.chore.durationMinutes) {
      return a.chore.durationMinutes - b.chore.durationMinutes;
    }
    return a.chore.name.localeCompare(b.chore.name);
  });

  return filtered;
}

export function formatDuration(durationMinutes: number, isFullDay: boolean): string {
  if (isFullDay) {
    return "Full Day";
  }
  if (durationMinutes < 60) {
    return `${durationMinutes} min`;
  }
  const hours = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;
  if (mins === 0) {
    return hours === 1 ? "1 hr" : `${hours} hrs`;
  }
  return `${hours}h ${mins}m`;
}

export function formatFrequency(value: number, unit: FrequencyUnit): string {
  const singular = unit.slice(0, -1);
  if (value === 1) {
    return `Every ${singular}`;
  }
  return `Every ${value} ${unit}`;
}

export function formatDueSummary(chore: Chore, nowMs: number = Date.now()): string {
  if (!chore.lastCompletedAt || !chore.nextDueAt) {
    return "Not completed yet";
  }
  const dueMs = Date.parse(chore.nextDueAt);
  const diffDays = Math.round((dueMs - nowMs) / MS_PER_DAY);
  if (diffDays < -1) {
    return `Overdue by ${Math.abs(diffDays)} days`;
  }
  if (diffDays === -1) {
    return "Overdue by 1 day";
  }
  if (diffDays === 0) {
    return "Due today";
  }
  if (diffDays === 1) {
    return "Due tomorrow";
  }
  return `Due in ${diffDays} days`;
}

export type ChoreStatusFilter = "all" | "due" | "upcoming" | "paired" | "cleaner";
export type ChoreSortField = "priority" | "name" | "duration" | "frequency";
export type SortDirection = "asc" | "desc";

export interface FilterAndSortChoresOptions {
  search?: string;
  statusFilter?: ChoreStatusFilter;
  maxDuration?: number | null;
  sortBy?: ChoreSortField;
  sortDir?: SortDirection;
  choresById?: ReadonlyMap<string, Chore>;
}

export function getDefaultSortDirection(field: ChoreSortField): SortDirection {
  return field === "priority" ? "desc" : "asc";
}

function compareChoreNames(a: Chore, b: Chore): number {
  return a.name.localeCompare(b.name, undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

function effectiveDurationForSort(chore: Chore): number {
  return chore.isFullDay ? Math.max(1440, chore.durationMinutes) : chore.durationMinutes;
}

export function filterAndSortEvaluatedChores(
  items: ChoreScoreDetails[],
  options: FilterAndSortChoresOptions,
): ChoreScoreDetails[] {
  const tokens = (options.search ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const statusFilter = options.statusFilter ?? "all";
  const maxDuration = options.maxDuration ?? null;
  const sortBy = options.sortBy ?? "priority";
  const sortDir = options.sortDir ?? getDefaultSortDirection(sortBy);
  const dirMultiplier = sortDir === "asc" ? 1 : -1;

  const filtered = items.filter((item) => {
    const { chore, isDue } = item;
    if (tokens.length > 0) {
      const pairedNames = options.choresById
        ? chore.pairedChoreIds
            .map((pid) => options.choresById?.get(pid)?.name ?? "")
            .join(" ")
        : "";
      const hay = [
        chore.name,
        chore.description,
        formatDuration(chore.durationMinutes, chore.isFullDay),
        formatFrequency(chore.frequencyValue, chore.frequencyUnit),
        pairedNames,
        chore.doneByCleaner ? "cleaner" : "",
      ]
        .join(" ")
        .toLowerCase();

      if (!tokens.every((tok) => hay.includes(tok))) {
        return false;
      }
    }

    if (statusFilter === "due" && !isDue) return false;
    if (statusFilter === "upcoming" && isDue) return false;
    if (statusFilter === "paired" && chore.pairedChoreIds.length === 0) return false;
    if (statusFilter === "cleaner" && !chore.doneByCleaner) return false;

    if (maxDuration !== null) {
      if (chore.isFullDay) return false;
      if (chore.durationMinutes > maxDuration) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === "name") {
      return dirMultiplier * compareChoreNames(a.chore, b.chore);
    }

    if (sortBy === "duration") {
      const diff =
        effectiveDurationForSort(a.chore) - effectiveDurationForSort(b.chore);
      if (diff !== 0) {
        return dirMultiplier * diff;
      }
      return compareChoreNames(a.chore, b.chore);
    }

    if (sortBy === "frequency") {
      const daysA = frequencyToApproxDays(a.chore.frequencyValue, a.chore.frequencyUnit);
      const daysB = frequencyToApproxDays(b.chore.frequencyValue, b.chore.frequencyUnit);
      const diff = daysA - daysB;
      if (Math.abs(diff) > 1e-6) {
        return dirMultiplier * diff;
      }
      return compareChoreNames(a.chore, b.chore);
    }

    // priority: "desc" means due & highest score first; "asc" reverses urgency
    if (a.isDue !== b.isDue) {
      const dueOrder = a.isDue ? -1 : 1;
      return sortDir === "desc" ? dueOrder : -dueOrder;
    }
    const scoreDiff = b.totalScore - a.totalScore;
    if (Math.abs(scoreDiff) > 1e-6) {
      return sortDir === "desc" ? scoreDiff : -scoreDiff;
    }
    return compareChoreNames(a.chore, b.chore);
  });

  return filtered;
}
