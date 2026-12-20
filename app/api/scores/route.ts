import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODES = ["endless", "daily", "weekly", "gauntlet", "hexfestung"] as const;   // hexfestung: Mini-Karte, endlos   // weekly: Wochen-Endlos · gauntlet: Spießrutenlauf (wave = Siege)
type Mode = typeof MODES[number];

/** Punkte wie im Spiel (Meta.Score): Welle×150 + Welle²×5 + Kills×3 + Glimmer + Bosse×500, mal Fluch-Faktor. */
function score(wave: number, kills: number, gold: number, bosses: number, curse: number): number {
  return Math.round((wave * 150 + wave * wave * 5 + kills * 3 + gold + bosses * 500) * (1 + 0.15 * Math.max(0, curse)));
}
const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === "number" ? Math.floor(v) : NaN;
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[^\p{L}\p{N} _\-.:]/gu, "").slice(0, max) : "");

/** Tagesschlüssel der Täglichen Herausforderung („tag-JJJJMMTT“): heute oder gestern (Zeitzonen) zulassen. */
function dayOk(day: string): boolean {
  const m = /^tag-(\d{8})$/.exec(day); if (!m) return false;
  const now = Date.now();
  for (const off of [-1, 0, 1]) {
    const d = new Date(now + off * 86400000), k = d.toISOString().slice(0, 10).replace(/-/g, "");
    if (k === m[1]) return true;
  }
  return false;
}

/** Wochenschlüssel „woche-JJJJWW“ (ISO-Woche): diese oder letzte Woche. */
function isoWeekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(), w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `woche-${y}${String(w).padStart(2, "0")}`;
}
function weekOk(k: string): boolean { const n = Date.now(); return k === isoWeekKey(new Date(n)) || k === isoWeekKey(new Date(n - 7 * 86400000)); }

/** Bestwert je Spieler UND Magier (wer mit 5 Magiern spielt, steht 5-mal drin), Top 100 – dazu der eigene beste Platz.
 *  alt: nur ein Eintrag je Spieler (distinct on player_id), Top 50. Spießrutenlauf bleibt je Spieler. */
async function board(mode: Mode, day: string, me: string | null) {
  const perMage = mode !== "gauntlet";
  const rows = (perMage ? await sql`
    select b.player_id, p.name, b.score, b.wave, b.kills, b.curse, b.perk, b.created_at
    from (select distinct on (player_id, coalesce(perk, '')) * from scores where mode = ${mode} and day = ${day}
          order by player_id, coalesce(perk, ''), score desc, created_at asc) b
    join players p on p.id = b.player_id
    order by b.score desc, b.created_at asc limit 100` : await sql`
    select b.player_id, p.name, b.score, b.wave, b.kills, b.curse, b.perk, b.created_at
    from (select distinct on (player_id) * from scores where mode = ${mode} and day = ${day}
          order by player_id, score desc, created_at asc) b
    join players p on p.id = b.player_id
    order by b.score desc, b.created_at asc limit 50`) as any[];
  let mine: { place: number; score: number } | null = null;
  if (me) {
    const best = (await sql`select max(score) as s from scores where mode = ${mode} and day = ${day} and player_id = ${me}`) as any[];
    const s = best[0]?.s;
    if (s != null) {
      const above = (perMage
        ? await sql`select count(*)::int as n from (select player_id, coalesce(perk, '') as k, max(score) as s from scores where mode = ${mode} and day = ${day} group by player_id, coalesce(perk, '')) t where t.s > ${s}`
        : await sql`select count(*)::int as n from (select player_id, max(score) as s from scores where mode = ${mode} and day = ${day} group by player_id) t where t.s > ${s}`) as any[];
      mine = { place: (above[0]?.n ?? 0) + 1, score: s };
    }
  }
  return {
    rows: rows.map((r, i) => ({
      place: i + 1, name: r.name, score: r.score, wave: r.wave, kills: r.kills, curse: r.curse, perk: r.perk ?? "none",
      date: new Date(r.created_at).toISOString().slice(0, 10), me: r.player_id === me,
    })),
    mePlace: mine?.place ?? 0, meScore: mine?.score ?? 0,
  };
}

/** GET /api/scores?mode=endless|daily|hexfestung&day=tag-JJJJMMTT */
export const GET = route(async (req: Request) => {
  const u = new URL(req.url);
  const mode = (MODES as readonly string[]).includes(u.searchParams.get("mode") ?? "") ? (u.searchParams.get("mode") as Mode) : "endless";
  const day = mode === "daily" || mode === "weekly" ? str(u.searchParams.get("day"), 16) : "";
  let me: string | null = null; try { me = playerFrom(req); } catch { me = null; }
  return json(await board(mode, day, me));
});

/** POST /api/scores – Runde eintragen. Punkte rechnet der Server selbst aus den Werten nach. */
export const POST = route(async (req: Request) => {
  const me = playerFrom(req); if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const mode = (MODES as readonly string[]).includes(b.mode) ? (b.mode as Mode) : null;
  if (!mode) return json({ error: "mode ungültig" }, 400);
  const day = mode === "daily" || mode === "weekly" ? str(b.day, 16) : "";
  if (mode === "daily" && !dayOk(day)) return json({ error: "Tag ungültig" }, 400);
  if (mode === "weekly" && !weekOk(day)) return json({ error: "Woche ungültig" }, 400);
  const wave = int(b.wave, 1, 2000), curse = int(b.curse, 0, 20);
  if (wave == null || curse == null) return json({ error: "Werte ungültig" }, 400);
  // grobe Plausibilität: keine absurden Werte im Verhältnis zur Welle
  // alt: kills ≤ Welle×400, Glimmer ≤ Welle×6000, Bosse ≤ Welle/5+3 – lange Endlos-Runs (Zinsen, Gold-Türme, Mehrfach-Bosse) fielen da raus
  const kills = int(b.kills, 0, wave * 5000), gold = int(b.gold, 0, Math.min(2e9, wave * 500000)), bosses = int(b.bosses, 0, wave * 3 + 10);
  if (kills == null || gold == null || bosses == null) return json({ error: `Werte unplausibel (kills ${b.kills}, gold ${b.gold}, bosses ${b.bosses}, wave ${wave})` }, 400);
  // höchstens eine Runde je 30 Sekunden
  const last = (await sql`select created_at from scores where player_id = ${me} and mode = ${mode} order by created_at desc limit 1`) as any[];   // je Modus (alt: über alle Modi)
  if (last[0] && Date.now() - new Date(last[0].created_at).getTime() < 30000) return json({ error: "zu schnell" }, 429);
  const sc = Math.min(2_000_000_000, score(wave, kills, gold, bosses, curse));   // integer-Spalte nicht überlaufen lassen
  await sql`insert into scores (player_id, mode, day, score, wave, kills, gold, bosses, curse, seed, perk, version)
            values (${me}, ${mode}, ${day}, ${sc}, ${wave}, ${kills}, ${gold}, ${bosses}, ${curse}, ${str(b.seed, 24)}, ${str(b.perk, 24)}, ${str(b.version, 16)})`;
  // Platz und Bestwert für genau diesen Magier (Bestenliste führt je Spieler und Magier)
  const perk = str(b.perk, 24);
  if (mode !== "gauntlet") {
    const bp = (await sql`select max(score) as s from scores where mode = ${mode} and day = ${day} and player_id = ${me} and coalesce(perk, '') = ${perk}`) as any[];
    const best = bp[0]?.s ?? sc;
    const above = (await sql`select count(*)::int as n from (select player_id, coalesce(perk, '') as k, max(score) as s from scores where mode = ${mode} and day = ${day} group by player_id, coalesce(perk, '')) t where t.s > ${best}`) as any[];
    return json({ score: sc, place: (above[0]?.n ?? 0) + 1, best });
  }
  const bd = await board(mode, day, me);
  return json({ score: sc, place: bd.mePlace, best: bd.meScore });
});
