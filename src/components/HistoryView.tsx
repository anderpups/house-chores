import { useEffect, useState } from "react";
import { CheckCircle2, History, RotateCcw } from "lucide-react";
import type { Chore, CompletionRecord } from "../shared/types";
import { api } from "../api/client";

interface HistoryViewProps {
  onUndoSuccess: (chores: Chore[], message: string) => void;
}

export function HistoryView({ onUndoSuccess }: HistoryViewProps) {
  const [completions, setCompletions] = useState<CompletionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadHistory() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCompletions();
      setCompletions(res.completions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load completion history.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  async function handleUndo(record: CompletionRecord) {
    setUndoingId(record.id);
    setError(null);
    try {
      const res = await api.undoCompletion(record.id);
      onUndoSuccess(res.chores, `Undid completion of "${record.choreName}"`);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to undo completion.");
    } finally {
      setUndoingId(null);
    }
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center text-sm text-stone-500 dark:text-stone-400">
        Loading completion history...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {completions.length === 0 ? (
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
            const who = item.completedByBoth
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
                    <div className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      {item.choreName}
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
