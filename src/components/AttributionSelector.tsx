import { BrushCleaning } from "lucide-react";
import type { CompletionAttribution, HouseholdUser } from "../shared/types";

interface AttributionSelectorProps {
  users: HouseholdUser[];
  currentUserId: string;
  value: CompletionAttribution;
  onChange: (next: CompletionAttribution) => void;
  compact?: boolean;
}

export function AttributionSelector({
  users,
  currentUserId,
  value,
  onChange,
  compact = false,
}: AttributionSelectorProps) {
  // Put current user first, then partner
  const orderedUsers = [...users].sort((a, b) => {
    if (a.id === currentUserId) return -1;
    if (b.id === currentUserId) return 1;
    return 0;
  });

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {orderedUsers.map((user) => {
        const selected = value.mode === "user" && value.userId === user.id;
        return (
          <button
            key={user.id}
            type="button"
            onClick={() => onChange({ mode: "user", userId: user.id })}
            className={`inline-flex items-center gap-1.5 rounded-xl font-medium transition cursor-pointer ${
              compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm"
            } ${
              selected
                ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-xs"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: user.avatarColor }}
            />
            <span>
              {user.displayName}
              {user.id === currentUserId ? " (You)" : ""}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => onChange({ mode: "both" })}
        className={`inline-flex items-center gap-1.5 rounded-xl font-medium transition cursor-pointer ${
          compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm"
        } ${
          value.mode === "both"
            ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-xs"
            : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
        }`}
      >
        <span>Both of us</span>
      </button>

      <button
        type="button"
        onClick={() => onChange({ mode: "cleaner" })}
        className={`inline-flex items-center gap-1.5 rounded-xl font-medium transition cursor-pointer ${
          compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm"
        } ${
          value.mode === "cleaner"
            ? "bg-sky-700 text-white dark:bg-sky-600 dark:text-white shadow-xs"
            : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
        }`}
      >
        <BrushCleaning className="w-3.5 h-3.5 shrink-0" />
        <span>Cleaner</span>
      </button>
    </div>
  );
}
