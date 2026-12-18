import { useEffect, useMemo, useRef, useState } from "react";
import { BrushCleaning, Link2, Plus, Search, Trash2, Unlink, X } from "lucide-react";
import type {
  Chore,
  CompletionAttribution,
  FrequencyUnit,
  HouseholdUser,
  LastCompletedOverride,
} from "../shared/types";
import { formatDuration, formatFrequency } from "../shared/scheduling";
import { api } from "../api/client";
import { AttributionSelector } from "./AttributionSelector";

const DURATION_PRESETS = [5, 10, 15, 30, 45, 60, 90, 120];
const FREQUENCY_UNITS: FrequencyUnit[] = ["days", "weeks", "months", "years"];

function toLocalDateInputValue(iso: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function dateInputToIso(dateStr: string): string {
  // Set to noon local time so date doesn't shift across timezones
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

interface ChoreEditorModalProps {
  mode: "create" | "edit";
  chore?: Chore;
  allChores: Chore[];
  users: HouseholdUser[];
  currentUserId: string;
  focusPairings?: boolean;
  onClose: () => void;
  onChoresChanged: (chores: Chore[], message: string) => void;
}

export function ChoreEditorModal({
  mode,
  chore,
  allChores,
  users,
  currentUserId,
  focusPairings = false,
  onClose,
  onChoresChanged,
}: ChoreEditorModalProps) {
  const [name, setName] = useState(chore?.name ?? "");
  const [description, setDescription] = useState(chore?.description ?? "");
  const [isFullDay, setIsFullDay] = useState(chore?.isFullDay ?? false);
  const [durationMinutes, setDurationMinutes] = useState<number>(
    chore ? (chore.isFullDay ? 60 : chore.durationMinutes) : 15,
  );
  const [frequencyValue, setFrequencyValue] = useState<number>(chore?.frequencyValue ?? 2);
  const [frequencyUnit, setFrequencyUnit] = useState<FrequencyUnit>(
    chore?.frequencyUnit ?? "weeks",
  );
  const [doneByCleaner, setDoneByCleaner] = useState<boolean>(chore?.doneByCleaner ?? false);
  const [pairedIds, setPairedIds] = useState<string[]>(chore?.pairedChoreIds ?? []);
  const [pairingSearch, setPairingSearch] = useState("");

  const [historyMode, setHistoryMode] = useState<"keep" | "reset" | "set">("keep");
  const [historyDate, setHistoryDate] = useState<string>(() =>
    toLocalDateInputValue(chore?.lastCompletedAt ?? null),
  );
  const [historyAttribution, setHistoryAttribution] = useState<CompletionAttribution>(() => {
    if (chore?.lastCompletedByCleaner) {
      return { mode: "cleaner" };
    }
    if (chore?.lastCompletedByBoth) {
      return { mode: "both" };
    }
    if (chore?.lastCompletedByUserId) {
      return { mode: "user", userId: chore.lastCompletedByUserId };
    }
    return { mode: "user", userId: currentUserId };
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pairingsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (focusPairings && pairingsSectionRef.current) {
      pairingsSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusPairings]);

  const choresById = useMemo(() => new Map(allChores.map((c) => [c.id, c])), [allChores]);

  const currentlyPairedChores = useMemo(
    () =>
      pairedIds
        .map((id) => choresById.get(id))
        .filter((c): c is Chore => Boolean(c))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [pairedIds, choresById],
  );

  const availableToPair = useMemo(() => {
    const excluded = new Set(pairedIds);
    if (chore) excluded.add(chore.id);
    const q = pairingSearch.trim().toLowerCase();
    return allChores
      .filter((c) => !excluded.has(c.id))
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 12);
  }, [allChores, pairedIds, chore, pairingSearch]);

  function addPairing(id: string) {
    setPairedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function removePairing(id: string) {
    setPairedIds((prev) => prev.filter((item) => item !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const effectiveDuration = isFullDay ? 480 : Math.max(1, Math.round(durationMinutes));

      if (mode === "create") {
        const initialLastCompleted =
          historyMode === "set"
            ? {
                completedAt: dateInputToIso(historyDate),
                attributedTo: historyAttribution,
              }
            : null;

        const res = await api.createChore({
          name: name.trim(),
          description: description.trim(),
          durationMinutes: effectiveDuration,
          isFullDay,
          frequencyValue: Math.max(1, Math.round(frequencyValue)),
          frequencyUnit,
          doneByCleaner,
          pairedChoreIds: pairedIds,
          initialLastCompleted,
        });

        onChoresChanged(res.chores, `Added "${res.chore.name}"`);
        onClose();
        return;
      }

      if (!chore) return;

      let lastCompletedOverride: LastCompletedOverride = { mode: "keep" };
      if (historyMode === "reset") {
        lastCompletedOverride = { mode: "reset" };
      } else if (historyMode === "set") {
        lastCompletedOverride = {
          mode: "set",
          completedAt: dateInputToIso(historyDate),
          attributedTo: historyAttribution,
        };
      }

      const res = await api.updateChore(chore.id, {
        name: name.trim(),
        description: description.trim(),
        durationMinutes: effectiveDuration,
        isFullDay,
        frequencyValue: Math.max(1, Math.round(frequencyValue)),
        frequencyUnit,
        doneByCleaner,
        pairedChoreIds: pairedIds,
        lastCompletedOverride,
      });

      onChoresChanged(res.chores, `Saved changes to "${res.chore.name}"`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save chore.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!chore) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.deleteChore(chore.id);
      onChoresChanged(res.chores, `Deleted "${chore.name}"`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete chore.");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/50 dark:bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="bg-white dark:bg-stone-900 w-full sm:max-w-xl sm:rounded-2xl rounded-t-2xl shadow-2xl border border-stone-200 dark:border-stone-800 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {mode === "create" ? "Add New Chore" : "Edit Chore & Pairings"}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {mode === "create"
                ? "Create a household chore and optionally link match-ups"
                : "Update details, frequency, history, or paired match-up chores"}
            </p>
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

        {/* Scrollable form body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-6 flex-1">
          {error ? (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : null}

          {/* Chore Name & Description */}
          <div className="space-y-4">
            <div>
              <label htmlFor="chore-name" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1">
                Chore Name
              </label>
              <input
                id="chore-name"
                type="text"
                required
                maxLength={140}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Wash Sheets"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="chore-description"
                className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1"
              >
                Description / Checklist <span className="text-stone-400 dark:text-stone-500 font-normal">(optional)</span>
              </label>
              <textarea
                id="chore-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Baseboards, window sills, ceiling fan blades, light fixtures..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Duration */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-stone-800 dark:text-stone-200">Estimated Duration</span>
              <label className="inline-flex items-center gap-2 text-sm text-stone-700 dark:text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFullDay}
                  onChange={(e) => setIsFullDay(e.target.checked)}
                  className="rounded border-stone-300 dark:border-stone-600 text-teal-700 focus:ring-teal-600"
                />
                <span>Full Day project</span>
              </label>
            </div>

            {!isFullDay ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                        durationMinutes === mins
                          ? "bg-teal-700 dark:bg-teal-600 text-white"
                          : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
                      }`}
                    >
                      {formatDuration(mins, false)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    required={!isFullDay}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    aria-label="Duration in minutes"
                    className="w-28 px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
                  />
                  <span className="text-sm text-stone-600 dark:text-stone-400">minutes</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-stone-500 dark:text-stone-400 bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 rounded-xl px-3 py-2">
                Marked as a <strong>Full Day</strong> chore — appears when filtering for &ldquo;Any
                time / Full Day&rdquo;.
              </p>
            )}
          </div>

          {/* Frequency */}
          <div className="space-y-2">
            <label htmlFor="chore-freq-val" className="block text-sm font-medium text-stone-800 dark:text-stone-200">
              Repeat Frequency
            </label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-stone-600 dark:text-stone-400">Every</span>
              <input
                id="chore-freq-val"
                type="number"
                min={1}
                max={365}
                required
                value={frequencyValue}
                onChange={(e) => setFrequencyValue(Number(e.target.value))}
                className="w-24 px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
              />
              <select
                value={frequencyUnit}
                onChange={(e) => setFrequencyUnit(e.target.value as FrequencyUnit)}
                aria-label="Frequency unit"
                className="px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
              >
                {FREQUENCY_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {frequencyValue === 1 ? unit.slice(0, -1) : unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Cleaner Visit Inclusion */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 cursor-pointer">
            <input
              type="checkbox"
              checked={doneByCleaner}
              onChange={(e) => setDoneByCleaner(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-stone-300 dark:border-stone-600 text-sky-600 focus:ring-sky-500 cursor-pointer"
            />
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <BrushCleaning className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Done when cleaner comes</span>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Automatically included whenever you press &ldquo;Cleaner Came&rdquo;.
              </p>
            </div>
          </label>

          {/* Match-Up Pairings Manager */}
          <div
            ref={pairingsSectionRef}
            className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Match-Up Pairings (Due Together)
              </h3>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Paired chores show up as optional add-ons whenever both are due at the same time
              (pairing or unpairing updates both chores automatically).
            </p>

            {/* Currently paired */}
            {currentlyPairedChores.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-stone-500 dark:text-stone-400">Currently paired with:</div>
                <div className="flex flex-col gap-1.5">
                  {currentlyPairedChores.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-teal-200 dark:border-teal-800"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">{p.name}</div>
                        <div className="text-xs text-stone-500 dark:text-stone-400">
                          {formatDuration(p.durationMinutes, p.isFullDay)} ·{" "}
                          {formatFrequency(p.frequencyValue, p.frequencyUnit)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removePairing(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-950 shrink-0 cursor-pointer"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        Unpair
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs text-stone-500 dark:text-stone-400 italic">No paired chores linked yet.</div>
            )}

            {/* Search & add pairing */}
            <div className="space-y-2 pt-1">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 dark:text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pairingSearch}
                  onChange={(e) => setPairingSearch(e.target.value)}
                  placeholder="Search chores to pair with..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
                />
              </div>

              <div className="max-h-40 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900">
                {availableToPair.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-stone-500 dark:text-stone-400">
                    No matching chores found.
                  </div>
                ) : (
                  availableToPair.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-stone-50 dark:hover:bg-stone-800/60"
                    >
                      <div className="min-w-0">
                        <div className="text-sm text-stone-800 dark:text-stone-200 truncate">{candidate.name}</div>
                        <div className="text-xs text-stone-500 dark:text-stone-400">
                          {formatDuration(candidate.durationMinutes, candidate.isFullDay)} ·{" "}
                          {formatFrequency(candidate.frequencyValue, candidate.frequencyUnit)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => addPairing(candidate.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-950 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Pair
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Last Completed Override */}
          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Last Completed Status</h3>
            <div className="flex flex-wrap gap-1.5">
              {mode === "edit" ? (
                <button
                  type="button"
                  onClick={() => setHistoryMode("keep")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                    historyMode === "keep"
                      ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                      : "bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300"
                  }`}
                >
                  Keep current
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setHistoryMode(mode === "create" ? "keep" : "reset")}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                  (mode === "create" && historyMode === "keep") || historyMode === "reset"
                    ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                    : "bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300"
                }`}
              >
                Not completed yet
              </button>
              <button
                type="button"
                onClick={() => setHistoryMode("set")}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                  historyMode === "set"
                    ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                    : "bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300"
                }`}
              >
                Set completion date &amp; person
              </button>
            </div>

            {historyMode === "set" ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                    Date last completed
                  </label>
                  <input
                    type="date"
                    value={historyDate}
                    onChange={(e) => setHistoryDate(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-sm"
                  />
                </div>
                <div>
                  <div className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">Completed by</div>
                  <AttributionSelector
                    users={users}
                    currentUserId={currentUserId}
                    value={historyAttribution}
                    onChange={setHistoryAttribution}
                    compact
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Delete Chore Zone */}
          {mode === "edit" && chore ? (
            <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete this chore
                </button>
              ) : (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 space-y-2.5">
                  <div className="text-sm font-medium text-red-900 dark:text-red-200">
                    Delete &ldquo;{chore.name}&rdquo;?
                  </div>
                  <p className="text-xs text-red-800 dark:text-red-300/90">
                    This permanently removes the chore
                    {chore.pairedChoreIds.length > 0
                      ? `, unlinks ${chore.pairedChoreIds.length} pairing${chore.pairedChoreIds.length === 1 ? "" : "s"},`
                      : ""}{" "}
                    and clears its completion history.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDelete}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-red-700 hover:bg-red-800 text-white cursor-pointer"
                    >
                      Yes, Delete Chore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? "Saving..."
                : mode === "create"
                  ? "Create Chore"
                  : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
