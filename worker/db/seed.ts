import type { FrequencyUnit } from "../../src/shared/types";

export interface SeedChore {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  isFullDay: boolean;
  frequencyValue: number;
  frequencyUnit: FrequencyUnit;
}

const DUSTING_DESCRIPTION =
  "Baseboards, window sills, ceiling fan blades, light fixtures, top of doors, and furniture.";

export const INITIAL_CHORES: SeedChore[] = [
  { id: "clean-fixtures-master-bathroom", name: "Clean Fixtures Master Bathroom", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "weeks" },
  { id: "clean-fixtures-guest-bathroom", name: "Clean Fixtures Guest Bathroom", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "wash-sheets", name: "Wash Sheets", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "clean-up-dog-poop", name: "Clean up Dog Poop", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "weeks" },
  { id: "clean-out-fridge", name: "Clean out Fridge", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "wipe-down-appliances", name: "Wipe down Appliances", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "sanitize-trash-cans", name: "Sanitize Trash Cans", description: "", durationMinutes: 5, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "clean-shower", name: "Clean Shower", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "vacuum-kitchen-foyer-pantry", name: "Vacuum Kitchen, Foyer, and Pantry", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "vacuum-couches", name: "Vacuum Couches", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "clean-out-pantry-cupboards", name: "Clean out Pantry and Cupboards", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "wash-towels", name: "Wash Towels", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 4, frequencyUnit: "weeks" },
  { id: "vacuum-great-room", name: "Vacuum Great Room", description: "", durationMinutes: 45, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "clean-microwave", name: "Clean Microwave", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "clean-coffee-maker-kettle", name: "Clean Coffee Maker and Kettle", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-great-room", name: "Dust Great Room", description: DUSTING_DESCRIPTION, durationMinutes: 60, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-kitchen-foyer", name: "Dust Kitchen and Foyer", description: DUSTING_DESCRIPTION, durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-master-bedroom", name: "Dust Master Bedroom", description: DUSTING_DESCRIPTION, durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-guest-bedroom", name: "Dust Guest Bedroom", description: DUSTING_DESCRIPTION, durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-bathrooms", name: "Dust Bathrooms", description: DUSTING_DESCRIPTION, durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "vacuum-master-bedroom", name: "Vacuum Master Bedroom", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "vacuum-guest-bedroom", name: "Vacuum Guest Bedroom", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "wash-dogs", name: "Wash Dogs", description: "", durationMinutes: 45, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "wipe-down-kitchen-cabinets", name: "Wipe down Kitchen Cabinets", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 3, frequencyUnit: "months" },
  { id: "wash-couches", name: "Wash Couches", description: "", durationMinutes: 480, isFullDay: true, frequencyValue: 6, frequencyUnit: "months" },
  { id: "clean-cars", name: "Clean Cars", description: "", durationMinutes: 480, isFullDay: true, frequencyValue: 6, frequencyUnit: "months" },
  { id: "pour-boiling-water-ridx", name: "Pour Boiling Water and RidX", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "clean-out-spice-rack-above-oven", name: "Clean out Spice Rack and Above Oven", description: "", durationMinutes: 45, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "rotate-mattress", name: "Rotate Mattress", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "wash-windows-guest-bedroom", name: "Wash Windows Guest Bedroom", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "wash-windows-doors-great-room", name: "Wash Windows and Doors Great Room", description: "", durationMinutes: 45, isFullDay: false, frequencyValue: 3, frequencyUnit: "months" },
  { id: "wash-windows-master-bedroom-bathroom", name: "Wash Windows Master Bedroom and Bathroom", description: "", durationMinutes: 45, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "wash-windows-doors-kitchen", name: "Wash Windows and Doors Kitchen", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 3, frequencyUnit: "months" },
  { id: "wash-siding", name: "Wash Siding", description: "", durationMinutes: 480, isFullDay: true, frequencyValue: 1, frequencyUnit: "years" },
  { id: "vacuum-steam-mop-bathrooms", name: "Vacuum and Steam Mop Bathrooms", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-trusses", name: "Dust Trusses", description: "", durationMinutes: 120, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "vacuum-basement-apartment", name: "Vacuum Basement Apartment", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "vacuum-basement-bedroom", name: "Vacuum Basement Bedroom", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "clean-basement-bathroom", name: "Clean Basement Bathroom", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "dust-basement", name: "Dust Basement", description: DUSTING_DESCRIPTION, durationMinutes: 30, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "brush-dogs", name: "Brush Dogs", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "cut-dog-nails", name: "Cut Dog Nails", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 2, frequencyUnit: "months" },
  { id: "wash-dog-beds-blankets", name: "Wash Dog Beds and Blankets", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "clean-air-purifiers", name: "Clean Air Purifiers", description: "", durationMinutes: 5, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "clean-robbie", name: "Clean Robbie", description: "", durationMinutes: 10, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "clean-cinderelly", name: "Clean Cinderelly", description: "", durationMinutes: 10, isFullDay: false, frequencyValue: 2, frequencyUnit: "weeks" },
  { id: "clean-out-dog-cupboard-basement-stairs", name: "Clean out Dog Cupboard and Going Down the Basement", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "clean-out-freezers", name: "Clean out Freezers", description: "", durationMinutes: 45, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "clean-medicine-cabinet-bathroom-drawers", name: "Clean Medicine Cabinet and Bathroom Drawers", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
  { id: "vacuum-steps", name: "Vacuum Steps", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 3, frequencyUnit: "months" },
  { id: "wipe-down-exercise-equipment", name: "Wipe down Exercise Equipment", description: "", durationMinutes: 15, isFullDay: false, frequencyValue: 1, frequencyUnit: "months" },
  { id: "clean-windows-doors-basement", name: "Clean Windows and Doors Basement", description: "", durationMinutes: 30, isFullDay: false, frequencyValue: 6, frequencyUnit: "months" },
];

export const INITIAL_PAIRINGS: Array<[string, string]> = [
  ["rotate-mattress", "wash-sheets"],
  ["brush-dogs", "wash-dogs"],
  ["cut-dog-nails", "wash-dogs"],
];

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#0d9488',
    name_confirmed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS chores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    is_full_day INTEGER NOT NULL DEFAULT 0 CHECK (is_full_day IN (0, 1)),
    frequency_value INTEGER NOT NULL CHECK (frequency_value > 0),
    frequency_unit TEXT NOT NULL CHECK (frequency_unit IN ('days', 'weeks', 'months', 'years')),
    last_completed_at TEXT,
    last_completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    last_completed_by_both INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_by_both IN (0, 1)),
    last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_by_cleaner IN (0, 1)),
    done_by_cleaner INTEGER NOT NULL DEFAULT 0 CHECK (done_by_cleaner IN (0, 1)),
    next_due_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chores_next_due_at ON chores(next_due_at)`,
  `CREATE TABLE IF NOT EXISTS chore_pairings (
    chore_a_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    chore_b_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    PRIMARY KEY (chore_a_id, chore_b_id),
    CHECK (chore_a_id < chore_b_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chore_pairings_b ON chore_pairings(chore_b_id)`,
  `CREATE TABLE IF NOT EXISTS completions (
    id TEXT PRIMARY KEY,
    chore_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
    completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    completed_by_both INTEGER NOT NULL DEFAULT 0 CHECK (completed_by_both IN (0, 1)),
    completed_by_cleaner INTEGER NOT NULL DEFAULT 0 CHECK (completed_by_cleaner IN (0, 1)),
    completed_at TEXT NOT NULL,
    prev_last_completed_at TEXT,
    prev_last_completed_by_user_id TEXT,
    prev_last_completed_by_both INTEGER NOT NULL DEFAULT 0,
    prev_last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0,
    prev_next_due_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_completions_completed_at ON completions(completed_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_completions_chore_id ON completions(chore_id, completed_at DESC)`,
];

const initializedDatabases = new WeakSet<object>();

export function normalizePairEdge(id1: string, id2: string): [string, string] {
  return id1 < id2 ? [id1, id2] : [id2, id1];
}

export async function ensureDatabaseInitialized(db: D1Database): Promise<void> {
  if (initializedDatabases.has(db)) {
    return;
  }

  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));

  // Idempotently add cleaner columns to pre-existing databases
  const [choreColsRes, completionColsRes] = await Promise.all([
    db.prepare("PRAGMA table_info(chores)").all<{ name: string }>(),
    db.prepare("PRAGMA table_info(completions)").all<{ name: string }>(),
  ]);
  const choreCols = new Set((choreColsRes.results ?? []).map((r) => r.name));
  const completionCols = new Set((completionColsRes.results ?? []).map((r) => r.name));

  const alterStatements: D1PreparedStatement[] = [];
  if (!choreCols.has("done_by_cleaner")) {
    alterStatements.push(
      db.prepare("ALTER TABLE chores ADD COLUMN done_by_cleaner INTEGER NOT NULL DEFAULT 0"),
    );
  }
  if (!choreCols.has("last_completed_by_cleaner")) {
    alterStatements.push(
      db.prepare(
        "ALTER TABLE chores ADD COLUMN last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0",
      ),
    );
  }
  if (!completionCols.has("completed_by_cleaner")) {
    alterStatements.push(
      db.prepare(
        "ALTER TABLE completions ADD COLUMN completed_by_cleaner INTEGER NOT NULL DEFAULT 0",
      ),
    );
  }
  if (!completionCols.has("prev_last_completed_by_cleaner")) {
    alterStatements.push(
      db.prepare(
        "ALTER TABLE completions ADD COLUMN prev_last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0",
      ),
    );
  }
  if (alterStatements.length > 0) {
    await db.batch(alterStatements);
  }

  const seededRow = await db
    .prepare("SELECT value FROM app_meta WHERE key = ?")
    .bind("seeded_v1")
    .first<{ value: string }>();

  if (!seededRow) {
    const existingCount = await db
      .prepare("SELECT COUNT(*) as count FROM chores")
      .first<{ count: number }>();

    const statements: D1PreparedStatement[] = [];
    const nowIso = new Date().toISOString();

    if (!existingCount || existingCount.count === 0) {
      for (const chore of INITIAL_CHORES) {
        statements.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO chores (
                id, name, description, duration_minutes, is_full_day,
                frequency_value, frequency_unit, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              chore.id,
              chore.name,
              chore.description,
              chore.durationMinutes,
              chore.isFullDay ? 1 : 0,
              chore.frequencyValue,
              chore.frequencyUnit,
              nowIso,
              nowIso,
            ),
        );
      }

      for (const [rawA, rawB] of INITIAL_PAIRINGS) {
        const [a, b] = normalizePairEdge(rawA, rawB);
        statements.push(
          db
            .prepare("INSERT OR IGNORE INTO chore_pairings (chore_a_id, chore_b_id) VALUES (?, ?)")
            .bind(a, b),
        );
      }
    }

    statements.push(
      db
        .prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)")
        .bind("seeded_v1", "true"),
    );

    await db.batch(statements);
  }

  initializedDatabases.add(db);
}
