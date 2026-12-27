import { sql } from "@/lib/db";
import { fmtDur, fmtTime, MODE_NAMES, runStatus } from "@/lib/dash";

export const dynamic = "force-dynamic";
type Run = { id: string; name: string; mode: string; status: string; wave: number; kills: number; gold: number; curse: number; perk: string | null; seconds: number; version: string | null; deck: string | null; created_at: string; updated_at: string };
type Card = { card: string; plays: number; runs: number; wave: number };
type Tower = { tower: string; runs: number; n: number };
type Map = { level: number; hero: boolean; runs: number; done: number; wins: number; quit: number; players: number; lost_wave: number | null; leaks: string | null };
/** Kartennamen wie im Spiel (Meta.LevelNames), 6 je Region. */
const MAPS = [
  "Wiesenpfad", "Bachufer", "Mühlweg", "Hügelkuppe", "Grenzwacht", "Thron des Goblinkönigs",
  "Waldrand", "Moorsteg", "Nebelpfad", "Spinnenhain", "Hexenlichtung", "Hain des Ents",
  "Frostgrat", "Eisfeld", "Schneesturm", "Gletscherspalte", "Weiße Stille", "Drachenhorst",
  "Höhleneingang", "Kristallgrotte", "Echokammer", "Spiegelsee", "Herzkristall", "Herz des Kolosses",
  "Aschefeld", "Lavastrom", "Schlackehügel", "Feuerschlund", "Glutkrone", "Titanenschmiede",
  "Gräberfeld", "Knochenpfad", "Gruft", "Seelenbrücke", "Thron der Toten", "Gruft des Lich",
  "Anlegestelle", "Wrackstrand", "Nebelbucht", "Klippenpfad", "Leuchtturm", "Schlund des Kraken",
  "Moorrand", "Pilzhain", "Faulwasser", "Egelsumpf", "Hexenkreis", "Thron des Moorkönigs",
  "Sternentor", "Schwebende Brücke", "Runenhof", "Leere Halle", "Observatorium", "Herz der Zitadelle",
];
const num = (n: number) => Number(n).toLocaleString("de-DE");

/** Alle Läufe, dazu was über alle Läufe am meisten gespielt und gebaut wurde (filterbar nach Modus). */
export default async function Laeufe({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const mode = (await searchParams).mode ?? null;
  const runs = (await sql`
    select r.id, p.name, r.mode, r.status, r.wave, r.kills, r.gold, r.curse, r.perk, r.seconds, r.version, r.start->>'deckName' as deck, r.created_at, r.updated_at
    from runs r join players p on p.id = r.player_id where ${mode}::text is null or r.mode = ${mode}
    order by r.created_at desc limit 200`.catch(() => [])) as Run[];
  const modes = (await sql`select mode, count(*)::int as n from runs group by mode order by n desc`.catch(() => [])) as { mode: string; n: number }[];
  const cards = (await sql`
    select e->>'card' as card, count(*)::int as plays, count(distinct r.id)::int as runs, round(avg((e->>'w')::int))::int as wave
    from runs r join run_events x on x.run_id = r.id cross join lateral jsonb_array_elements(x.data) e
    where e->>'ev' in ('card_play', 'card_apply', 'card_focus') and (${mode}::text is null or r.mode = ${mode})
    group by 1 order by plays desc limit 40`.catch(() => [])) as Card[];
  const towers = (await sql`
    select tower, count(distinct id)::int as runs, count(*)::int as n from (
      select r.id, coalesce(e->>'result', e->>'tower') as tower
      from runs r join run_events x on x.run_id = r.id cross join lateral jsonb_array_elements(x.data) e
      where e->>'ev' in ('tower_build', 'merge') and (${mode}::text is null or r.mode = ${mode})) q
    where tower is not null group by tower order by n desc limit 40`.catch(() => [])) as Tower[];
  const decks = (await sql`
    select coalesce(r.start->>'deckName', '–') as deck, count(*)::int as runs, round(avg(r.wave))::int as wave, max(r.wave)::int as best, round(avg(r.curse), 1)::text as curse
    from runs r where r.wave > 0 and (${mode}::text is null or r.mode = ${mode}) group by 1 order by runs desc limit 20`.catch(() => [])) as { deck: string; runs: number; wave: number; best: number; curse: string }[];
  // Kampagne je Karte: Siegquote nur aus beendeten Läufen; Endlos-Fortsetzungen nach dem Sieg zählen nicht mit
  const maps = mode && mode !== "kampagne" ? [] : (await sql`
    with k as (
      select r.id, r.player_id, r.status, r.wave, r.lives, (r.start->>'campaign')::int as level, coalesce((r.start->>'heroic')::boolean, false) as hero
      from runs r where r.mode = 'kampagne' and (r.start->>'campaign')::int >= 0 and coalesce((r.start->>'weiter')::boolean, false) = false),
    l as (
      select k.level, k.hero, x.key as enemy, sum(x.value::int)::int as n
      from k join run_events ev on ev.run_id = k.id cross join lateral jsonb_array_elements(ev.data) e cross join lateral jsonb_each_text(e->'leaks') x
      where k.status = 'verloren' and e->>'ev' = 'end' and jsonb_typeof(e->'leaks') = 'object' group by 1, 2, 3),
    t as (select level, hero, string_agg(enemy, ', ' order by n desc) as leaks from (select *, row_number() over (partition by level, hero order by n desc) as rn from l) q where rn <= 3 group by 1, 2)
    select k.level, k.hero, count(*)::int as runs, count(*) filter (where k.status in ('gewonnen', 'verloren'))::int as done,
      count(*) filter (where k.status = 'gewonnen')::int as wins, count(*) filter (where k.status = 'abgebrochen')::int as quit, count(distinct k.player_id)::int as players,
      (mode() within group (order by k.wave) filter (where k.status = 'verloren'))::int as lost_wave, max(t.leaks) as leaks
    from k left join t on t.level = k.level and t.hero = k.hero group by 1, 2 order by 1, 2`.catch(() => [])) as Map[];
  return (
    <>
      <h1>Läufe</h1>
      <p><a className="tag" href="/laeufe">Alle</a>{modes.map(m => <a key={m.mode} className="tag" href={`/laeufe?mode=${m.mode}`}>{MODE_NAMES[m.mode] ?? m.mode} ({m.n})</a>)}</p>
      {runs.length === 0 ? <p className="muted">Noch keine Daten – das Spiel legt einen Lauf beim Start an und meldet dann alle 5 Minuten.</p> :
        <table><thead><tr><th>Start</th><th>Spieler</th><th>Modus</th><th>Ergebnis</th><th>Welle</th><th>Fluch</th><th>Kills</th><th>Glimmer verdient</th><th>Magier</th><th>Deck</th><th>Dauer</th><th>Version</th></tr></thead>
          <tbody>{runs.map(r => (
            <tr key={r.id}><td><a href={`/laeufe/${r.id}`}>{fmtTime(r.created_at)}</a></td><td>{r.name}</td><td>{MODE_NAMES[r.mode] ?? r.mode}</td><td>{runStatus(r.status, r.updated_at)}</td>
              <td>{r.wave}</td><td>{r.curse}</td><td>{num(r.kills)}</td><td>{num(r.gold)}</td><td>{r.perk || "–"}</td><td>{r.deck ?? "–"}</td><td>{fmtDur(r.seconds)}</td><td className="muted">{r.version ?? "–"}</td></tr>))}</tbody></table>}
      {maps.length > 0 && <>
        <h2>Kampagne je Karte</h2>
        <p className="muted">Siegquote ohne abgebrochene Läufe. Rot: unter 40 %, Gold: über 90 % (jeweils ab 5 beendeten Läufen).</p>
        <table><thead><tr><th>Karte</th><th>Versuche</th><th>Spieler</th><th>Siege</th><th>Siegquote</th><th>abgebrochen</th><th>häufigste Niederlage</th><th>kam meist durch</th></tr></thead>
          <tbody>{maps.map(m => { const q = m.done > 0 ? Math.round(100 * m.wins / m.done) : null; return (
            <tr key={`${m.level}${m.hero}`}><td>{Math.floor(m.level / 6) + 1}-{m.level % 6 + 1} {MAPS[m.level] ?? ""}{m.hero ? " (Held)" : ""}</td><td>{m.runs}</td><td>{m.players}</td><td>{m.wins}</td>
              <td style={q !== null && m.done >= 5 ? { color: q < 40 ? "#e07060" : q > 90 ? "#e8c860" : undefined } : undefined}>{q === null ? "–" : `${q} %`}</td><td>{m.quit}</td>
              <td>{m.lost_wave ? `Welle ${m.lost_wave}` : "–"}</td><td>{m.leaks ?? "–"}</td></tr>); })}</tbody></table></>}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", marginTop: 8 }}>
        <div><h2>Decks</h2>
          <table><thead><tr><th>Deck</th><th>Läufe</th><th>Ø Welle</th><th>beste Welle</th><th>Ø Fluch</th></tr></thead>
            <tbody>{decks.map(d => <tr key={d.deck}><td>{d.deck}</td><td>{d.runs}</td><td>{d.wave}</td><td>{d.best}</td><td>{d.curse}</td></tr>)}</tbody></table></div>
        <div><h2>Meistgespielte Karten</h2>
          <table><thead><tr><th>Karte</th><th>gespielt</th><th>in Läufen</th><th>Ø je Lauf</th><th>Ø Welle</th></tr></thead>
            <tbody>{cards.map(c => <tr key={c.card}><td>{c.card}</td><td>{c.plays}</td><td>{c.runs}</td><td>{(c.plays / Math.max(1, c.runs)).toFixed(1).replace(".", ",")}</td><td>{c.wave}</td></tr>)}</tbody></table></div>
        <div><h2>Meistgebaute Türme</h2>
          <table><thead><tr><th>Turm</th><th>gebaut / gemergt</th><th>in Läufen</th></tr></thead>
            <tbody>{towers.map(t => <tr key={t.tower}><td>{t.tower}</td><td>{t.n}</td><td>{t.runs}</td></tr>)}</tbody></table></div>
      </div>
    </>
  );
}
