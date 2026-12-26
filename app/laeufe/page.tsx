import { sql } from "@/lib/db";
import { fmtDur, fmtTime, MODE_NAMES, runStatus } from "@/lib/dash";

export const dynamic = "force-dynamic";
type Run = { id: string; name: string; mode: string; status: string; wave: number; kills: number; gold: number; curse: number; perk: string | null; seconds: number; version: string | null; deck: string | null; created_at: string; updated_at: string };
type Card = { card: string; plays: number; runs: number; wave: number };
type Tower = { tower: string; runs: number; n: number };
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
  return (
    <>
      <h1>Läufe</h1>
      <p><a className="tag" href="/laeufe">Alle</a>{modes.map(m => <a key={m.mode} className="tag" href={`/laeufe?mode=${m.mode}`}>{MODE_NAMES[m.mode] ?? m.mode} ({m.n})</a>)}</p>
      {runs.length === 0 ? <p className="muted">Noch keine Daten – das Spiel legt einen Lauf beim Start an und meldet dann alle 5 Minuten.</p> :
        <table><thead><tr><th>Start</th><th>Spieler</th><th>Modus</th><th>Ergebnis</th><th>Welle</th><th>Fluch</th><th>Kills</th><th>Glimmer verdient</th><th>Magier</th><th>Deck</th><th>Dauer</th><th>Version</th></tr></thead>
          <tbody>{runs.map(r => (
            <tr key={r.id}><td><a href={`/laeufe/${r.id}`}>{fmtTime(r.created_at)}</a></td><td>{r.name}</td><td>{MODE_NAMES[r.mode] ?? r.mode}</td><td>{runStatus(r.status, r.updated_at)}</td>
              <td>{r.wave}</td><td>{r.curse}</td><td>{num(r.kills)}</td><td>{num(r.gold)}</td><td>{r.perk || "–"}</td><td>{r.deck ?? "–"}</td><td>{fmtDur(r.seconds)}</td><td className="muted">{r.version ?? "–"}</td></tr>))}</tbody></table>}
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
