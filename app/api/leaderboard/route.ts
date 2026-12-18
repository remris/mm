import { route, json } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rank } from "@/lib/elo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Bestenliste: die 100 besten Spieler nach Elo (alt: nur mit mindestens einem Duell, die 50 besten). */
export const GET = route(async (req: Request) => {
  const rows = (await sql`select name, elo, games, wins from players where elo is not null order by elo desc, games desc limit 100`) as { name: string; elo: number; games: number; wins: number }[];
  return json(rows.map((r, i) => ({ place: i + 1, ...r, rank: rank(r.elo) })));
});
