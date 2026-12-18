import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BrushCleaning,
  CheckCircle2,
  Clock,
  Edit3,
  Link2,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Chore, CompletionAttribution, HouseholdUser } from "../shared/types";
import {
  type ChoreSortField,
  type ChoreStatusFilter,
  evaluateChoreForUser,
  filterAndSortEvaluatedChores,
  formatDueSummary,
  formatDuration,
  formatFrequency,
  getDefaultSortDirection,
  type SortDirection,
} from "../shared/scheduling";

const DURATION_FILTERS: Array<{ label: string; value: number | null }> = [
  { label: "Any Duration", value: null },
  { label: "≤ 10 min", value: 10 },
  { label: "≤ 15 min", value: 15 },
  { label: "≤ 30 min", value: 30 },
  { label: "≤ 45 min", value: 45 },
  { label: "≤ 1 hr", value: 60 },
  { label: "≤ 2 hrs", value: 120 },
];

const SORT_OPTIONS: Array<{
  field: ChoreSortField;
  label: string;
  ascHint: string;
  descHint: string;
}> = [
  {
    field: "priority",
    label: "Priority",
    ascHint: "Least urgent",
    descHint: "Most due",
  },
  {
    field: "name",
    label: "A–Z",
    ascHint: "A–Z",
    descHint: "Z–A",
  },
  {
    field: "duration",
    label: "Duration",
    ascHint: "Shortest",
    descHint: "Longest",
  },
  {
    field: "frequency",
    label: "Frequency",
    ascHint: "Most often",
    descHint: "Least often",
  },
];

interface ChoresListViewProps {
  chores: Chore[];
  users: HouseholdUser[];
  currentUser: HouseholdUser;
  onAddChore: () => void;
  onEditChore: (chore: Chore, focusPairings?: boolean) => void;
  onQuickUnpair: (choreId: string, targetChoreId: string) => Promise<void>;
  onDeleteChore: (chore: Chore) => Promise<void>;
  onCompleteChore: (choreId: string, attributedTo: CompletionAttribution) => Promise<void>;
  onToggleCleaner: (chore: Chore, doneByCleaner: boolean) => Promise<void> | void;
  onCleanerCame: () => void;
}

export function ChoresListView({
  chores,
  users,
  currentUser,
  onAddChore,
  onEditChore,
  onQuickUnpair,
  onDeleteChore,
  onCompleteChore,
  onToggleCleaner,
  onCleanerCame,
}: ChoresListViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ChoreStatusFilter>("all");
  const [maxDuration, setMaxDuration] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<ChoreSortField>("priority");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [completingChoreId, setCompletingChoreId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const choresById = useMemo(() => new Map(chores.map((c) => [c.id, c])), [chores]);

  const evaluatedItems = useMemo(() => {
    const nowMs = Date.now();
    return chores.map((c) => evaluateChoreForUser(c, choresById, currentUser.id, nowMs));
  }, [chores, choresById, currentUser.id]);

  const filteredItems = useMemo(
    () =>
      filterAndSortEvaluatedChores(evaluatedItems, {
        search,
        statusFilter,
        maxDuration,
        sortBy,
        sortDir,
        choresById,
      }),
    [evaluatedItems, search, statusFilter, maxDuration, sortBy, sortDir, choresById],
  );

  function handleSelectSort(field: ChoreSortField) {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(getDefaultSortDirection(field));
    }
  }

  const hasActiveFilters =
    search.trim().length > 0 || statusFilter !== "all" || maxDuration !== null;
  const cleanerCount = useMemo(
    () => chores.filter((c) => c.doneByCleaner).length,
    [chores],
  );

  async function handleComplete(choreId: string, attributedTo: CompletionAttribution) {
    setBusyId(choreId);
    try {
      await onCompleteChore(choreId, attributedTo);
      setCompletingChoreId(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete(chore: Chore) {
    setBusyId(chore.id);
    try {
      await onDeleteChore(chore);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-xs p-4 space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 dark:text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search chores"
              placeholder={`Search ${chores.length} chores by name, notes, time, or frequency...`}
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:bg-white dark:focus:bg-stone-800 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCleanerCame}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-950 dark:border-sky-800 shrink-0 cursor-pointer"
            >
              <BrushCleaning className="w-4 h-4" />
              <span>Cleaner Came</span>
              {cleanerCount > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full text-xs bg-sky-200/70 text-sky-900 dark:bg-sky-900/80 dark:text-sky-200">
                  {cleanerCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={onAddChore}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-xs shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Chore
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: `All (${chores.length})` },
                {
                  id: "due",
                  label: `Due (${evaluatedItems.filter((i) => i.isDue).length})`,
                },
                {
                  id: "upcoming",
                  label: `Upcoming (${evaluatedItems.filter((i) => !i.isDue).length})`,
                },
                {
                  id: "paired",
                  label: `Paired (${chores.filter((c) => c.pairedChoreIds.length > 0).length})`,
                },
                {
                  id: "cleaner",
                  label: `Cleaner (${cleanerCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={maxDuration === null ? "any" : String(maxDuration)}
            onChange={(e) =>
              setMaxDuration(e.target.value === "any" ? null : Number(e.target.value))
            }
            aria-label="Filter by max duration"
            className="px-2.5 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 cursor-pointer"
          >
            {DURATION_FILTERS.map((opt) => (
              <option
                key={opt.label}
                value={opt.value === null ? "any" : String(opt.value)}
              >
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Sort Row */}
        <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 dark:text-stone-400 mr-1">
              <ArrowUpDown className="w-3.5 h-3.5" />
              Sort:
            </span>
            {SORT_OPTIONS.map((opt) => {
              const active = sortBy === opt.field;
              const hint = sortDir === "asc" ? opt.ascHint : opt.descHint;
              const buttonLabel =
                opt.field === "name"
                  ? active
                    ? hint
                    : "A–Z"
                  : active
                    ? `${opt.label} (${hint})`
                    : opt.label;

              return (
                <button
                  key={opt.field}
                  type="button"
                  onClick={() => handleSelectSort(opt.field)}
                  title={
                    active
                      ? `Sorted by ${opt.label} (${hint}) — click to reverse`
                      : `Sort by ${opt.label}`
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    active
                      ? "bg-teal-50 text-teal-900 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800"
                      : "bg-stone-50 text-stone-600 hover:bg-stone-100 border border-stone-200/80 dark:bg-stone-800/70 dark:text-stone-300 dark:hover:bg-stone-800 dark:border-stone-700"
                  }`}
                >
                  <span>{buttonLabel}</span>
                  {active ? (
                    sortDir === "asc" ? (
                      <ArrowUp className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                    ) : (
                      <ArrowDown className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                    )
                  ) : null}
                </button>
              );
            })}
          </div>

          {hasActiveFilters ? (
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              <span>
                Showing {filteredItems.length} of {chores.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setMaxDuration(null);
                }}
                className="font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Chore Rows */}
      {filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
            No chores match your search or filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setMaxDuration(null);
            }}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map(({ chore, isDue }) => {
            const lastByText = !chore.lastCompletedAt
              ? "Never completed"
              : chore.lastCompletedByCleaner
                ? "Last: Cleaner"
                : chore.lastCompletedByBoth
                  ? "Last: Both"
                  : chore.lastCompletedByUserId
                    ? `Last: ${usersById.get(chore.lastCompletedByUserId)?.displayName ?? "Member"}`
                    : "Completed";

            const isPickingCompleter = completingChoreId === chore.id;
            const isConfirmingDelete = confirmDeleteId === chore.id;

            return (
              <div
                key={chore.id}
                className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xs p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                        {chore.name}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          isDue
                            ? "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70"
                            : "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70"
                        }`}
                      >
                        {formatDueSummary(chore)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1 font-medium text-stone-700 dark:text-stone-300">
                        <Clock className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500" />
                        {formatDuration(chore.durationMinutes, chore.isFullDay)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Repeat className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500" />
                        {formatFrequency(chore.frequencyValue, chore.frequencyUnit)}
                      </span>
                      <span>·</span>
                      <span>{lastByText}</span>
                    </div>

                    {chore.description ? (
                      <p className="text-xs text-stone-600 dark:text-stone-400 pt-0.5">
                        {chore.description}
                      </p>
                    ) : null}

                    {/* Cleaner checkbox + Pairing pills */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <label
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border transition cursor-pointer select-none ${
                          chore.doneByCleaner
                            ? "bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800"
                            : "bg-stone-50 text-stone-600 hover:bg-stone-100 border-stone-200 dark:bg-stone-800/60 dark:text-stone-400 dark:hover:bg-stone-800 dark:border-stone-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={chore.doneByCleaner}
                          onChange={(e) => onToggleCleaner(chore, e.target.checked)}
                          className="w-3.5 h-3.5 rounded border-stone-300 dark:border-stone-600 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                        <BrushCleaning className="w-3 h-3 shrink-0" />
                        <span>Cleaner does this</span>
                      </label>

                      {chore.pairedChoreIds.map((pid) => {
                        const pairedChore = choresById.get(pid);
                        if (!pairedChore) return null;
                        return (
                          <span
                            key={pid}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-0.5 rounded-full text-xs bg-teal-50 text-teal-900 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800"
                          >
                            <Link2 className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
                            <span>Paired: {pairedChore.name}</span>
                            <button
                              type="button"
                              onClick={() => onQuickUnpair(chore.id, pid)}
                              title={`Unpair ${pairedChore.name}`}
                              aria-label={`Unpair ${pairedChore.name} from ${chore.name}`}
                              className="p-0.5 rounded-full hover:bg-teal-200/70 dark:hover:bg-teal-800/70 text-teal-800 dark:text-teal-300 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => onEditChore(chore, true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs text-stone-500 dark:text-stone-400 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-stone-100 dark:hover:bg-stone-800 border border-dashed border-stone-300 dark:border-stone-700 cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" />
                        {chore.pairedChoreIds.length > 0 ? "+ Pair another" : "+ Pair chore"}
                      </button>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCompletingChoreId(isPickingCompleter ? null : chore.id)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Check Off
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditChore(chore, false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200 cursor-pointer"
                      aria-label={`Edit ${chore.name}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId(isConfirmingDelete ? null : chore.id)
                      }
                      className="p-1.5 rounded-xl text-stone-400 hover:text-red-700 hover:bg-red-50 dark:text-stone-500 dark:hover:text-red-400 dark:hover:bg-red-950/50 cursor-pointer"
                      aria-label={`Delete ${chore.name}`}
                      title="Delete chore"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Inline Quick Check-Off Drawer */}
                {isPickingCompleter ? (
                  <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-stone-600 dark:text-stone-400">
                      Who completed &ldquo;{chore.name}&rdquo;?
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {users.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          disabled={busyId === chore.id}
                          onClick={() =>
                            handleComplete(chore.id, { mode: "user", userId: u.id })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:hover:bg-stone-200 dark:text-stone-900 cursor-pointer"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: u.avatarColor }}
                          />
                          {u.displayName}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busyId === chore.id}
                        onClick={() => handleComplete(chore.id, { mode: "both" })}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white cursor-pointer"
                      >
                        Both of us
                      </button>
                      <button
                        type="button"
                        disabled={busyId === chore.id}
                        onClick={() => handleComplete(chore.id, { mode: "cleaner" })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white cursor-pointer"
                      >
                        <BrushCleaning className="w-3.5 h-3.5" />
                        Cleaner
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompletingChoreId(null)}
                        className="px-2.5 py-1.5 rounded-xl text-xs text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Inline Delete Confirmation */}
                {isConfirmingDelete ? (
                  <div className="pt-2.5 border-t border-red-100 dark:border-red-900/60 flex flex-wrap items-center justify-between gap-2 bg-red-50/60 dark:bg-red-950/40 -mx-4 -mb-4 px-4 py-3 rounded-b-2xl">
                    <span className="text-xs font-medium text-red-900 dark:text-red-300">
                      Delete &ldquo;{chore.name}&rdquo;? Any pairings and history for this chore
                      will be removed.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === chore.id}
                        onClick={() => handleConfirmDelete(chore)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-700 hover:bg-red-800 text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
