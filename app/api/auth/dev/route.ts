import { route, issueToken, json, cleanName } from "@/lib/auth";
import { upsertPlayer } from "@/lib/db";
import { rank, startElo } from "@/lib/elo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Test-Anmeldung ohne Steam: das Spiel schickt eine einmal erzeugte Geräte-ID. Nur solange ALLOW_DEV_LOGIN=true. */
export const POST = route(async (req: Request) => {
  if (process.env.ALLOW_DEV_LOGIN !== "true") return json({ error: "Test-Anmeldung ist abgeschaltet" }, 403);
  const body = await req.json().catch(() => ({}));
  const device = typeof body.deviceId === "string" ? body.deviceId.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64) : "";
  if (device.length < 16) return json({ error: "deviceId fehlt" }, 400);
  const p = await upsertPlayer(`dev:${device}`, cleanName(body.name), startElo(Number(body.progress)));
  return json({ token: issueToken(p.id), playerId: p.id, name: p.name, elo: p.elo, games: p.games, rank: rank(p.elo) });
});
