import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { getPlayer, sql } from "@/lib/db";
import { rank } from "@/lib/elo";
import { tryResolve } from "@/lib/resolve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ergebnis melden: { matchId, won }. Beide Spieler melden. Stimmen die Meldungen überein, wird gewertet;
 * widersprechen sie sich, verfällt das Duell. Fehlt eine Meldung, zählt nach 10 Minuten die vorhandene.
 */
export const POST = route(async (req: Request) => {
  const me = playerFrom(req); if (!me) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const matchId = typeof body.matchId === "string" ? body.matchId : "";
  if (!matchId || typeof body.won !== "boolean") return json({ error: "matchId/won fehlt" }, 400);
  const rows = (await sql`select * from matches where id = ${matchId}`) as any[];
  const m = rows[0]; if (!m) return json({ error: "Duell unbekannt" }, 404);
  if (m.host_id !== me && m.guest_id !== me) return json({ error: "nicht dein Duell" }, 403);
  const winner = body.won ? me : (m.host_id === me ? m.guest_id : m.host_id);
  const close = typeof body.close === "number" && Number.isFinite(body.close) ? Math.min(1, Math.max(0, body.close)) : null;
  if (m.status === "open")
  {
    if (m.host_id === me && m.report_host == null) { await sql`update matches set report_host = ${winner}, close_host = ${close} where id = ${matchId}`; m.report_host = winner; m.close_host = close; }
    if (m.guest_id === me && m.report_guest == null) { await sql`update matches set report_guest = ${winner}, close_guest = ${close} where id = ${matchId}`; m.report_guest = winner; m.close_guest = close; }
  }
  const status = await tryResolve(m);
  const p = await getPlayer(me);
  return json({ status, elo: p?.elo, games: p?.games, rank: p ? rank(p.elo) : null });
});
