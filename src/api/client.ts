import type {
  BootstrapResponse,
  Chore,
  CompleteChoresInput,
  CompletionRecord,
  CreateChoreInput,
  HouseholdUser,
  UpdateChoreInput,
} from "../shared/types";

const ACTIVE_USER_STORAGE_KEY = "chore_tracker_active_user_id";

export function getStoredActiveUserId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveUserId(userId: string): void {
  try {
    localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
  } catch {
    // ignore storage failures
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok) {
    throw new ApiError(
      typeof data.error === "string" ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data.code === "string" ? data.code : undefined,
    );
  }

  return data as T;
}

export const api = {
  login(payload: { username: string; password: string }): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>("/api/auth/logout", {
      method: "POST",
    });
  },

  getBootstrap(): Promise<BootstrapResponse> {
    return apiRequest<BootstrapResponse>("/api/bootstrap");
  },

  updateUser(
    id: string,
    payload: { displayName: string; avatarColor?: string },
  ): Promise<{ users: HouseholdUser[] }> {
    return apiRequest<{ users: HouseholdUser[] }>(`/api/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  createChore(payload: CreateChoreInput): Promise<{ chore: Chore; chores: Chore[] }> {
    return apiRequest<{ chore: Chore; chores: Chore[] }>("/api/chores", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateChore(id: string, payload: UpdateChoreInput): Promise<{ chore: Chore; chores: Chore[] }> {
    return apiRequest<{ chore: Chore; chores: Chore[] }>(
      `/api/chores/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
  },

  setChoreCleanerStatus(
    id: string,
    doneByCleaner: boolean,
  ): Promise<{ chore: Chore; chores: Chore[] }> {
    return apiRequest<{ chore: Chore; chores: Chore[] }>(
      `/api/chores/${encodeURIComponent(id)}/cleaner`,
      {
        method: "PATCH",
        body: JSON.stringify({ doneByCleaner }),
      },
    );
  },

  quickPairChore(choreId: string, targetChoreId: string): Promise<{ chores: Chore[] }> {
    return apiRequest<{ chores: Chore[] }>(
      `/api/chores/${encodeURIComponent(choreId)}/pairings`,
      {
        method: "POST",
        body: JSON.stringify({ targetChoreId }),
      },
    );
  },

  quickUnpairChore(choreId: string, targetChoreId: string): Promise<{ chores: Chore[] }> {
    return apiRequest<{ chores: Chore[] }>(
      `/api/chores/${encodeURIComponent(choreId)}/pairings/${encodeURIComponent(targetChoreId)}`,
      {
        method: "DELETE",
      },
    );
  },

  deleteChore(id: string): Promise<{ chores: Chore[] }> {
    return apiRequest<{ chores: Chore[] }>(`/api/chores/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  completeChores(
    payload: CompleteChoresInput,
  ): Promise<{ completionIds: string[]; chores: Chore[] }> {
    return apiRequest<{ completionIds: string[]; chores: Chore[] }>("/api/completions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getCompletions(): Promise<{ completions: CompletionRecord[] }> {
    return apiRequest<{ completions: CompletionRecord[] }>("/api/completions");
  },

  undoCompletion(completionId: string): Promise<{ chores: Chore[] }> {
    return apiRequest<{ chores: Chore[] }>(
      `/api/completions/${encodeURIComponent(completionId)}/undo`,
      {
        method: "POST",
      },
    );
  },

  undoCompletionsBatch(completionIds: string[]): Promise<{ chores: Chore[] }> {
    return apiRequest<{ chores: Chore[] }>("/api/completions/undo", {
      method: "POST",
      body: JSON.stringify({ completionIds }),
    });
  },
};
