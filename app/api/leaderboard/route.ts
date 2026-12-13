import { route, json } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rank } from "@/lib/elo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Bestenliste: die 50 besten Spieler mit mindestens einem Duell. */
export const GET = route(async (req: Request) => {
  const rows = (await sql`select name, elo, games, wins from players where games > 0 order by elo desc limit 50`) as { name: string; elo: number; games: number; wins: number }[];
  return json(rows.map((r, i) => ({ place: i + 1, ...r, rank: rank(r.elo) })));
});
