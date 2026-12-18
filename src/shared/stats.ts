import type { Chore, CompletionRecord, HouseholdUser } from "./types";
import { isChoreDue } from "./scheduling";

export type StatsRange = "7d" | "30d" | "90d" | "year" | "all";

export interface ContributorStats {
  key: string;
  label: string;
  color: string;
  isBoth: boolean;
  soloCount: number;
  sharedCount: number;
  totalAttributedCount: number;
  soloMinutes: number;
  sharedMinutes: number;
  totalAttributedMinutes: number;
  countSharePercent: number;
  minutesSharePercent: number;
}

export interface ActivityBucket {
  label: string;
  sublabel?: string;
  startMs: number;
  endMs: number;
  count: number;
  minutes: number;
}

export interface TopChoreStat {
  choreId: string;
  choreName: string;
  count: number;
  totalMinutes: number;
  lastCompletedAt: string;
}

export interface WeekdayStat {
  dayIndex: number;
  shortLabel: string;
  count: number;
  minutes: number;
}

export interface HouseholdHealthSummary {
  totalChores: number;
  upToDateCount: number;
  dueCount: number;
  neverCompletedCount: number;
  upToDatePercent: number;
}

export interface ComputedChoreStats {
  totalCompletions: number;
  totalMinutes: number;
  activeDays: number;
  uniqueChoresCompleted: number;
  avgPerWeek: number;
  contributors: ContributorStats[];
  buckets: ActivityBucket[];
  topByCount: TopChoreStat[];
  topByMinutes: TopChoreStat[];
  weekdays: WeekdayStat[];
  busiestWeekday: WeekdayStat | null;
  health: HouseholdHealthSummary;
}

const MS_PER_DAY = 86_400_000;
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatTotalMinutes(minutes: number): string {
  if (minutes <= 0) return "0m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function getRangeStartMs(range: StatsRange, nowMs: number = Date.now()): number | null {
  const now = new Date(nowMs);
  switch (range) {
    case "7d": {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      d.setDate(d.getDate() - 6);
      return d.getTime();
    }
    case "30d": {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      d.setDate(d.getDate() - 29);
      return d.getTime();
    }
    case "90d": {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      d.setDate(d.getDate() - 89);
      return d.getTime();
    }
    case "year": {
      return new Date(now.getFullYear(), 0, 1).getTime();
    }
    case "all":
      return null;
  }
}

function buildActivityBuckets(
  records: Array<{ completedMs: number; minutes: number }>,
  range: StatsRange,
  nowMs: number,
): ActivityBucket[] {
  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const tomorrowStart = todayStart + MS_PER_DAY;

  if (range === "7d") {
    const buckets: ActivityBucket[] = [];
    for (let i = 6; i >= 0; i--) {
      const startMs = todayStart - i * MS_PER_DAY;
      const endMs = startMs + MS_PER_DAY;
      const d = new Date(startMs);
      buckets.push({
        label: i === 0 ? "Today" : SHORT_WEEKDAYS[d.getDay()],
        sublabel: `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`,
        startMs,
        endMs,
        count: 0,
        minutes: 0,
      });
    }
    for (const rec of records) {
      for (const b of buckets) {
        if (rec.completedMs >= b.startMs && rec.completedMs < b.endMs) {
          b.count += 1;
          b.minutes += rec.minutes;
          break;
        }
      }
    }
    return buckets;
  }

  if (range === "30d" || range === "90d") {
    const numWeeks = range === "30d" ? 5 : 13;
    const totalDays = range === "30d" ? 30 : 91;
    const bucketSpanDays = Math.ceil(totalDays / numWeeks);
    const firstStart = tomorrowStart - numWeeks * bucketSpanDays * MS_PER_DAY;
    const buckets: ActivityBucket[] = [];

    for (let i = 0; i < numWeeks; i++) {
      const startMs = firstStart + i * bucketSpanDays * MS_PER_DAY;
      const endMs =
        i === numWeeks - 1 ? tomorrowStart : startMs + bucketSpanDays * MS_PER_DAY;
      const d = new Date(startMs);
      buckets.push({
        label: `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`,
        startMs,
        endMs,
        count: 0,
        minutes: 0,
      });
    }
    for (const rec of records) {
      for (const b of buckets) {
        if (rec.completedMs >= b.startMs && rec.completedMs < b.endMs) {
          b.count += 1;
          b.minutes += rec.minutes;
          break;
        }
      }
    }
    return buckets;
  }

  // "year" or "all": monthly buckets (up to 12 months)
  let monthCount = 6;
  if (range === "year") {
    monthCount = now.getMonth() + 1;
  } else if (records.length > 0) {
    const earliestMs = records.reduce(
      (min, r) => (r.completedMs < min ? r.completedMs : min),
      records[0].completedMs,
    );
    const earliest = new Date(earliestMs);
    const diffMonths =
      (now.getFullYear() - earliest.getFullYear()) * 12 +
      (now.getMonth() - earliest.getMonth()) +
      1;
    monthCount = Math.min(12, Math.max(6, diffMonths));
  }

  const buckets: ActivityBucket[] = [];
  for (let i = monthCount - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    buckets.push({
      label: SHORT_MONTHS[start.getMonth()],
      sublabel: String(start.getFullYear()),
      startMs: start.getTime(),
      endMs: end.getTime(),
      count: 0,
      minutes: 0,
    });
  }

  for (const rec of records) {
    for (const b of buckets) {
      if (rec.completedMs >= b.startMs && rec.completedMs < b.endMs) {
        b.count += 1;
        b.minutes += rec.minutes;
        break;
      }
    }
  }
  return buckets;
}

export function computeChoreStats(
  completions: CompletionRecord[],
  chores: Chore[],
  users: HouseholdUser[],
  range: StatsRange,
  nowMs: number = Date.now(),
): ComputedChoreStats {
  const choresById = new Map(chores.map((c) => [c.id, c]));
  const rangeStartMs = getRangeStartMs(range, nowMs);

  const filtered: Array<{
    record: CompletionRecord;
    completedMs: number;
    minutes: number;
  }> = [];

  for (const rec of completions) {
    const completedMs = Date.parse(rec.completedAt);
    if (Number.isNaN(completedMs)) continue;
    if (rangeStartMs !== null && completedMs < rangeStartMs) continue;

    const fallbackDuration = choresById.get(rec.choreId)?.durationMinutes ?? 15;
    const minutes =
      typeof rec.choreDurationMinutes === "number" && rec.choreDurationMinutes > 0
        ? rec.choreDurationMinutes
        : fallbackDuration;

    filtered.push({ record: rec, completedMs, minutes });
  }

  const totalCompletions = filtered.length;
  const totalMinutes = filtered.reduce((sum, item) => sum + item.minutes, 0);

  const activeDayKeys = new Set<string>();
  const uniqueChoreIds = new Set<string>();
  const weekdays: WeekdayStat[] = SHORT_WEEKDAYS.map((shortLabel, dayIndex) => ({
    dayIndex,
    shortLabel,
    count: 0,
    minutes: 0,
  }));

  const choreAgg = new Map<string, TopChoreStat>();

  let bothCount = 0;
  let bothMinutes = 0;
  let cleanerCount = 0;
  let cleanerMinutes = 0;
  const userSoloCounts = new Map<string, number>();
  const userSoloMinutes = new Map<string, number>();

  for (const u of users) {
    userSoloCounts.set(u.id, 0);
    userSoloMinutes.set(u.id, 0);
  }

  let unknownSoloCount = 0;
  let unknownSoloMinutes = 0;

  for (const { record, completedMs, minutes } of filtered) {
    const d = new Date(completedMs);
    const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    activeDayKeys.add(dayKey);
    uniqueChoreIds.add(record.choreId);

    const wd = weekdays[d.getDay()];
    wd.count += 1;
    wd.minutes += minutes;

    const existingChore = choreAgg.get(record.choreId);
    if (!existingChore) {
      choreAgg.set(record.choreId, {
        choreId: record.choreId,
        choreName: record.choreName,
        count: 1,
        totalMinutes: minutes,
        lastCompletedAt: record.completedAt,
      });
    } else {
      existingChore.count += 1;
      existingChore.totalMinutes += minutes;
      if (Date.parse(record.completedAt) > Date.parse(existingChore.lastCompletedAt)) {
        existingChore.lastCompletedAt = record.completedAt;
      }
    }

    if (record.completedByBoth) {
      bothCount += 1;
      bothMinutes += minutes;
    } else if (record.completedByCleaner) {
      cleanerCount += 1;
      cleanerMinutes += minutes;
    } else if (record.completedByUserId && userSoloCounts.has(record.completedByUserId)) {
      userSoloCounts.set(
        record.completedByUserId,
        (userSoloCounts.get(record.completedByUserId) ?? 0) + 1,
      );
      userSoloMinutes.set(
        record.completedByUserId,
        (userSoloMinutes.get(record.completedByUserId) ?? 0) + minutes,
      );
    } else {
      unknownSoloCount += 1;
      unknownSoloMinutes += minutes;
    }
  }

  // Span in weeks for weekly pace calculation
  let spanDays = 7;
  if (range === "7d") {
    spanDays = 7;
  } else if (range === "30d") {
    spanDays = 30;
  } else if (range === "90d") {
    spanDays = 90;
  } else if (range === "year" && rangeStartMs !== null) {
    spanDays = Math.max(7, Math.ceil((nowMs - rangeStartMs) / MS_PER_DAY));
  } else if (filtered.length > 0) {
    const earliestMs = filtered.reduce(
      (min, item) => (item.completedMs < min ? item.completedMs : min),
      filtered[0].completedMs,
    );
    spanDays = Math.max(7, Math.ceil((nowMs - earliestMs) / MS_PER_DAY) || 1);
  }
  const avgPerWeek =
    totalCompletions === 0 ? 0 : Math.round((totalCompletions / (spanDays / 7)) * 10) / 10;

  // Build contributors list (each household member + "Both of us" if > 0 or users exist)
  const contributors: ContributorStats[] = users.map((u) => {
    const soloCount = userSoloCounts.get(u.id) ?? 0;
    const soloMinutes = userSoloMinutes.get(u.id) ?? 0;
    return {
      key: u.id,
      label: u.displayName,
      color: u.avatarColor,
      isBoth: false,
      soloCount,
      sharedCount: bothCount,
      totalAttributedCount: soloCount + bothCount,
      soloMinutes,
      sharedMinutes: bothMinutes,
      totalAttributedMinutes: soloMinutes + bothMinutes,
      countSharePercent:
        totalCompletions > 0 ? Math.round((soloCount / totalCompletions) * 100) : 0,
      minutesSharePercent:
        totalMinutes > 0 ? Math.round((soloMinutes / totalMinutes) * 100) : 0,
    };
  });

  if (users.length > 0 || bothCount > 0) {
    contributors.push({
      key: "__both__",
      label: "Both of us",
      color: "#0f766e",
      isBoth: true,
      soloCount: bothCount,
      sharedCount: bothCount,
      totalAttributedCount: bothCount,
      soloMinutes: bothMinutes,
      sharedMinutes: bothMinutes,
      totalAttributedMinutes: bothMinutes,
      countSharePercent:
        totalCompletions > 0 ? Math.round((bothCount / totalCompletions) * 100) : 0,
      minutesSharePercent:
        totalMinutes > 0 ? Math.round((bothMinutes / totalMinutes) * 100) : 0,
    });
  }

  if (cleanerCount > 0) {
    contributors.push({
      key: "__cleaner__",
      label: "Cleaner",
      color: "#0284c7",
      isBoth: false,
      soloCount: cleanerCount,
      sharedCount: 0,
      totalAttributedCount: cleanerCount,
      soloMinutes: cleanerMinutes,
      sharedMinutes: 0,
      totalAttributedMinutes: cleanerMinutes,
      countSharePercent:
        totalCompletions > 0 ? Math.round((cleanerCount / totalCompletions) * 100) : 0,
      minutesSharePercent:
        totalMinutes > 0 ? Math.round((cleanerMinutes / totalMinutes) * 100) : 0,
    });
  }

  if (unknownSoloCount > 0) {
    contributors.push({
      key: "__other__",
      label: "Former member",
      color: "#78716c",
      isBoth: false,
      soloCount: unknownSoloCount,
      sharedCount: 0,
      totalAttributedCount: unknownSoloCount,
      soloMinutes: unknownSoloMinutes,
      sharedMinutes: 0,
      totalAttributedMinutes: unknownSoloMinutes,
      countSharePercent:
        totalCompletions > 0 ? Math.round((unknownSoloCount / totalCompletions) * 100) : 0,
      minutesSharePercent:
        totalMinutes > 0 ? Math.round((unknownSoloMinutes / totalMinutes) * 100) : 0,
    });
  }

  const allChoreStats = [...choreAgg.values()];
  const topByCount = [...allChoreStats]
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.totalMinutes - a.totalMinutes ||
        a.choreName.localeCompare(b.choreName),
    )
    .slice(0, 5);

  const topByMinutes = [...allChoreStats]
    .sort(
      (a, b) =>
        b.totalMinutes - a.totalMinutes ||
        b.count - a.count ||
        a.choreName.localeCompare(b.choreName),
    )
    .slice(0, 5);

  const busiestWeekday =
    totalCompletions === 0
      ? null
      : [...weekdays].sort((a, b) => b.count - a.count || b.minutes - a.minutes)[0];

  const totalChores = chores.length;
  let dueCount = 0;
  let neverCompletedCount = 0;
  for (const ch of chores) {
    if (!ch.lastCompletedAt) {
      neverCompletedCount += 1;
    }
    if (isChoreDue(ch, nowMs)) {
      dueCount += 1;
    }
  }
  const upToDateCount = Math.max(0, totalChores - dueCount);
  const upToDatePercent =
    totalChores > 0 ? Math.round((upToDateCount / totalChores) * 100) : 100;

  return {
    totalCompletions,
    totalMinutes,
    activeDays: activeDayKeys.size,
    uniqueChoresCompleted: uniqueChoreIds.size,
    avgPerWeek,
    contributors,
    buckets: buildActivityBuckets(filtered, range, nowMs),
    topByCount,
    topByMinutes,
    weekdays,
    busiestWeekday,
    health: {
      totalChores,
      upToDateCount,
      dueCount,
      neverCompletedCount,
      upToDatePercent,
    },
  };
}
