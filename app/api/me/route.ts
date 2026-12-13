import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { getPlayer } from "@/lib/db";
import { rank } from "@/lib/elo";
import { resolveStale } from "@/lib/resolve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Eigene Wertung (zieht dabei abgelaufene, offene Duelle nach). */
export const GET = route(async (req: Request) => {
  const id = playerFrom(req); if (!id) return unauthorized();
  await resolveStale(id);
  const p = await getPlayer(id); if (!p) return unauthorized();
  return json({ playerId: p.id, name: p.name, elo: p.elo, games: p.games, wins: p.wins, rank: rank(p.elo) });
});
