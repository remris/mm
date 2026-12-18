import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { getPlayer, sql } from "@/lib/db";
import { rank } from "@/lib/elo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Duell gegen die KI: kleine Wertung (Elo). { difficulty: 0|1|2, won: boolean }
 * Sieg: +2 / +4 / +6 (leicht/normal/schwer), Niederlage: 0 / −1 / −2.
 * Gewinne werden mit steigender Wertung kleiner (ab 1300 nur noch ein Viertel) – mit der KI kommt man nicht ganz nach oben.
 * Höchstens +40 pro Tag aus KI-Duellen.
 */
const WIN = [2, 4, 6], LOSS = [0, 1, 2], DAILY_CAP = 40;
// TESTPHASE: KI-Siege geben richtig Elo (ohne Abschwächung, ohne Tagesgrenze). VOR LIVEGANG AUF false SETZEN!
const TEST_BOOST = true, TEST_WIN = [10, 20, 30];

export const POST = route(async (req: Request) => {
  const me = playerFrom(req); if (!me) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const d = Number.isInteger(body.difficulty) ? Math.min(2, Math.max(0, body.difficulty)) : -1;
  if (d < 0 || typeof body.won !== "boolean") return json({ error: "difficulty/won fehlt" }, 400);
  const p = await getPlayer(me); if (!p) return json({ error: "Spieler unbekannt" }, 404);
  const day = new Date().toISOString().slice(0, 10);
  const rows = (await sql`select gained from ai_elo where player_id = ${me} and day = ${day}`) as { gained: number }[];
  const gainedToday = rows[0]?.gained ?? 0;
  let delta: number;
  if (body.won && TEST_BOOST) delta = TEST_WIN[d];
  else if (body.won) {
    const scale = Math.min(1, Math.max(0.25, (1300 - p.elo) / 400 + 0.25));
    delta = Math.max(1, Math.round(WIN[d] * scale));
    delta = Math.max(0, Math.min(delta, DAILY_CAP - gainedToday));
  } else delta = -LOSS[d];
  const elo = Math.max(100, p.elo + delta);
  // zählt als Spiel (sonst taucht man ohne Spielerduelle nicht in der PvP-Bestenliste auf)
  await sql`update players set elo = ${elo}, games = games + 1, wins = wins + ${body.won ? 1 : 0}, updated_at = now() where id = ${me}`;
  if (delta > 0) await sql`insert into ai_elo (player_id, day, gained) values (${me}, ${day}, ${delta})
    on conflict (player_id, day) do update set gained = ai_elo.gained + ${delta}`;
  return json({ status: "done", elo, games: p.games + 1, rank: rank(elo), delta, capped: body.won && delta === 0 });
});
