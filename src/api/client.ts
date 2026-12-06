import type {
  BootstrapResponse,
  Chore,
  CompleteChoresInput,
  CompletionRecord,
  CreateChoreInput,
  HouseholdUser,
  UpdateChoreInput,
} from "../shared/types";

const DEV_USER_STORAGE_KEY = "chore_tracker_dev_email";

export function getStoredDevEmail(): string | null {
  try {
    return localStorage.getItem(DEV_USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredDevEmail(email: string): void {
  try {
    localStorage.setItem(DEV_USER_STORAGE_KEY, email);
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

  const devEmail = getStoredDevEmail();
  if (devEmail) {
    headers.set("X-Dev-User-Email", devEmail);
  }

  const res = await fetch(path, {
    ...init,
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

  addPartner(payload: {
    email: string;
    displayName: string;
    avatarColor?: string;
  }): Promise<{ users: HouseholdUser[] }> {
    return apiRequest<{ users: HouseholdUser[] }>("/api/users/partner", {
      method: "POST",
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
};
