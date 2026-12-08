import { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import type { Chore, CompletionRecord, HouseholdUser } from "../shared/types";
import {
  computeChoreStats,
  formatTotalMinutes,
  type StatsRange,
} from "../shared/stats";

const RANGE_OPTIONS: Array<{ id: StatsRange; label: string }> = [
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "90d", label: "90 Days" },
  { id: "year", label: "This Year" },
  { id: "all", label: "All Time" },
];

type BreakdownMetric = "count" | "minutes";

interface HistoryStatsViewProps {
  completions: CompletionRecord[];
  chores: Chore[];
  users: HouseholdUser[];
}

export function HistoryStatsView({
  completions,
  chores,
  users,
}: HistoryStatsViewProps) {
  const [range, setRange] = useState<StatsRange>("all");
  const [metric, setMetric] = useState<BreakdownMetric>("count");
  const [topMode, setTopMode] = useState<BreakdownMetric>("count");

  const stats = useMemo(
    () => computeChoreStats(completions, chores, users, range),
    [completions, chores, users, range],
  );

  const maxBucketValue = useMemo(() => {
    let max = 0;
    for (const b of stats.buckets) {
      const val = metric === "count" ? b.count : b.minutes;
      if (val > max) max = val;
    }
    return max;
  }, [stats.buckets, metric]);

  const maxWeekdayValue = useMemo(() => {
    let max = 0;
    for (const d of stats.weekdays) {
      const val = metric === "count" ? d.count : d.minutes;
      if (val > max) max = val;
    }
    return max;
  }, [stats.weekdays, metric]);

  const topChoresList = topMode === "count" ? stats.topByCount : stats.topByMinutes;
  const maxTopChoreValue =
    topChoresList.length > 0
      ? topMode === "count"
        ? topChoresList[0].count
        : topChoresList[0].totalMinutes
      : 0;

  return (
    <div className="space-y-4">
      {/* Time Range & Metric Controls */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-teal-700 dark:bg-teal-600 text-white shadow-2xs"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center bg-stone-100 dark:bg-stone-800 p-0.5 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setMetric("count")}
            className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
              metric === "count"
                ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
            }`}
          >
            By Chores
          </button>
          <button
            type="button"
            onClick={() => setMetric("minutes")}
            className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
              metric === "minutes"
                ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
            }`}
          >
            By Time
          </button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Completed
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {stats.totalCompletions}
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {stats.avgPerWeek}/wk · {stats.uniqueChoresCompleted} distinct
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
            <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Time Invested
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {formatTotalMinutes(stats.totalMinutes)}
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {stats.totalCompletions > 0
              ? `Avg ${formatTotalMinutes(Math.round(stats.totalMinutes / stats.totalCompletions))}/chore`
              : "Estimated duration"}
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
            <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Active Days
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {stats.activeDays}
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {stats.busiestWeekday
              ? `Top day: ${stats.busiestWeekday.shortLabel}`
              : "No active days yet"}
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            On Track Now
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {stats.health.upToDatePercent}%
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {stats.health.upToDateCount}/{stats.health.totalChores} up to date ·{" "}
            {stats.health.dueCount} due
          </div>
        </div>
      </div>

      {stats.totalCompletions === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 flex items-center justify-center mx-auto">
            <BarChart3 className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-stone-900 dark:text-stone-100">
            No completions in this time window
          </h3>
          <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            {completions.length > 0
              ? "Try switching to a wider date range above to view your household trends."
              : "Check off chores from Suggest or All Chores to start building household stats."}
          </p>
        </div>
      ) : (
        <>
          {/* Household Breakdown */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Household Breakdown
                </h3>
              </div>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                {metric === "count"
                  ? `${stats.totalCompletions} total completions`
                  : `${formatTotalMinutes(stats.totalMinutes)} total`}
              </span>
            </div>

            {/* Stacked Share Bar */}
            <div className="h-3 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden flex">
              {stats.contributors.map((c) => {
                const rawTotal =
                  metric === "count" ? stats.totalCompletions : stats.totalMinutes;
                const val = metric === "count" ? c.soloCount : c.soloMinutes;
                if (rawTotal <= 0 || val <= 0) return null;
                const widthPct = (val / rawTotal) * 100;
                return (
                  <div
                    key={c.key}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: c.color,
                    }}
                    title={`${c.label}: ${
                      metric === "count"
                        ? `${c.soloCount} chores`
                        : formatTotalMinutes(c.soloMinutes)
                    }`}
                    className="h-full transition-all first:rounded-l-full last:rounded-r-full"
                  />
                );
              })}
            </div>

            <div className="space-y-3">
              {stats.contributors.map((c) => {
                const pct =
                  metric === "count" ? c.countSharePercent : c.minutesSharePercent;
                const primaryValue =
                  metric === "count"
                    ? `${c.soloCount} ${c.soloCount === 1 ? "chore" : "chores"}`
                    : formatTotalMinutes(c.soloMinutes);
                const secondaryValue =
                  metric === "count"
                    ? formatTotalMinutes(c.soloMinutes)
                    : `${c.soloCount} ${c.soloCount === 1 ? "chore" : "chores"}`;

                return (
                  <div key={c.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="font-medium text-stone-900 dark:text-stone-100 truncate">
                          {c.label}
                        </span>
                        {!c.isBoth && c.sharedCount > 0 ? (
                          <span className="text-xs text-stone-400 dark:text-stone-500 truncate hidden sm:inline">
                            (+{c.sharedCount} together)
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <span className="text-stone-500 dark:text-stone-400">
                          {secondaryValue}
                        </span>
                        <span className="font-semibold text-stone-900 dark:text-stone-100">
                          {primaryValue} ({pct}%)
                        </span>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(pct, c.soloCount > 0 ? 3 : 0)}%`,
                          backgroundColor: c.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Activity Over Time Chart */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Activity Over Time
                </h3>
              </div>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                {metric === "count" ? "Chores completed" : "Time invested"}
              </span>
            </div>

            <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-5">
              {stats.buckets.map((bucket, idx) => {
                const value = metric === "count" ? bucket.count : bucket.minutes;
                const heightPct =
                  maxBucketValue > 0 ? Math.round((value / maxBucketValue) * 100) : 0;
                const showLabel =
                  stats.buckets.length <= 8 ||
                  idx % 2 === 0 ||
                  idx === stats.buckets.length - 1;

                return (
                  <div
                    key={`${bucket.startMs}-${idx}`}
                    className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1.5"
                    title={`${bucket.sublabel ? `${bucket.label} (${bucket.sublabel})` : bucket.label}: ${bucket.count} chores · ${formatTotalMinutes(bucket.minutes)}`}
                  >
                    <div className="text-[10px] font-medium text-stone-500 dark:text-stone-400 h-3.5 leading-none">
                      {value > 0
                        ? metric === "count"
                          ? bucket.count
                          : formatTotalMinutes(bucket.minutes)
                        : ""}
                    </div>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg transition-all ${
                          value > 0
                            ? "bg-teal-600 dark:bg-teal-500 hover:bg-teal-700 dark:hover:bg-teal-400"
                            : "bg-stone-100 dark:bg-stone-800"
                        }`}
                        style={{
                          height: value > 0 ? `${Math.max(heightPct, 10)}%` : "4px",
                        }}
                      />
                    </div>
                    <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate w-full text-center h-3.5 leading-none">
                      {showLabel ? bucket.label : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom 2-column grid: Top Chores & Day-of-Week Rhythm */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Top Chores */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Top Chores
                  </h3>
                </div>

                <div className="inline-flex items-center bg-stone-100 dark:bg-stone-800 p-0.5 rounded-lg text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTopMode("count")}
                    className={`px-2 py-0.5 rounded-md font-medium transition cursor-pointer ${
                      topMode === "count"
                        ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                        : "text-stone-500 dark:text-stone-400"
                    }`}
                  >
                    Most Done
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopMode("minutes")}
                    className={`px-2 py-0.5 rounded-md font-medium transition cursor-pointer ${
                      topMode === "minutes"
                        ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                        : "text-stone-500 dark:text-stone-400"
                    }`}
                  >
                    Most Time
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {topChoresList.map((item, idx) => {
                  const val = topMode === "count" ? item.count : item.totalMinutes;
                  const pct =
                    maxTopChoreValue > 0
                      ? Math.round((val / maxTopChoreValue) * 100)
                      : 0;
                  return (
                    <div key={item.choreId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-semibold inline-flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-medium text-stone-900 dark:text-stone-100 truncate">
                            {item.choreName}
                          </span>
                        </div>
                        <span className="text-stone-600 dark:text-stone-300 font-medium shrink-0">
                          {item.count}× · {formatTotalMinutes(item.totalMinutes)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-teal-600/80 dark:bg-teal-500/80"
                          style={{ width: `${Math.max(pct, 6)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Day-of-Week Rhythm */}
            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Day of Week Rhythm
                  </h3>
                </div>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {stats.busiestWeekday
                    ? `Peak: ${stats.busiestWeekday.shortLabel}`
                    : ""}
                </span>
              </div>

              <div className="space-y-2.5">
                {stats.weekdays.map((day) => {
                  const val = metric === "count" ? day.count : day.minutes;
                  const pct =
                    maxWeekdayValue > 0 ? Math.round((val / maxWeekdayValue) * 100) : 0;
                  return (
                    <div
                      key={day.shortLabel}
                      className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-2.5 text-xs"
                    >
                      <span className="font-medium text-stone-600 dark:text-stone-300">
                        {day.shortLabel}
                      </span>
                      <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all"
                          style={{ width: val > 0 ? `${Math.max(pct, 6)}%` : "0%" }}
                        />
                      </div>
                      <span className="text-stone-600 dark:text-stone-400 tabular-nums text-right min-w-[4.5rem]">
                        {day.count > 0
                          ? `${day.count} · ${formatTotalMinutes(day.minutes)}`
                          : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
