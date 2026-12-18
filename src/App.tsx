import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BrushCleaning,
  Download,
  History,
  Home,
  ListChecks,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import type {
  BootstrapResponse,
  Chore,
  CompletionAttribution,
  HouseholdUser,
} from "./shared/types";
import {
  api,
  ApiError,
  getStoredActiveUserId,
  setStoredActiveUserId,
} from "./api/client";
import { LoginScreen } from "./components/LoginScreen";
import { HouseholdModal } from "./components/HouseholdModal";
import { SuggestView } from "./components/SuggestView";
import { ChoresListView } from "./components/ChoresListView";
import { ChoreEditorModal } from "./components/ChoreEditorModal";
import { CleanerVisitModal } from "./components/CleanerVisitModal";
import { HistoryView } from "./components/HistoryView";
import { useTheme } from "./hooks/useTheme";
import { usePwaInstall } from "./hooks/usePwaInstall";

type ActiveTab = "suggest" | "chores" | "history";

interface ToastState {
  message: string;
  undoCompletionIds?: string[];
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = usePwaInstall();
  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [activeUserId, setActiveUserId] = useState<string | null>(() => getStoredActiveUserId());
  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<{ code?: string; message?: string } | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("suggest");
  const [showHouseholdModal, setShowHouseholdModal] = useState(false);
  const [showCleanerModal, setShowCleanerModal] = useState(false);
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
    setAuthState(null);
    try {
      const res = await api.getBootstrap();
      setData(res);

      const storedId = getStoredActiveUserId();
      const matched = res.users.find((u) => u.id === storedId) ?? res.users[0];
      if (matched) {
        setActiveUserId(matched.id);
        setStoredActiveUserId(matched.id);
      }

      if (res.users.length > 0 && res.users.every((u) => !u.nameConfirmed)) {
        setIsFirstLoginPrompt(true);
        setShowHouseholdModal(true);
      }
    } catch (err) {
      setData(null);
      if (err instanceof ApiError && (err.status === 401 || err.status === 503)) {
        setAuthState({ code: err.code ?? "UNAUTHORIZED", message: err.message });
      } else {
        setAuthState({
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

  const currentUser = useMemo<HouseholdUser | null>(() => {
    if (!data || data.users.length === 0) return null;
    return data.users.find((u) => u.id === activeUserId) ?? data.users[0];
  }, [data, activeUserId]);

  const cleanerChores = useMemo(
    () => (data?.chores ?? []).filter((c) => c.doneByCleaner),
    [data?.chores],
  );

  function handleSelectActiveUser(user: HouseholdUser) {
    setActiveUserId(user.id);
    setStoredActiveUserId(user.id);
  }

  async function handleLogout() {
    try {
      await api.logout();
    } finally {
      setData(null);
      setAuthState({ code: "UNAUTHORIZED" });
    }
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
    const ids = [...toast.undoCompletionIds];
    setToast(null);
    const res = await api.undoCompletionsBatch(ids);
    setData((prev) => (prev ? { ...prev, chores: res.chores } : prev));
    showToast({ message: "Completion undone" });
  }

  async function handleToggleChoreCleaner(chore: Chore, doneByCleaner: boolean) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            chores: prev.chores.map((c) =>
              c.id === chore.id ? { ...c, doneByCleaner } : c,
            ),
          }
        : prev,
    );
    try {
      const res = await api.setChoreCleanerStatus(chore.id, doneByCleaner);
      setData((prev) =>
        prev
          ? {
              ...prev,
              chores: prev.chores.map((c) => (c.id === res.chore.id ? res.chore : c)),
            }
          : prev,
      );
    } catch (err) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              chores: prev.chores.map((c) =>
                c.id === chore.id ? { ...c, doneByCleaner: !doneByCleaner } : c,
              ),
            }
          : prev,
      );
      showToast({
        message: err instanceof Error ? err.message : "Failed to update cleaner setting",
      });
    }
  }

  async function handleCleanerVisit(choreIds: string[], completedAt?: string) {
    if (!data || choreIds.length === 0) return;
    const res = await api.completeChores({
      choreIds,
      attributedTo: { mode: "cleaner" },
      completedAt,
    });
    setData((prev) => (prev ? { ...prev, chores: res.chores } : prev));
    const label =
      choreIds.length === 1
        ? "Cleaner came — marked 1 chore as done"
        : `Cleaner came — marked ${choreIds.length} chores as done`;
    showToast({ message: label, undoCompletionIds: res.completionIds });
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
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-4">
        <div className="text-sm font-medium text-stone-500 dark:text-stone-400">
          Loading household chores...
        </div>
      </div>
    );
  }

  if (authState || !data || !currentUser) {
    return (
      <LoginScreen
        errorCode={authState?.code}
        errorMessage={authState?.message}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onLoginSuccess={loadBootstrap}
        onRetry={loadBootstrap}
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 pb-16">
      {/* Top Header */}
      <header className="bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-2xs shrink-0">
              <Home className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-stone-900 dark:text-stone-100 leading-tight">
                House Chores
              </h1>
              <div className="flex items-center gap-1 mt-0.5">
                {data.users.map((u) => {
                  const active = u.id === currentUser.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectActiveUser(u)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium transition cursor-pointer ${
                        active
                          ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
                      }`}
                      title={`Use app as ${u.displayName}`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: u.avatarColor }}
                      />
                      <span className="truncate max-w-[90px]">{u.displayName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowCleanerModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-950 dark:border-sky-800 cursor-pointer"
              title="Mark cleaner chores as done"
            >
              <BrushCleaning className="w-4 h-4" />
              <span className="hidden sm:inline">Cleaner Came</span>
              {cleanerChores.length > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-sky-200/70 text-sky-900 dark:bg-sky-900/80 dark:text-sky-200">
                  {cleanerChores.length}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setEditorState({ mode: "create" })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-950 dark:border-teal-800 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">Users</span>
            </button>

            {canInstall ? (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="inline-flex items-center justify-center p-2 rounded-xl text-teal-700 hover:text-teal-900 hover:bg-teal-50 dark:text-teal-400 dark:hover:text-teal-200 dark:hover:bg-teal-950/60 cursor-pointer"
                title="Install app"
                aria-label="Install app"
              >
                <Download className="w-4 h-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center p-2 rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center justify-center p-2 rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-3xl mx-auto px-4 pb-2.5">
          <nav className="grid grid-cols-3 gap-1.5 bg-stone-100 dark:bg-stone-800/80 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("suggest")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeTab === "suggest"
                  ? "bg-white text-stone-900 shadow-2xs dark:bg-stone-900 dark:text-stone-100"
                  : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
              }`}
            >
              <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              Suggest
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("chores")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeTab === "chores"
                  ? "bg-white text-stone-900 shadow-2xs dark:bg-stone-900 dark:text-stone-100"
                  : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
              }`}
            >
              <ListChecks className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              All Chores ({data.chores.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeTab === "history"
                  ? "bg-white text-stone-900 shadow-2xs dark:bg-stone-900 dark:text-stone-100"
                  : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
              }`}
            >
              <History className="w-4 h-4 text-teal-700 dark:text-teal-400" />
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
            currentUser={currentUser}
            cleanerChoresCount={cleanerChores.length}
            onCleanerCame={() => setShowCleanerModal(true)}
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
            currentUser={currentUser}
            onAddChore={() => setEditorState({ mode: "create" })}
            onEditChore={(chore, focusPairings) =>
              setEditorState({ mode: "edit", chore, focusPairings })
            }
            onQuickUnpair={handleQuickUnpair}
            onDeleteChore={handleDeleteChore}
            onCompleteChore={(choreId, attributedTo) =>
              handleCompleteChores([choreId], attributedTo)
            }
            onToggleCleaner={handleToggleChoreCleaner}
            onCleanerCame={() => setShowCleanerModal(true)}
          />
        ) : null}

        {activeTab === "history" ? (
          <HistoryView
            chores={data.chores}
            users={data.users}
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
          <div className="bg-stone-900 dark:bg-stone-800 border border-transparent dark:border-stone-700 text-white rounded-2xl shadow-lg px-4 py-3 flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{toast.message}</span>
            {toast.undoCompletionIds?.length ? (
              <button
                type="button"
                onClick={handleQuickUndoToast}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 dark:bg-stone-700 dark:hover:bg-stone-600 text-teal-300 font-semibold text-xs shrink-0 cursor-pointer"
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
          currentUser={currentUser}
          users={data.users}
          isFirstLoginPrompt={isFirstLoginPrompt}
          onClose={() => setShowHouseholdModal(false)}
          onUsersUpdated={(users) => {
            setData((prev) => (prev ? { ...prev, users } : prev));
            showToast({ message: "Saved household member names" });
          }}
        />
      ) : null}

      {/* Cleaner Visit Modal */}
      {showCleanerModal ? (
        <CleanerVisitModal
          cleanerChores={cleanerChores}
          onClose={() => setShowCleanerModal(false)}
          onGoToAllChores={() => {
            setShowCleanerModal(false);
            setActiveTab("chores");
          }}
          onConfirmVisit={handleCleanerVisit}
        />
      ) : null}

      {/* Chore Create / Edit / Pair / Delete Modal */}
      {editorState ? (
        <ChoreEditorModal
          mode={editorState.mode}
          chore={editorState.chore}
          allChores={data.chores}
          users={data.users}
          currentUserId={currentUser.id}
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
