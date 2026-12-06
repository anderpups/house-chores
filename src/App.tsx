import { useCallback, useEffect, useState } from "react";
import {
  History,
  Home,
  ListChecks,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  BootstrapResponse,
  Chore,
  CompletionAttribution,
  HouseholdUser,
} from "./shared/types";
import { api, ApiError, setStoredDevEmail } from "./api/client";
import { AccessSetupScreen } from "./components/AccessSetupScreen";
import { HouseholdModal } from "./components/HouseholdModal";
import { SuggestView } from "./components/SuggestView";
import { ChoresListView } from "./components/ChoresListView";
import { ChoreEditorModal } from "./components/ChoreEditorModal";
import { HistoryView } from "./components/HistoryView";

type ActiveTab = "suggest" | "chores" | "history";

interface ToastState {
  message: string;
  undoCompletionIds?: string[];
}

export default function App() {
  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<{ code?: string; message: string } | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("suggest");
  const [showHouseholdModal, setShowHouseholdModal] = useState(false);
  const [isFirstLoginPrompt, setIsFirstLoginPrompt] = useState(false);

  const [editorState, setEditorState] = useState<{
    mode: "create" | "edit";
    chore?: Chore;
    focusPairings?: boolean;
  } | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((next: ToastState) => {
    setToast(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    try {
      const res = await api.getBootstrap();
      setData(res);
      if (!res.currentUser.nameConfirmed && !res.devMode) {
        setIsFirstLoginPrompt(true);
        setShowHouseholdModal(true);
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 503)) {
        setAccessError({ code: err.code, message: err.message });
      } else {
        setAccessError({
          message: err instanceof Error ? err.message : "Failed to load application data.",
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  async function handleSwitchDevUser(user: HouseholdUser) {
    setStoredDevEmail(user.email);
    await loadBootstrap();
  }

  async function handleCompleteChores(
    choreIds: string[],
    attributedTo: CompletionAttribution,
  ) {
    if (!data) return;
    const res = await api.completeChores({ choreIds, attributedTo });
    setData((prev) => (prev ? { ...prev, chores: res.chores } : prev));

    const names = choreIds
      .map((id) => data.chores.find((c) => c.id === id)?.name)
      .filter(Boolean);
    const label =
      names.length === 1 ? `Completed "${names[0]}"` : `Completed ${names.length} chores`;

    showToast({ message: label, undoCompletionIds: res.completionIds });
  }

  async function handleQuickUndoToast() {
    if (!toast?.undoCompletionIds?.length) return;
    const ids = [...toast.undoCompletionIds].reverse();
    setToast(null);
    let latestChores: Chore[] | null = null;
    for (const id of ids) {
      const res = await api.undoCompletion(id);
      latestChores = res.chores;
    }
    if (latestChores) {
      setData((prev) => (prev ? { ...prev, chores: latestChores } : prev));
      showToast({ message: "Completion undone" });
    }
  }

  async function handleQuickUnpair(choreId: string, targetChoreId: string) {
    const res = await api.quickUnpairChore(choreId, targetChoreId);
    setData((prev) => (prev ? { ...prev, chores: res.chores } : prev));
    showToast({ message: "Unpaired chores" });
  }

  async function handleDeleteChore(chore: Chore) {
    const res = await api.deleteChore(chore.id);
    setData((prev) => (prev ? { ...prev, chores: res.chores } : prev));
    showToast({ message: `Deleted "${chore.name}"` });
  }

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
        <div className="text-sm font-medium text-stone-500">Loading household chores...</div>
      </div>
    );
  }

  if (accessError || !data) {
    return (
      <AccessSetupScreen
        errorCode={accessError?.code}
        errorMessage={accessError?.message ?? "Unable to connect"}
        onRetry={loadBootstrap}
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      {/* Local Dev Mode User Switcher Banner */}
      {data.devMode ? (
        <div className="bg-stone-900 text-stone-200 text-xs px-4 py-2">
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="text-stone-400">
              Local Dev Mode — simulate signed-in Cloudflare Access user:
            </span>
            <div className="flex items-center gap-1.5">
              {data.users.map((u) => {
                const active = u.id === data.currentUser.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSwitchDevUser(u)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                      active
                        ? "bg-teal-600 text-white"
                        : "bg-stone-800 text-stone-300 hover:bg-stone-700"
                    }`}
                  >
                    {u.displayName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Top Header */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-2xs">
              <Home className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-stone-900 leading-tight">House Chores</h1>
              <p className="text-xs text-stone-500">
                Signed in as <strong className="text-stone-700">{data.currentUser.displayName}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditorState({ mode: "create" })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">New Chore</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsFirstLoginPrompt(false);
                setShowHouseholdModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">Users</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-3xl mx-auto px-4 pb-2.5">
          <nav className="grid grid-cols-3 gap-1.5 bg-stone-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("suggest")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeTab === "suggest"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Sparkles className="w-4 h-4 text-teal-700" />
              Suggest
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("chores")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeTab === "chores"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <ListChecks className="w-4 h-4 text-teal-700" />
              All Chores ({data.chores.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeTab === "history"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <History className="w-4 h-4 text-teal-700" />
              History
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto px-4 py-5">
        {activeTab === "suggest" ? (
          <SuggestView
            chores={data.chores}
            users={data.users}
            currentUser={data.currentUser}
            onCompleteChores={handleCompleteChores}
            onEditChore={(chore, focusPairings) =>
              setEditorState({ mode: "edit", chore, focusPairings })
            }
          />
        ) : null}

        {activeTab === "chores" ? (
          <ChoresListView
            chores={data.chores}
            users={data.users}
            currentUser={data.currentUser}
            onAddChore={() => setEditorState({ mode: "create" })}
            onEditChore={(chore, focusPairings) =>
              setEditorState({ mode: "edit", chore, focusPairings })
            }
            onQuickUnpair={handleQuickUnpair}
            onDeleteChore={handleDeleteChore}
            onCompleteChore={(choreId, attributedTo) =>
              handleCompleteChores([choreId], attributedTo)
            }
          />
        ) : null}

        {activeTab === "history" ? (
          <HistoryView
            onUndoSuccess={(chores, message) => {
              setData((prev) => (prev ? { ...prev, chores } : prev));
              showToast({ message });
            }}
          />
        ) : null}
      </main>

      {/* Toast Notification */}
      {toast ? (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-md">
          <div className="bg-stone-900 text-white rounded-2xl shadow-lg px-4 py-3 flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{toast.message}</span>
            {toast.undoCompletionIds?.length ? (
              <button
                type="button"
                onClick={handleQuickUndoToast}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-teal-300 font-semibold text-xs shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Household Names Modal */}
      {showHouseholdModal ? (
        <HouseholdModal
          currentUser={data.currentUser}
          users={data.users}
          isFirstLoginPrompt={isFirstLoginPrompt}
          onClose={() => setShowHouseholdModal(false)}
          onUsersUpdated={(users) => {
            const updatedCurrent =
              users.find((u) => u.id === data.currentUser.id) ?? data.currentUser;
            setData((prev) =>
              prev ? { ...prev, users, currentUser: updatedCurrent } : prev,
            );
            showToast({ message: "Saved household member names" });
          }}
        />
      ) : null}

      {/* Chore Create / Edit / Pair / Delete Modal */}
      {editorState ? (
        <ChoreEditorModal
          mode={editorState.mode}
          chore={editorState.chore}
          allChores={data.chores}
          users={data.users}
          currentUserId={data.currentUser.id}
          focusPairings={editorState.focusPairings}
          onClose={() => setEditorState(null)}
          onChoresChanged={(chores, message) => {
            setData((prev) => (prev ? { ...prev, chores } : prev));
            showToast({ message });
          }}
        />
      ) : null}
    </div>
  );
}
