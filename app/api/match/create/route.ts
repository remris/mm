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
  // Höchstens ein offenes Duell zwischen denselben beiden zur gleichen Zeit
  const open = (await sql`select id from matches where status = 'open' and host_id = ${host} and guest_id = ${guest} and created_at > now() - interval '2 hours'`) as { id: string }[];
  if (open.length > 0) return json({ matchId: open[0].id });
  const id = randomUUID();
  await sql`insert into matches (id, host_id, guest_id) values (${id}, ${host}, ${guest})`;
  return json({ matchId: id });
});
