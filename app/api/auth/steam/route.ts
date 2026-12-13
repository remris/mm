import { route, issueToken, json, cleanName } from "@/lib/auth";
import { upsertPlayer } from "@/lib/db";
import { rank, startElo } from "@/lib/elo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Gleiche Kennung wie im Spiel bei SteamUser.GetAuthTicketForWebApi(identity). */
const IDENTITY = "mmbackend";

/**
 * Steam-Anmeldung: Das Spiel holt mit GetAuthTicketForWebApi ein Ticket und schickt es hex-kodiert.
 * Der Server lässt es von Steam prüfen (AuthenticateUserTicket) – der Web-API-Schlüssel bleibt hier.
 */
export const POST = route(async (req: Request) => {
  const key = process.env.STEAM_WEB_API_KEY, app = process.env.STEAM_APP_ID;
  if (!key || !app) return json({ error: "Steam ist noch nicht eingerichtet" }, 503);
  const body = await req.json().catch(() => ({}));
  const ticket = typeof body.ticket === "string" ? body.ticket.replace(/[^0-9a-fA-F]/g, "") : "";
  if (ticket.length < 32) return json({ error: "ticket fehlt" }, 400);
  const url = `https://partner.steam-api.com/ISteamUserAuth/AuthenticateUserTicket/v1/?key=${encodeURIComponent(key)}&appid=${encodeURIComponent(app)}&ticket=${ticket}&identity=${IDENTITY}`;
  const r = await fetch(url, { cache: "no-store" });
  const data = (await r.json().catch(() => null)) as { response?: { params?: { result?: string; steamid?: string; vacbanned?: boolean; publisherbanned?: boolean } } } | null;
  const p = data?.response?.params;
  if (!r.ok || !p || p.result !== "OK" || !p.steamid) return json({ error: "Steam-Ticket ungültig" }, 401);
  if (p.publisherbanned) return json({ error: "gesperrt" }, 403);
  const pl = await upsertPlayer(`steam:${p.steamid}`, cleanName(body.name), startElo(Number(body.progress)));
  return json({ token: issueToken(pl.id), playerId: pl.id, name: pl.name, elo: pl.elo, games: pl.games, rank: rank(pl.elo) });
});
