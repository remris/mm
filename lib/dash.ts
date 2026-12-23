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
    n(sql`select count(*)::int as n from feedback`),
    n(sql`select count(distinct player_id)::int as n from scores where created_at > now() - interval '1 day'`),
  ]);
  return { players, duels, scores, feedback, today };
}

export type FbRow = { id: number; created_at: string; name: string; mode: string | null; wave: number; version: string | null; text: string; state: string | null; has_image: boolean };
export async function feedbackRows(limit: number): Promise<FbRow[]> {
  return (await sql`
    select f.id, f.created_at, p.name, f.mode, f.wave, f.version, f.text, f.state, (f.image is not null) as has_image
    from feedback f join players p on p.id = f.player_id
    order by f.created_at desc limit ${limit}`) as FbRow[];
}
