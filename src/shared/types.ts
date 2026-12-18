export type FrequencyUnit = "days" | "weeks" | "months" | "years";

export interface HouseholdUser {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  nameConfirmed: boolean;
  createdAt: string;
}

export interface Chore {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  isFullDay: boolean;
  frequencyValue: number;
  frequencyUnit: FrequencyUnit;
  lastCompletedAt: string | null;
  lastCompletedByUserId: string | null;
  lastCompletedByBoth: boolean;
  lastCompletedByCleaner: boolean;
  doneByCleaner: boolean;
  nextDueAt: string | null;
  pairedChoreIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type CompletionAttribution =
  | { mode: "user"; userId: string }
  | { mode: "both" }
  | { mode: "cleaner" };

export type LastCompletedOverride =
  | { mode: "keep" }
  | { mode: "reset" }
  | {
      mode: "set";
      completedAt: string;
      attributedTo: CompletionAttribution;
    };

export interface CreateChoreInput {
  name: string;
  description: string;
  durationMinutes: number;
  isFullDay: boolean;
  frequencyValue: number;
  frequencyUnit: FrequencyUnit;
  doneByCleaner?: boolean;
  pairedChoreIds: string[];
  initialLastCompleted?: {
    completedAt: string;
    attributedTo: CompletionAttribution;
  } | null;
}

export interface UpdateChoreInput {
  name: string;
  description: string;
  durationMinutes: number;
  isFullDay: boolean;
  frequencyValue: number;
  frequencyUnit: FrequencyUnit;
  doneByCleaner?: boolean;
  pairedChoreIds: string[];
  lastCompletedOverride?: LastCompletedOverride;
}

export interface CompleteChoresInput {
  choreIds: string[];
  attributedTo: CompletionAttribution;
  completedAt?: string;
}

export interface CompletionRecord {
  id: string;
  choreId: string;
  choreName: string;
  choreDurationMinutes: number;
  choreIsFullDay: boolean;
  completedByUserId: string | null;
  completedByUserName: string | null;
  completedByBoth: boolean;
  completedByCleaner: boolean;
  completedAt: string;
  canUndo: boolean;
}

export interface BootstrapResponse {
  users: HouseholdUser[];
  chores: Chore[];
}

export interface ChoreScoreDetails {
  chore: Chore;
  isDue: boolean;
  neverCompleted: boolean;
  progressRatio: number;
  baseScore: number;
  turnBonus: number;
  totalScore: number;
  partnerDidLast: boolean;
  duePairedChores: Chore[];
}
