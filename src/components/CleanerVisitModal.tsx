import { useMemo, useState } from "react";
import { BrushCleaning, CalendarDays, CheckCircle2, X } from "lucide-react";
import type { Chore } from "../shared/types";
import { formatDueSummary, formatDuration } from "../shared/scheduling";

function getTodayLocalDateValue(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function dateInputToIso(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

interface CleanerVisitModalProps {
  cleanerChores: Chore[];
  onClose: () => void;
  onGoToAllChores: () => void;
  onConfirmVisit: (choreIds: string[], completedAt?: string) => Promise<void>;
}

export function CleanerVisitModal({
  cleanerChores,
  onClose,
  onGoToAllChores,
  onConfirmVisit,
}: CleanerVisitModalProps) {
  const sortedChores = useMemo(
    () => [...cleanerChores].sort((a, b) => a.name.localeCompare(b.name)),
    [cleanerChores],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    sortedChores.map((c) => c.id),
  );
  const [dateMode, setDateMode] = useState<"today" | "custom">("today");
  const [visitDate, setVisitDate] = useState<string>(() => getTodayLocalDateValue());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allSelected = sortedChores.length > 0 && selectedIds.length === sortedChores.length;

  function toggleChore(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleToggleAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(sortedChores.map((c) => c.id));
    }
  }

  async function handleConfirm() {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const completedAt = dateMode === "custom" ? dateInputToIso(visitDate) : undefined;
      await onConfirmVisit(selectedIds, completedAt);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log cleaner visit.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/50 dark:bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="bg-white dark:bg-stone-900 w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl shadow-2xl border border-stone-200 dark:border-stone-800 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400">
              <BrushCleaning className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                Cleaner Came!
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {sortedChores.length > 0
                  ? "Mark all cleaner chores as done at once"
                  : "Set up which chores your cleaner handles"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:text-stone-200 dark:hover:bg-stone-800 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {sortedChores.length === 0 ? (
          <div className="p-5 space-y-5">
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 space-y-2 text-sm text-stone-600 dark:text-stone-300">
              <p className="font-medium text-stone-900 dark:text-stone-100">
                No chores are checked for the cleaner yet.
              </p>
              <p className="text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                Check the <strong>&ldquo;Cleaner does this&rdquo;</strong> box on any chores your
                cleaner handles in <strong>All Chores</strong> (or when editing a chore). Then
                press <strong>Cleaner Came</strong> anytime they visit to mark them all done in one
                tap.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onGoToAllChores}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white shadow-xs cursor-pointer"
              >
                Choose Chores in All Chores
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {error ? (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            ) : null}

            {/* Visit Date Toggle */}
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-stone-300">
                  <CalendarDays className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  When did the cleaner come?
                </span>
                <div className="inline-flex items-center bg-stone-200/70 dark:bg-stone-800 p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setDateMode("today")}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      dateMode === "today"
                        ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                        : "text-stone-600 dark:text-stone-400"
                    }`}
                  >
                    Today (Now)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateMode("custom")}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      dateMode === "custom"
                        ? "bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xs"
                        : "text-stone-600 dark:text-stone-400"
                    }`}
                  >
                    Earlier date
                  </button>
                </div>
              </div>

              {dateMode === "custom" ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    type="date"
                    value={visitDate}
                    max={getTodayLocalDateValue()}
                    onChange={(e) => setVisitDate(e.target.value)}
                    aria-label="Cleaner visit date"
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-sm"
                  />
                </div>
              ) : null}
            </div>

            {/* Chore Checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-stone-600 dark:text-stone-400">
                  {selectedIds.length} of {sortedChores.length}{" "}
                  {sortedChores.length === 1 ? "chore" : "chores"} selected
                </span>
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {allSelected ? "Deselect all" : "Select all"}
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900">
                {sortedChores.map((chore) => {
                  const checked = selectedIds.includes(chore.id);
                  return (
                    <label
                      key={chore.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-stone-50 dark:hover:bg-stone-800/60 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChore(chore.id)}
                          className="w-4 h-4 rounded border-stone-300 dark:border-stone-600 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                            {chore.name}
                          </div>
                          <div className="text-xs text-stone-500 dark:text-stone-400">
                            {formatDueSummary(chore)}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-stone-500 dark:text-stone-400 shrink-0">
                        {formatDuration(chore.durationMinutes, chore.isFullDay)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || selectedIds.length === 0}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting
                  ? "Marking done..."
                  : `Mark ${selectedIds.length} ${selectedIds.length === 1 ? "Chore" : "Chores"} as Done`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
