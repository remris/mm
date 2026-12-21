import { randomUUID } from "node:crypto";
import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { getPlayer, sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Der Host meldet ein gewertetes Duell an: { opponentId }. Antwort: { matchId } – der Host schickt sie dem Gast. */
export const POST = route(async (req: Request) => {
  const host = playerFrom(req); if (!host) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const guest = typeof body.opponentId === "string" ? body.opponentId : "";
  if (!guest || guest === host) return json({ error: "opponentId fehlt" }, 400);
  if (!(await getPlayer(guest))) return json({ error: "Gegner unbekannt" }, 404);
  // Jedes Duell bekommt eine eigene ID. Vorher wurde ein noch offenes Duell derselben beiden wiederverwendet –
  // dann zählte eine alte Meldung aus dem vorigen Spiel für das neue (falscher Sieger in der Wertung).
  // Ältere offene Duelle der beiden ohne jede Meldung verfallen; solche mit einer Meldung werten wie bisher nach Frist.
  await sql`update matches set status = 'void', resolved_at = now() where status = 'open' and report_host is null and report_guest is null
    and ((host_id = ${host} and guest_id = ${guest}) or (host_id = ${guest} and guest_id = ${host}))`;
  const id = randomUUID();
  await sql`insert into matches (id, host_id, guest_id) values (${id}, ${host}, ${guest})`;
  return json({ matchId: id });
});
