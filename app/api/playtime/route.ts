import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 12 * 3600;   // mehr als 12 Stunden auf einmal wird nie angenommen
type Body = { total?: unknown; run?: unknown; menu?: unknown; sessions?: unknown; modes?: unknown; version?: unknown };
const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

/** Spielzeit-Meldung aus dem Spiel: Sekunden seit der letzten Meldung (gesamt, im Lauf, im Menü, je Modus).
 *  Gekappt auf die Zeit seit der letzten angenommenen Meldung (+2 min) – so lassen sich keine Fantasiewerte eintragen,
 *  nach einer Offline-Phase kommt die gesammelte Zeit aber vollständig an. */
export const POST = route(async (req: Request) => {
  const id = playerFrom(req); if (!id) return unauthorized();
  const b = (await req.json().catch(() => null)) as Body | null;
  if (!b) return json({ error: "ungültige Anfrage" }, 400);
  let total = int(b.total, MAX), run = int(b.run, MAX), menu = int(b.menu, MAX);
  const sessions = int(b.sessions, 50);
  const last = (await sql`select extract(epoch from now() - last_ping)::int as s from players where id = ${id}`) as { s: number | null }[];
  const allowed = last[0]?.s == null ? MAX : Math.min(MAX, last[0].s + 120);
  const f = total > allowed ? allowed / total : 1;
  total = Math.round(total * f); run = Math.round(run * f); menu = Math.round(menu * f);
  const version = (typeof b.version === "string" ? b.version : "").slice(0, 32);
  await sql`
    insert into playtime (player_id, day, seconds, run_seconds, menu_seconds, sessions, version)
    values (${id}, (now() at time zone 'Europe/Berlin')::date::text, ${total}, ${run}, ${menu}, ${sessions}, ${version})
    on conflict (player_id, day) do update set
      seconds = playtime.seconds + excluded.seconds, run_seconds = playtime.run_seconds + excluded.run_seconds,
      menu_seconds = playtime.menu_seconds + excluded.menu_seconds, sessions = playtime.sessions + excluded.sessions,
      version = excluded.version, updated_at = now()`;
  const modes = (typeof b.modes === "string" ? b.modes : "").split(";").slice(0, 16);
  for (const m of modes) {
    const [k, v] = m.split("=");
    const mode = (k ?? "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 16);
    const sec = Math.round(int(v, MAX) * f);
    if (!mode || sec <= 0) continue;
    await sql`
      insert into playtime_modes (player_id, day, mode, seconds) values (${id}, (now() at time zone 'Europe/Berlin')::date::text, ${mode}, ${sec})
      on conflict (player_id, day, mode) do update set seconds = playtime_modes.seconds + excluded.seconds`;
  }
  await sql`update players set last_ping = now() where id = ${id}`;
  return json({ ok: true, counted: total });
});

/** Spielzeit als JSON: je Tag der letzten 30 Tage und je Spieler. */
export const GET = route(async () => {
  const days = await sql`select day, sum(seconds)::int as seconds, sum(run_seconds)::int as run, count(*)::int as players, sum(sessions)::int as sessions
    from playtime where day >= ((now() at time zone 'Europe/Berlin')::date - 29)::text group by day order by day`;
  const players = await sql`select p.name, sum(t.seconds)::int as seconds, sum(t.sessions)::int as sessions, max(t.updated_at) as last
    from playtime t join players p on p.id = t.player_id group by p.name order by seconds desc limit 200`;
  return json({ days, players });
});
