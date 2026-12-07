import { useState } from "react";
import { X, Users, Check } from "lucide-react";
import type { HouseholdUser } from "../shared/types";
import { api } from "../api/client";

const COLOR_OPTIONS = ["#0f766e", "#c2410c", "#2563eb", "#7c3aed", "#be185d", "#4d7c0f"];

interface HouseholdModalProps {
  currentUser: HouseholdUser;
  users: HouseholdUser[];
  isFirstLoginPrompt?: boolean;
  onClose: () => void;
  onUsersUpdated: (users: HouseholdUser[]) => void;
}

export function HouseholdModal({
  currentUser,
  users,
  isFirstLoginPrompt = false,
  onClose,
  onUsersUpdated,
}: HouseholdModalProps) {
  const [edits, setEdits] = useState<Record<string, { displayName: string; avatarColor: string }>>(
    () =>
      Object.fromEntries(
        users.map((u) => [u.id, { displayName: u.displayName, avatarColor: u.avatarColor }]),
      ),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      let latestUsers = users;
      for (const user of users) {
        const draft = edits[user.id];
        if (!draft) continue;
        if (
          draft.displayName.trim() !== user.displayName ||
          draft.avatarColor !== user.avatarColor ||
          !user.nameConfirmed
        ) {
          const res = await api.updateUser(user.id, {
            displayName: draft.displayName.trim(),
            avatarColor: draft.avatarColor,
          });
          latestUsers = res.users;
        }
      }

      onUsersUpdated(latestUsers);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save household names.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/50 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl border border-stone-200 dark:border-stone-800 max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-stone-900 dark:text-stone-100">
                {isFirstLoginPrompt ? "Welcome Home!" : "Household Members"}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Set display names used when tracking chores
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:text-stone-200 dark:hover:bg-stone-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          {error ? (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          ) : null}

          <div className="space-y-4">
            {users.map((u, idx) => {
              const draft = edits[u.id] ?? {
                displayName: u.displayName,
                avatarColor: u.avatarColor,
              };
              const isSelectedOnDevice = u.id === currentUser.id;

              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                    <span className="font-medium text-stone-700 dark:text-stone-200">
                      Household Member {idx + 1}
                    </span>
                    {isSelectedOnDevice ? (
                      <span className="text-teal-700 dark:text-teal-400 font-medium">
                        Active on this device
                      </span>
                    ) : null}
                  </div>

                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={draft.displayName}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [u.id]: { ...draft, displayName: e.target.value },
                      }))
                    }
                    placeholder="Display name (e.g. Alex)"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
                  />

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-500 dark:text-stone-400 mr-1">
                      Badge color:
                    </span>
                    {COLOR_OPTIONS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          setEdits((prev) => ({
                            ...prev,
                            [u.id]: { ...draft, avatarColor: color },
                          }))
                        }
                        className="w-6 h-6 rounded-full flex items-center justify-center transition transform hover:scale-110 cursor-pointer"
                        style={{ backgroundColor: color }}
                        aria-label={`Select color ${color}`}
                      >
                        {draft.avatarColor === color ? (
                          <Check className="w-3.5 h-3.5 text-white" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Names"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
