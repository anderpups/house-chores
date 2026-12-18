import { useEffect, useMemo, useState } from "react";
import {
  BrushCleaning,
  CheckCircle2,
  Clock,
  Edit3,
  Link2,
  RefreshCw,
  Repeat,
  Sparkles,
  ThumbsUp,
} from "lucide-react";
import type { Chore, CompletionAttribution, HouseholdUser } from "../shared/types";
import {
  formatDueSummary,
  formatDuration,
  formatFrequency,
  rankChoreSuggestions,
} from "../shared/scheduling";
import { AttributionSelector } from "./AttributionSelector";

const TIME_FILTERS: Array<{ label: string; maxMinutes: number | null }> = [
  { label: "≤ 5m", maxMinutes: 5 },
  { label: "≤ 10m", maxMinutes: 10 },
  { label: "≤ 15m", maxMinutes: 15 },
  { label: "≤ 30m", maxMinutes: 30 },
  { label: "≤ 45m", maxMinutes: 45 },
  { label: "≤ 1h", maxMinutes: 60 },
  { label: "≤ 2h", maxMinutes: 120 },
  { label: "Any / Full Day", maxMinutes: null },
];

interface SuggestViewProps {
  chores: Chore[];
  users: HouseholdUser[];
  currentUser: HouseholdUser;
  onCompleteChores: (
    choreIds: string[],
    attributedTo: CompletionAttribution,
  ) => Promise<void>;
  onEditChore: (chore: Chore, focusPairings?: boolean) => void;
  cleanerChoresCount: number;
  onCleanerCame: () => void;
}

export function SuggestView({
  chores,
  users,
  currentUser,
  onCompleteChores,
  onEditChore,
  cleanerChoresCount,
  onCleanerCame,
}: SuggestViewProps) {
  const [maxMinutes, setMaxMinutes] = useState<number | null>(30);
  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>([]);
  const [attributedTo, setAttributedTo] = useState<CompletionAttribution>({
    mode: "user",
    userId: currentUser.id,
  });
  const [completing, setCompleting] = useState(false);

  // Sync default attribution if logged-in user switches (e.g. local dev switcher)
  useEffect(() => {
    setAttributedTo({ mode: "user", userId: currentUser.id });
  }, [currentUser.id]);

  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const choresById = useMemo(() => new Map(chores.map((c) => [c.id, c])), [chores]);

  const dueCandidates = useMemo(
    () =>
      rankChoreSuggestions(chores, {
        maxDurationMinutes: maxMinutes,
        currentUserId: currentUser.id,
        includeUpcoming: false,
      }),
    [chores, maxMinutes, currentUser.id],
  );

  const upcomingCandidates = useMemo(
    () =>
      rankChoreSuggestions(chores, {
        maxDurationMinutes: maxMinutes,
        currentUserId: currentUser.id,
        includeUpcoming: true,
      }),
    [chores, maxMinutes, currentUser.id],
  );

  const activeList = includeUpcoming && dueCandidates.length === 0 ? upcomingCandidates : dueCandidates;
  const activeSuggestion =
    activeList.length > 0 ? activeList[cursorIndex % activeList.length] : null;

  // Reset selected add-ons when active chore changes
  useEffect(() => {
    setSelectedAddOnIds([]);
  }, [activeSuggestion?.chore.id]);

  function handleSelectFilter(nextMax: number | null) {
    setMaxMinutes(nextMax);
    setCursorIndex(0);
    setIncludeUpcoming(false);
  }

  function toggleAddOn(id: string) {
    setSelectedAddOnIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleCheckOff() {
    if (!activeSuggestion) return;
    setCompleting(true);
    try {
      const validAddOns = selectedAddOnIds.filter((id) =>
        activeSuggestion.duePairedChores.some((p) => p.id === id),
      );
      await onCompleteChores([activeSuggestion.chore.id, ...validAddOns], attributedTo);
      setSelectedAddOnIds([]);
    } finally {
      setCompleting(false);
    }
  }

  const lastCompletedLabel = useMemo(() => {
    if (!activeSuggestion) return null;
    const ch = activeSuggestion.chore;
    if (!ch.lastCompletedAt) {
      return "Never completed yet";
    }
    const dateStr = new Date(ch.lastCompletedAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    if (ch.lastCompletedByCleaner) {
      return `Last done by Cleaner on ${dateStr}`;
    }
    if (ch.lastCompletedByBoth) {
      return `Last done by Both of us on ${dateStr}`;
    }
    const person = ch.lastCompletedByUserId
      ? usersById.get(ch.lastCompletedByUserId)?.displayName ?? "Household member"
      : "Household member";
    return `Last done by ${person} on ${dateStr}`;
  }, [activeSuggestion, usersById]);

  const combinedSelectedMinutes = useMemo(() => {
    if (!activeSuggestion) return 0;
    let total = activeSuggestion.chore.durationMinutes;
    for (const id of selectedAddOnIds) {
      const p = choresById.get(id);
      if (p) total += p.durationMinutes;
    }
    return total;
  }, [activeSuggestion, selectedAddOnIds, choresById]);

  return (
    <div className="space-y-5">
      {/* Mobile Cleaner Came Quick Action */}
      <div className="sm:hidden">
        <button
          type="button"
          onClick={onCleanerCame}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold bg-sky-50 text-sky-900 hover:bg-sky-100 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:hover:bg-sky-950 dark:border-sky-800 shadow-2xs cursor-pointer"
        >
          <BrushCleaning className="w-4 h-4 text-sky-700 dark:text-sky-400" />
          <span>Cleaner Came</span>
          {cleanerChoresCount > 0 ? (
            <span className="px-2 py-0.5 rounded-full text-xs bg-sky-200/70 text-sky-900 dark:bg-sky-900/80 dark:text-sky-200">
              {cleanerChoresCount} {cleanerChoresCount === 1 ? "chore" : "chores"}
            </span>
          ) : null}
        </button>
      </div>

      {/* Duration Filter Card */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              How much time do you have?
            </span>
          </div>
          <span className="text-xs text-stone-500 dark:text-stone-400">
            {dueCandidates.length} due {dueCandidates.length === 1 ? "chore" : "chores"} matching
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TIME_FILTERS.map((opt) => {
            const active = maxMinutes === opt.maxMinutes;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => handleSelectFilter(opt.maxMinutes)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? "bg-teal-700 dark:bg-teal-600 text-white shadow-xs"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Suggestion Hero Card OR Caught Up State */}
      {activeSuggestion ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-7 space-y-5">
            {/* Top metadata & Edit button */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800">
                  <Sparkles className="w-3.5 h-3.5" />
                  {activeSuggestion.isDue ? "Suggested Next" : "Get Ahead · Upcoming"}
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-stone-100 text-stone-800 dark:bg-stone-800 dark:text-stone-200">
                  <Clock className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
                  {formatDuration(
                    activeSuggestion.chore.durationMinutes,
                    activeSuggestion.chore.isFullDay,
                  )}
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-stone-100 text-stone-800 dark:bg-stone-800 dark:text-stone-200">
                  <Repeat className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
                  {formatFrequency(
                    activeSuggestion.chore.frequencyValue,
                    activeSuggestion.chore.frequencyUnit,
                  )}
                </span>

                {activeSuggestion.chore.doneByCleaner ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-sky-50 text-sky-800 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800">
                    <BrushCleaning className="w-3.5 h-3.5" />
                    Cleaner chore
                  </span>
                ) : null}

                {activeSuggestion.partnerDidLast ? (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70">
                    Your turn!
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => onEditChore(activeSuggestion.chore, false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 dark:text-stone-300 dark:hover:text-stone-100 dark:bg-stone-800 dark:hover:bg-stone-700 shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit / Pair
              </button>
            </div>

            {/* Chore Title & Status */}
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                {activeSuggestion.chore.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-600 dark:text-stone-400">
                <span
                  className={
                    activeSuggestion.isDue && !activeSuggestion.neverCompleted
                      ? "font-medium text-amber-700 dark:text-amber-400"
                      : ""
                  }
                >
                  {formatDueSummary(activeSuggestion.chore)}
                </span>
                <span>·</span>
                <span>{lastCompletedLabel}</span>
              </div>
            </div>

            {/* Description / Checklist */}
            {activeSuggestion.chore.description ? (
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                <div className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1">
                  Includes
                </div>
                {activeSuggestion.chore.description}
              </div>
            ) : null}

            {/* Due Match-Up Pairings Add-Ons */}
            {activeSuggestion.duePairedChores.length > 0 ? (
              <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-amber-800 dark:text-amber-400" />
                    <span className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                      Match-Up Also Due!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditChore(activeSuggestion.chore, true)}
                    className="text-xs font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    Manage pairings
                  </button>
                </div>

                <p className="text-xs text-amber-900/80 dark:text-amber-300/80">
                  These paired chores are also due right now. Check any you want to knock out
                  together:
                </p>

                <div className="space-y-2">
                  {activeSuggestion.duePairedChores.map((paired) => {
                    const checked = selectedAddOnIds.includes(paired.id);
                    return (
                      <label
                        key={paired.id}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition cursor-pointer ${
                          checked
                            ? "bg-white dark:bg-stone-900 border-teal-500 ring-1 ring-teal-500"
                            : "bg-white/80 dark:bg-stone-900/70 border-amber-200 dark:border-amber-800/50 hover:bg-white dark:hover:bg-stone-900"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAddOn(paired.id)}
                            className="w-4 h-4 rounded border-stone-300 dark:border-stone-600 text-teal-700 focus:ring-teal-600"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                              + {paired.name}
                            </div>
                            <div className="text-xs text-stone-500 dark:text-stone-400">
                              {formatFrequency(paired.frequencyValue, paired.frequencyUnit)} ·{" "}
                              {formatDueSummary(paired)}
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 shrink-0">
                          +{formatDuration(paired.durationMinutes, paired.isFullDay)}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {selectedAddOnIds.length > 0 ? (
                  <div className="text-xs font-medium text-teal-900 dark:text-teal-300 pt-0.5">
                    Combined estimated time:{" "}
                    <strong>
                      {formatDuration(
                        combinedSelectedMinutes,
                        activeSuggestion.chore.isFullDay,
                      )}
                    </strong>
                  </div>
                ) : null}
              </div>
            ) : activeSuggestion.chore.pairedChoreIds.length > 0 ? (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400">
                <div className="flex items-center gap-2 min-w-0">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 shrink-0" />
                  <span className="truncate">
                    Paired with{" "}
                    {activeSuggestion.chore.pairedChoreIds
                      .map((id) => choresById.get(id)?.name)
                      .filter(Boolean)
                      .join(", ")}{" "}
                    (not due yet)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditChore(activeSuggestion.chore, true)}
                  className="text-teal-700 dark:text-teal-400 font-medium hover:underline shrink-0 cursor-pointer"
                >
                  Edit pairings
                </button>
              </div>
            ) : null}

            {/* Completed By Attribution */}
            <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-2">
              <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
                Mark completed by:
              </div>
              <AttributionSelector
                users={users}
                currentUserId={currentUser.id}
                value={attributedTo}
                onChange={setAttributedTo}
              />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                disabled={completing}
                onClick={handleCheckOff}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-base font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5" />
                {completing
                  ? "Checking off..."
                  : selectedAddOnIds.length > 0
                    ? `Check Off (${1 + selectedAddOnIds.length} Chores)`
                    : "Check Off Chore"}
              </button>

              {activeList.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setCursorIndex((prev) => (prev + 1) % activeList.length)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl text-sm font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200 transition cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Suggest Another ({(cursorIndex % activeList.length) + 1}/{activeList.length})
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
            <ThumbsUp className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">
              All caught up for this time window!
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 max-w-md mx-auto">
              There are no overdue chores matching{" "}
              {maxMinutes === null ? "any duration" : `up to ${maxMinutes} minutes`} right now.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {upcomingCandidates.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setIncludeUpcoming(true);
                  setCursorIndex(0);
                }}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white cursor-pointer"
              >
                Get Ahead ({upcomingCandidates.length} upcoming)
              </button>
            ) : null}
            {maxMinutes !== null ? (
              <button
                type="button"
                onClick={() => handleSelectFilter(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium bg-stone-100 hover:bg-stone-200 text-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200 cursor-pointer"
              >
                Show All Time Budgets
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
