import { sql } from "./db";
import { next } from "./elo";

type Match = {
  id: string; host_id: string; guest_id: string; report_host: string | null; report_guest: string | null;
  status: string; created_at: string; close_host: number | null; close_guest: number | null;
};

/** Frist: Meldet sich ein Spieler nicht innerhalb dieser Zeit, zählt die Meldung des anderen. */
export const REPORT_TIMEOUT_MIN = 10;

/**
 * Wertet ein Duell aus, wenn es entschieden ist:
 * beide Meldungen gleich → werten · widersprüchlich → verfallen (keine Wertung) ·
 * nur eine Meldung und Frist abgelaufen → diese Meldung zählt.
 */
export async function tryResolve(m: Match): Promise<"done" | "void" | "open"> {
  if (m.status !== "open") return m.status as "done" | "void";
  const both = m.report_host && m.report_guest;
  let winner: string | null = null;
  if (both) {
    if (m.report_host !== m.report_guest) {
      await sql`update matches set status = 'void', resolved_at = now() where id = ${m.id} and status = 'open'`;
      return "void";
    }
    winner = m.report_host;
  } else {
    const age = (Date.now() - new Date(m.created_at).getTime()) / 60000;
    if (age < REPORT_TIMEOUT_MIN) return "open";
    winner = m.report_host ?? m.report_guest;
    if (!winner) {   // niemand hat gemeldet → verfallen
      await sql`update matches set status = 'void', resolved_at = now() where id = ${m.id} and status = 'open'`;
      return "void";
    }
  }
  if (winner !== m.host_id && winner !== m.guest_id) {
    await sql`update matches set status = 'void', resolved_at = now() where id = ${m.id} and status = 'open'`;
    return "void";
  }
  const ps = (await sql`select id, elo, games from players where id in (${m.host_id}, ${m.guest_id})`) as { id: string; elo: number; games: number }[];
  const h = ps.find(p => p.id === m.host_id), g = ps.find(p => p.id === m.guest_id);
  if (!h || !g) return "open";
  const hWon = winner === h.id;
  // Knappheit: bevorzugt die Angabe des Siegers (der Verlierer könnte sie schönen), sonst die des Verlierers
  const cw = hWon ? m.close_host : m.close_guest, cl = hWon ? m.close_guest : m.close_host;
  const close = Number(cw ?? cl ?? 0) || 0;
  const hNew = next(h.elo, g.elo, hWon, h.games, close), gNew = next(g.elo, h.elo, !hWon, g.games, close);
  // nur einmal werten: Statuswechsel open → done ist die Sperre
  const upd = (await sql`
    update matches set status = 'done', winner_id = ${winner}, resolved_at = now(),
      elo_host_before = ${h.elo}, elo_guest_before = ${g.elo}, elo_host_after = ${hNew}, elo_guest_after = ${gNew}
    where id = ${m.id} and status = 'open' returning id`) as { id: string }[];
  if (upd.length === 0) return "done";
  await sql`update players set elo = ${hNew}, games = games + 1, wins = wins + ${hWon ? 1 : 0}, updated_at = now() where id = ${h.id}`;
  await sql`update players set elo = ${gNew}, games = games + 1, wins = wins + ${hWon ? 0 : 1}, updated_at = now() where id = ${g.id}`;
  return "done";
}

/** Offene Duelle eines Spielers nachziehen, deren Frist abgelaufen ist. */
export async function resolveStale(playerId: string): Promise<void> {
  const open = (await sql`
    select * from matches where status = 'open' and (host_id = ${playerId} or guest_id = ${playerId})
      and created_at < now() - make_interval(mins => ${REPORT_TIMEOUT_MIN})`) as Match[];
  for (const m of open) await tryResolve(m);
}
