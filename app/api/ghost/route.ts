import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Spießrutenlauf (Runde 1–18) und Duell gegen die KI (Runde 0): Schatten (Spielstand eines Spielers am Ende einer Runde) speichern und für andere auswählen. */
const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === "number" ? Math.floor(v) : typeof v === "string" ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

/** GET /api/ghost?round=3&rating=1000 → { data, name } eines passenden Schattens (gleiche Runde, ähnliche Wertung, nicht man selbst). */
export const GET = route(async (req: Request) => {
  const u = new URL(req.url);
  const round = int(u.searchParams.get("round"), 0, 18), rating = int(u.searchParams.get("rating"), 0, 10000) ?? 1000;
  if (round === null) return json({ error: "round fehlt" }, 400);
  let me: string | null = null; try { me = playerFrom(req); } catch { me = null; }
  const not = me ?? "";
  // erst ähnliche Wertung (±200), sonst irgendein Schatten dieser Runde; jeweils zufällig aus den neuesten 200
  let rows = (await sql`
    select g.data, p.name from (select * from ghosts where round = ${round} and player_id <> ${not} and abs(rating - ${rating}) <= 200
      order by created_at desc limit 200) g join players p on p.id = g.player_id order by random() limit 1`) as any[];
  if (rows.length === 0)
    rows = (await sql`
      select g.data, p.name from (select * from ghosts where round = ${round} and player_id <> ${not} order by created_at desc limit 200) g
      join players p on p.id = g.player_id order by random() limit 1`) as any[];
  return json(rows[0] ?? {});
});

/** POST /api/ghost { round, rating, data } – eigener Stand nach einer Runde (angemeldet). */
export const POST = route(async (req: Request) => {
  const me = playerFrom(req); if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const round = int(b.round, 0, 18), rating = int(b.rating, 0, 10000);
  const data = typeof b.data === "string" ? b.data.slice(0, 600) : "";
  if (round === null || rating === null || data.length < 5) return json({ error: "ungültig" }, 400);
  await sql`insert into ghosts (player_id, round, rating, data) values (${me}, ${round}, ${rating}, ${data})`;
  // je Spieler und Runde nur die letzten 5 Schatten behalten
  await sql`delete from ghosts where id in (select id from ghosts where player_id = ${me} and round = ${round} order by created_at desc offset 5)`;
  return json({ ok: true });
});
