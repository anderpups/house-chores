import { useCallback, useEffect, useState } from "react";
import { BarChart3, CheckCircle2, History, RotateCcw } from "lucide-react";
import type { Chore, CompletionRecord, HouseholdUser } from "../shared/types";
import { formatDuration } from "../shared/scheduling";
import { api } from "../api/client";
import { HistoryStatsView } from "./HistoryStatsView";

type HistorySubView = "chronological" | "stats";

interface HistoryViewProps {
  chores: Chore[];
  users: HouseholdUser[];
  onUndoSuccess: (chores: Chore[], message: string) => void;
}

export function HistoryView({ chores, users, onUndoSuccess }: HistoryViewProps) {
  const [subView, setSubView] = useState<HistorySubView>("chronological");
  const [completions, setCompletions] = useState<CompletionRecord[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async (showSpinner = false) => {
    if (showSpinner) {
      setInitialLoading(true);
    }
    setError(null);
    try {
      const res = await api.getCompletions();
      setCompletions(res.completions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load completion history.");
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory(true);
  }, [loadHistory]);

  // Refresh silently if chores state changes externally (e.g. toast Undo or new chore check-off)
  useEffect(() => {
    if (!initialLoading) {
      void loadHistory(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chores]);

  async function handleUndo(record: CompletionRecord) {
    setUndoingId(record.id);
    setError(null);
    try {
      const res = await api.undoCompletion(record.id);
      onUndoSuccess(res.chores, `Undid completion of "${record.choreName}"`);
      await loadHistory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to undo completion.");
    } finally {
      setUndoingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Sub-view Switcher: Chronological vs Stats */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs p-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setSubView("chronological")}
            className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-semibold transition cursor-pointer ${
              subView === "chronological"
                ? "bg-stone-900 text-white shadow-2xs dark:bg-stone-100 dark:text-stone-900"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-50 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800/60"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Chronological</span>
            {!initialLoading ? (
              <span
                className={`px-1.5 py-0.2 rounded-full text-xs ${
                  subView === "chronological"
                    ? "bg-white/20 text-white dark:bg-stone-900/15 dark:text-stone-900"
                    : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400"
                }`}
              >
                {completions.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setSubView("stats")}
            className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-semibold transition cursor-pointer ${
              subView === "stats"
                ? "bg-stone-900 text-white shadow-2xs dark:bg-stone-100 dark:text-stone-900"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-50 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800/60"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Stats</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {initialLoading ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center text-sm text-stone-500 dark:text-stone-400">
          Loading completion history...
        </div>
      ) : subView === "stats" ? (
        <HistoryStatsView completions={completions} chores={chores} users={users} />
      ) : completions.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 flex items-center justify-center mx-auto">
            <History className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-stone-900 dark:text-stone-100">
            No chores checked off yet
          </h3>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Completed chores will appear here with a one-tap Undo option.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden">
          {completions.map((item) => {
            const who = item.completedByCleaner
              ? "Cleaner"
              : item.completedByBoth
                ? "Both of us"
                : item.completedByUserName ?? "Household member";
            const formattedTime = new Date(item.completedAt).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            });

            return (
              <div
                key={item.id}
                className="p-4 flex items-center justify-between gap-3 hover:bg-stone-50/70 dark:hover:bg-stone-800/50"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-stone-900 dark:text-stone-100 truncate">
                        {item.choreName}
                      </span>
                      {item.choreDurationMinutes > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400">
                          {formatDuration(item.choreDurationMinutes, item.choreIsFullDay)}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      Completed by{" "}
                      <strong className="text-stone-700 dark:text-stone-200">{who}</strong> ·{" "}
                      {formattedTime}
                    </div>
                  </div>
                </div>

                {item.canUndo ? (
                  <button
                    type="button"
                    disabled={undoingId === item.id}
                    onClick={() => handleUndo(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {undoingId === item.id ? "Undoing..." : "Undo"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
