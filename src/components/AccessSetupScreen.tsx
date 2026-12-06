import { ShieldAlert, RefreshCw } from "lucide-react";

interface AccessSetupScreenProps {
  errorCode?: string;
  errorMessage: string;
  onRetry: () => void;
}

export function AccessSetupScreen({
  errorCode,
  errorMessage,
  onRetry,
}: AccessSetupScreenProps) {
  const isSetup = errorCode === "ACCESS_SETUP_REQUIRED";

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-sm border border-stone-200 p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-amber-100 text-amber-800">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900">
              {isSetup ? "Finish Cloudflare Access Setup" : "Access Restricted"}
            </h1>
            <p className="text-sm text-stone-500">{errorMessage}</p>
          </div>
        </div>

        {isSetup ? (
          <ol className="space-y-3 text-sm text-stone-700 list-decimal list-inside bg-stone-50 rounded-xl p-4 border border-stone-200">
            <li>
              In the Cloudflare Dashboard, open <strong>Workers &amp; Pages → chore-tracker</strong>{" "}
              and go to <strong>Settings → Domains &amp; Routes</strong>.
            </li>
            <li>
              Click <strong>Enable Cloudflare Access</strong> next to your{" "}
              <code className="px-1.5 py-0.5 bg-stone-200 rounded text-xs">workers.dev</code> URL,
              then click <strong>Manage Cloudflare Access</strong> to allow your 2 household emails.
            </li>
            <li>
              In <strong>Worker → Settings → Variables and Secrets</strong>, add:
              <ul className="mt-2 ml-5 space-y-1 list-disc text-xs font-mono text-stone-800">
                <li>TEAM_DOMAIN = https://&lt;your-team&gt;.cloudflareaccess.com</li>
                <li>POLICY_AUD = &lt;Application Audience (AUD) Tag&gt;</li>
              </ul>
            </li>
          </ol>
        ) : null}

        <button
          type="button"
          onClick={onRetry}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium transition cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Retry Connection
        </button>
      </div>
    </div>
  );
}
