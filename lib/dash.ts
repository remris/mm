import { sql } from "@/lib/db";

/** Gemeinsame Hilfen für die Dashboard-Seiten. */
export const fmtTime = (d: string | Date) =>
  new Date(d).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });

/** Feedback-Seiten: offen, solange in Vercel kein FEEDBACK_KEY gesetzt ist – sonst ?key=… nötig. */
export function feedbackKeyOk(key: string | undefined): boolean {
  const want = process.env.FEEDBACK_KEY;
  return !want || key === want;
}
export const keyQuery = (key: string | undefined) => (key ? `&key=${encodeURIComponent(key)}` : "");

/** Kennzahlen für die Übersicht (jede Zahl einzeln abgesichert, falls eine Tabelle noch fehlt). */
export async function stats() {
  const n = async (p: Promise<unknown>) => { try { const r = (await p) as { n: number }[]; return r[0]?.n ?? 0; } catch { return 0; } };
  const [players, duels, scores, feedback, today] = await Promise.all([
    n(sql`select count(*)::int as n from players`),
    n(sql`select count(*)::int as n from matches where status = 'done'`),
    n(sql`select count(*)::int as n from scores`),
    n(sql`select count(*)::int as n from feedback where done_at is null`),
    n(sql`select count(distinct player_id)::int as n from scores where created_at > now() - interval '1 day'`),
  ]);
  return { players, duels, scores, feedback, today };
}

export type FbRow = { id: number; created_at: string; name: string; mode: string | null; wave: number; version: string | null; text: string; state: string | null; has_image: boolean; done_at: string | null };
export type FbFilter = "offen" | "erledigt" | "alle";
export async function feedbackRows(limit: number, filter: FbFilter = "alle"): Promise<FbRow[]> {
  return (await sql`
    select f.id, f.created_at, p.name, f.mode, f.wave, f.version, f.text, f.state, (f.image is not null) as has_image, f.done_at
    from feedback f join players p on p.id = f.player_id
    where ${filter} = 'alle' or (f.done_at is null) = (${filter} = 'offen')
    order by f.created_at desc limit ${limit}`) as FbRow[];
}

/** Anzahl offener und erledigter Einträge. */
export async function feedbackCounts(): Promise<{ open: number; done: number }> {
  const r = (await sql`select count(*) filter (where done_at is null)::int as open, count(done_at)::int as done from feedback`) as { open: number; done: number }[];
  return r[0] ?? { open: 0, done: 0 };
}

/** Dauer lesbar: „3 h 05 min“, „12 min“, „40 s“. */
export function fmtDur(sec: number): string {
  sec = Math.round(Number(sec) || 0);
  if (sec < 60) return `${sec} s`;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

/** Spielzeit-Kennzahlen für die Übersicht (Berliner Datum). */
export async function playStats() {
  try {
    const r = (await sql`
      select
        coalesce(sum(seconds) filter (where day = (now() at time zone 'Europe/Berlin')::date::text), 0)::int as today,
        coalesce(sum(seconds) filter (where day >= ((now() at time zone 'Europe/Berlin')::date - 6)::text), 0)::int as week,
        coalesce(sum(seconds), 0)::int as total,
        coalesce(sum(sessions), 0)::int as sessions,
        count(distinct player_id) filter (where day = (now() at time zone 'Europe/Berlin')::date::text)::int as players_today
      from playtime`) as { today: number; week: number; total: number; sessions: number; players_today: number }[];
    const x = r[0];
    return { ...x, avgSession: x.sessions > 0 ? x.total / x.sessions : 0 };
  } catch { return { today: 0, week: 0, total: 0, sessions: 0, players_today: 0, avgSession: 0 }; }
}

/** Anzeigenamen der Spielmodi. */
export const MODE_NAMES: Record<string, string> = {
  endlos: "Expedition", endless: "Expedition", kampagne: "Kampagne", duell: "Duell", hexfestung: "Hexfestung", daily: "Tägliche Herausforderung",
  weekly: "Wochen-Expedition", gauntlet: "Spießrutenlauf", expedition: "Future (alte Expedition)", tutorial: "Tutorial",
};

/** Status eines Laufs als Text; ein laufender Lauf ohne Meldung seit 15 Minuten gilt als offen geblieben. */
export function runStatus(status: string, updated: string | Date): string {
  if (status !== "laeuft") return status;
  return Date.now() - new Date(updated).getTime() > 15 * 60_000 ? "ohne Ende" : "läuft gerade";
}
