import { useState } from "react";
import { Eye, EyeOff, Home, Lock, Moon, RefreshCw, ShieldAlert, Sun } from "lucide-react";
import { api } from "../api/client";

interface LoginScreenProps {
  errorCode?: string;
  errorMessage?: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onLoginSuccess: () => Promise<void>;
  onRetry: () => Promise<void>;
}

export function LoginScreen({
  errorCode,
  errorMessage,
  isDark,
  onToggleTheme,
  onLoginSuccess,
  onRetry,
}: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isSetupRequired = errorCode === "AUTH_SETUP_REQUIRED";
  const isConnectionError =
    Boolean(errorMessage) && errorCode !== "UNAUTHORIZED" && !isSetupRequired;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);

    try {
      await api.login({ username: username.trim(), password });
      await onLoginSuccess();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  const themeToggle = (
    <button
      type="button"
      onClick={onToggleTheme}
      className="fixed top-4 right-4 p-2.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 shadow-2xs cursor-pointer"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );

  if (isSetupRequired || isConnectionError) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-4">
        {themeToggle}
        <div className="max-w-lg w-full bg-white dark:bg-stone-900 rounded-2xl shadow-sm border border-stone-200 dark:border-stone-800 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
                {isSetupRequired ? "Configure Shared Login" : "Unable to Connect"}
              </h1>
              <p className="text-sm text-stone-500 dark:text-stone-400">{errorMessage}</p>
            </div>
          </div>

          {isSetupRequired ? (
            <ol className="space-y-3 text-sm text-stone-700 dark:text-stone-300 list-decimal list-inside bg-stone-50 dark:bg-stone-800/60 rounded-xl p-4 border border-stone-200 dark:border-stone-800">
              <li>
                In the Cloudflare Dashboard, open{" "}
                <strong>Workers &amp; Pages → chore-tracker</strong> and go to{" "}
                <strong>Settings → Variables and Secrets</strong>.
              </li>
              <li>
                Add two secrets (or run{" "}
                <code className="px-1.5 py-0.5 bg-stone-200 dark:bg-stone-700 rounded text-xs">
                  wrangler secret put
                </code>
                ):
                <ul className="mt-2 ml-5 space-y-1 list-disc text-xs font-mono text-stone-800 dark:text-stone-200">
                  <li>AUTH_USERNAME = your shared household username</li>
                  <li>AUTH_PASSWORD = your shared household password</li>
                </ul>
              </li>
              <li>Reload this page and sign in once on each device.</li>
            </ol>
          ) : null}

          <button
            type="button"
            onClick={() => void onRetry()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-medium transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 flex items-center justify-center p-4">
      {themeToggle}
      <div className="max-w-sm w-full bg-white dark:bg-stone-900 rounded-2xl shadow-sm border border-stone-200 dark:border-stone-800 p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center mx-auto shadow-xs">
            <Home className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">House Chores</h1>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              Sign in with your household credentials. You only need to do this once on this device.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">
              {formError}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1"
            >
              Username
            </label>
            <input
              id="login-username"
              type="text"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Household username"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Household password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 dark:focus:ring-teal-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold transition disabled:opacity-50 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
