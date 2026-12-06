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

  const [partnerEmail, setPartnerEmail] = useState("");
  const [partnerName, setPartnerName] = useState("");
  const [partnerColor, setPartnerColor] = useState("#c2410c");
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

      if (users.length < 2 && partnerEmail.trim() && partnerName.trim()) {
        const res = await api.addPartner({
          email: partnerEmail.trim(),
          displayName: partnerName.trim(),
          avatarColor: partnerColor,
        });
        latestUsers = res.users;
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
    <div className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-stone-200 max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 text-teal-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-stone-900">
                {isFirstLoginPrompt ? "Welcome Home!" : "Household Members"}
              </h2>
              <p className="text-xs text-stone-500">
                Set display names used when tracking chores
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          {error ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <div className="space-y-4">
            {users.map((u, idx) => {
              const draft = edits[u.id] ?? {
                displayName: u.displayName,
                avatarColor: u.avatarColor,
              };
              const isMe = u.id === currentUser.id;

              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span className="font-medium text-stone-700">
                      {isMe ? "You (Signed in)" : `Household Member ${idx + 1}`}
                    </span>
                    <span className="truncate max-w-[200px]">{u.email}</span>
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
                    className="w-full px-3 py-2 rounded-lg bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-500 mr-1">Badge color:</span>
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

            {users.length < 2 ? (
              <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2.5">
                <div className="text-xs font-medium text-amber-900">
                  Pre-add 2nd Household Member (Optional)
                </div>
                <p className="text-xs text-amber-800/80">
                  Add your partner&apos;s Cloudflare Access email now so you can assign chores to
                  them before their first login.
                </p>
                <input
                  type="text"
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="Partner's display name"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <input
                  type="email"
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  placeholder="partner@example.com"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-stone-500 mr-1">Badge color:</span>
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setPartnerColor(color)}
                      className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
                      style={{ backgroundColor: color }}
                    >
                      {partnerColor === color ? (
                        <Check className="w-3.5 h-3.5 text-white" />
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Names"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
