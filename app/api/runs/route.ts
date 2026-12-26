import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 3_000_000, INT = 2_000_000_000;
const int = (v: unknown, max = INT) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
const str = (v: unknown, max: number) => (typeof v === "string" ? v : "").slice(0, max);
const STATUS = ["laeuft", "gewonnen", "verloren", "abgebrochen"];

/** Block mit Lauf-Daten aus dem Spiel. Doppelt gesendete oder vertauschte Blöcke schaden nicht:
 *  Ereignisse hängen an (Lauf, Nummer), die Zahlen im Lauf steigen nur, ein Ende-Status bleibt stehen. */
export const POST = route(async (req: Request) => {
  const pid = playerFrom(req); if (!pid) return unauthorized();
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "zu groß" }, 413);
  let b: Record<string, unknown> | null = null;
  try { b = JSON.parse(raw); } catch { b = null; }
  const id = str(b?.runId, 40);
  if (!b || !/^[a-f0-9]{32}$/.test(id)) return json({ error: "ungültige Anfrage" }, 400);
  const seq = int(b.seq, 100000), status = STATUS.includes(str(b.status, 16)) ? str(b.status, 16) : "laeuft";
  const mode = str(b.mode, 24).toLowerCase().replace(/[^a-z]/g, "") || "unbekannt";
  const events = Array.isArray(b.events) ? b.events.slice(0, 5000) : [];
  const start = JSON.stringify(b.start && typeof b.start === "object" ? b.start : {});
  const rows = (await sql`
    insert into runs (id, player_id, mode, status, wave, kills, gold, bosses, lives, curse, perk, seconds, version, start, last_seq)
    values (${id}, ${pid}, ${mode}, ${status}, ${int(b.wave)}, ${int(b.kills)}, ${int(b.gold)}, ${int(b.bosses)}, ${int(b.lives)}, ${int(b.curse, 100)},
            ${str(b.perk, 32)}, ${int(b.seconds)}, ${str(b.version, 32)}, ${start}::jsonb, ${seq})
    on conflict (id) do update set
      status = case when runs.status = 'laeuft' then excluded.status else runs.status end,
      wave = greatest(runs.wave, excluded.wave), kills = greatest(runs.kills, excluded.kills), gold = greatest(runs.gold, excluded.gold),
      bosses = greatest(runs.bosses, excluded.bosses), seconds = greatest(runs.seconds, excluded.seconds),
      lives = case when excluded.last_seq >= runs.last_seq then excluded.lives else runs.lives end,
      last_seq = greatest(runs.last_seq, excluded.last_seq), updated_at = now()
    where runs.player_id = excluded.player_id
    returning id`) as { id: string }[];
  if (rows.length === 0) return json({ error: "Lauf gehört einem anderen Spieler" }, 400);
  if (events.length > 0)
    await sql`insert into run_events (run_id, seq, data) values (${id}, ${seq}, ${JSON.stringify(events)}::jsonb) on conflict (run_id, seq) do nothing`;
  return json({ ok: true });
});

/** Läufe als JSON: ohne id die letzten 200 (filterbar mit ?mode=…), mit ?id=… ein Lauf mit allen Ereignissen. */
export const GET = route(async (req: Request) => {
  const u = new URL(req.url), id = u.searchParams.get("id"), mode = u.searchParams.get("mode");
  if (id) {
    const r = (await sql`select r.*, p.name from runs r join players p on p.id = r.player_id where r.id = ${id}`) as Record<string, unknown>[];
    if (r.length === 0) return json({ error: "nicht gefunden" }, 404);
    const ev = (await sql`select data from run_events where run_id = ${id} order by seq`) as { data: unknown[] }[];
    const { player_id: _p, ...run } = r[0];
    return json({ run, events: ev.flatMap(x => x.data) });
  }
  return json(await sql`
    select r.id, p.name, r.mode, r.status, r.wave, r.kills, r.gold, r.bosses, r.lives, r.curse, r.perk, r.seconds, r.version, r.created_at, r.updated_at
    from runs r join players p on p.id = r.player_id where ${mode}::text is null or r.mode = ${mode} order by r.created_at desc limit 200`);
});
