import { neon } from "@neondatabase/serverless";

type Sql = ReturnType<typeof neon>;
let conn: Sql | null = null;
function db(): Sql {
  if (!conn) {
    // Neon über Vercel setzt je nach „Connection Name“ einen Präfix (z. B. STORAGE_DATABASE_URL) – jeden davon akzeptieren
    const env = process.env;
    const key = ["DATABASE_URL", "POSTGRES_URL"].find(k => env[k])
      ?? Object.keys(env).find(k => k.endsWith("_DATABASE_URL") && env[k])
      ?? Object.keys(env).find(k => k.endsWith("_POSTGRES_URL") && env[k]);
    const url = key ? env[key] : undefined;
    if (!url) throw new Error("DATABASE_URL fehlt (Vercel → Storage → Neon mit dem Projekt verbinden).");
    conn = neon(url);
  }
  return conn;
}

/** Tabellen anlegen, falls sie fehlen (einmal je Server-Start) – kein „npm run db:setup“ nötig. */
const SCHEMA = [
  `create table if not exists players (
    id text primary key, name text not null, elo integer not null,
    games integer not null default 0, wins integer not null default 0,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now())`,
  `create table if not exists matches (
    id text primary key, host_id text not null references players(id), guest_id text not null references players(id),
    report_host text, report_guest text, status text not null default 'open', winner_id text,
    elo_host_before integer, elo_guest_before integer, elo_host_after integer, elo_guest_after integer,
    created_at timestamptz not null default now(), resolved_at timestamptz)`,
  `create index if not exists matches_open_idx on matches (status, created_at)`,
  `create index if not exists players_elo_idx on players (elo desc)`,
  // Knappheit des Duells (für die Wertung), nachträglich ergänzt
  `alter table matches add column if not exists close_host real`,
  `alter table matches add column if not exists close_guest real`,
  // Online-Bestenliste für Endlos und Tägliche Herausforderung (jede Runde ein Eintrag, angezeigt wird die beste je Spieler)
  `create table if not exists scores (
    id bigserial primary key, player_id text not null references players(id), mode text not null, day text not null default '',
    score integer not null, wave integer not null, kills integer not null, gold integer not null, bosses integer not null, curse integer not null,
    seed text, perk text, version text, created_at timestamptz not null default now())`,
  `create index if not exists scores_board_idx on scores (mode, day, score desc)`,
  `create index if not exists scores_player_idx on scores (player_id, created_at desc)`,
  // Spießrutenlauf: Schatten (Stand eines Spielers am Ende einer Runde)
  `create table if not exists ghosts (
    id bigserial primary key, player_id text not null references players(id), round integer not null, rating integer not null,
    data text not null, created_at timestamptz not null default now())`,
  `create index if not exists ghosts_pick_idx on ghosts (round, rating, created_at desc)`,
  // Wertung aus KI-Duellen: Tagesgrenze je Spieler
  // Feedback aus dem Spiel (F9): Text, Spielstand, verkleinertes Bildschirmfoto (JPG als Base64)
  `create table if not exists feedback (
    id bigserial primary key, player_id text not null references players(id), text text not null, state text, mode text,
    wave integer not null default 0, version text, image text, created_at timestamptz not null default now())`,
  `create index if not exists feedback_time_idx on feedback (created_at desc)`,
  // Zeitpunkt, zu dem das Feedback im Dashboard als erledigt markiert wurde (leer = offen)
  `alter table feedback add column if not exists done_at timestamptz`,
  // Spielzeit (Meldung aus dem Spiel alle 5 Minuten): je Spieler und Tag (Berliner Datum), dazu je Modus
  `create table if not exists playtime (
    player_id text not null references players(id), day text not null, seconds integer not null default 0,
    run_seconds integer not null default 0, menu_seconds integer not null default 0, sessions integer not null default 0,
    version text, updated_at timestamptz not null default now(), primary key (player_id, day))`,
  `create table if not exists playtime_modes (
    player_id text not null references players(id), day text not null, mode text not null, seconds integer not null default 0,
    primary key (player_id, day, mode))`,
  `create index if not exists playtime_day_idx on playtime (day)`,
  `alter table players add column if not exists last_ping timestamptz`,
  // Lauf-Daten (RunLog im Spiel): je Lauf ein Eintrag, dazu alle 5 Minuten ein Block mit Ereignissen
  `create table if not exists runs (
    id text primary key, player_id text not null references players(id), mode text not null, status text not null default 'laeuft',
    wave integer not null default 0, kills integer not null default 0, gold integer not null default 0, bosses integer not null default 0,
    lives integer not null default 0, curse integer not null default 0, perk text, seconds integer not null default 0, version text,
    start jsonb, last_seq integer not null default 0,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now())`,
  `create table if not exists run_events (
    run_id text not null references runs(id) on delete cascade, seq integer not null, data jsonb not null,
    created_at timestamptz not null default now(), primary key (run_id, seq))`,
  `create index if not exists runs_time_idx on runs (created_at desc)`,
  `create index if not exists runs_mode_idx on runs (mode, created_at desc)`,
  `create table if not exists ai_elo (
    player_id text not null references players(id), day text not null, gained integer not null default 0,
    primary key (player_id, day))`,
];
let ready: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
  if (!ready) ready = (async () => { for (const s of SCHEMA) await db().query(s); })().catch(e => { ready = null; throw e; });
  return ready;
}

/** SQL-Abfragen über HTTP (passt zu Vercel-Funktionen). Aufruf: await sql`select …`. Verbindung und Tabellen beim ersten Aufruf. */
export const sql = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
  await ensureSchema();
  return db()(strings, ...values);
}) as unknown as Sql;

export type Player = { id: string; name: string; elo: number; games: number; wins: number };

export async function getPlayer(id: string): Promise<Player | null> {
  const rows = (await sql`select id, name, elo, games, wins from players where id = ${id}`) as Player[];
  return rows[0] ?? null;
}

/** Spieler anlegen (mit Startwertung) oder Namen aktualisieren. */
export async function upsertPlayer(id: string, name: string, startElo: number): Promise<Player> {
  const rows = (await sql`
    insert into players (id, name, elo) values (${id}, ${name}, ${startElo})
    on conflict (id) do update set name = excluded.name, updated_at = now()
    returning id, name, elo, games, wins`) as Player[];
  return rows[0];
}
