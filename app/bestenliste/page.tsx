import { sql } from "@/lib/db";
import { rank } from "@/lib/elo";
import { fmtTime } from "@/lib/dash";

export const dynamic = "force-dynamic";

const MODES: [string, string][] = [["endless", "Expedition"], ["hexfestung", "Hexfestung"], ["gauntlet", "Spießrutenlauf"], ["daily", "Tägliche Herausforderung (heute)"], ["weekly", "Wochen-Expedition (diese Woche)"]];

/** Alle Bestenlisten als Tabellen: Duell-Elo und der Bestwert je Spieler in jedem Modus. */
export default async function Bestenliste() {
  const elo = (await sql`select name, elo, games, wins from players where elo is not null and games > 0 order by elo desc, games desc limit 100`.catch(() => [])) as { name: string; elo: number; games: number; wins: number }[];
  const boards = await Promise.all(MODES.map(async ([m]) => {
    // Tages-/Wochenlisten: der neueste Tag, für den es Einträge gibt
    const rows = (await sql`
      with d as (select coalesce(max(day), '') as day from scores where mode = ${m})
      select p.name, b.score, b.wave, b.kills, b.perk, b.created_at, b.day
      from (select distinct on (player_id) scores.* from scores, d where mode = ${m} and scores.day = d.day
            order by player_id, score desc, created_at asc) b
      join players p on p.id = b.player_id
      order by b.score desc limit 50`.catch(() => [])) as { name: string; score: number; wave: number; kills: number; perk: string | null; created_at: string; day: string }[];
    return rows;
  }));
  return (
    <>
      <h1>Bestenlisten</h1>
      <h2>Duell-Wertung</h2>
      {elo.length === 0 ? <p className="muted">Noch keine Duelle.</p> :
        <table><thead><tr><th>#</th><th>Spieler</th><th>Elo</th><th>Rang</th><th>Siege / Spiele</th></tr></thead>
          <tbody>{elo.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{r.elo}</td><td>{rank(r.elo)}</td><td>{r.wins} / {r.games}</td></tr>)}</tbody></table>}
      {MODES.map(([m, label], k) => (
        <div key={m}>
          <h2>{label}{boards[k][0]?.day ? <span className="muted"> · {boards[k][0].day}</span> : null}</h2>
          {boards[k].length === 0 ? <p className="muted">Noch keine Einträge.</p> :
            <table><thead><tr><th>#</th><th>Spieler</th><th>Punkte</th><th>{m === "gauntlet" ? "Siege" : "Welle"}</th><th>Kills</th><th>Magier</th><th>Datum</th></tr></thead>
              <tbody>{boards[k].map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{Number(r.score).toLocaleString("de-DE")}</td><td>{r.wave}</td><td>{Number(r.kills).toLocaleString("de-DE")}</td><td>{r.perk ?? "–"}</td><td className="muted">{fmtTime(r.created_at)}</td></tr>)}</tbody></table>}
        </div>
      ))}
    </>
  );
}
