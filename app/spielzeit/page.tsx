import { sql } from "@/lib/db";
import { fmtDur, fmtTime, playStats } from "@/lib/dash";

export const dynamic = "force-dynamic";

const MODE_NAMES: Record<string, string> = {
  endlos: "Endlos", kampagne: "Kampagne", duell: "Duell", hexfestung: "Hexfestung", daily: "Tägliche Herausforderung",
  weekly: "Wochen-Endlos", gauntlet: "Spießrutenlauf", expedition: "Expedition", tutorial: "Tutorial",
};

/** Spielzeit: letzte 30 Tage als Balken (Lauf/Menü), Aufteilung nach Modus und je Spieler. */
export default async function Spielzeit() {
  const pt = await playStats();
  const days = (await sql`
    select d::date::text as day, coalesce(sum(t.run_seconds), 0)::int as run, coalesce(sum(t.menu_seconds), 0)::int as menu,
           coalesce(sum(t.seconds), 0)::int as total, count(t.player_id)::int as players
    from generate_series((now() at time zone 'Europe/Berlin')::date - 29, (now() at time zone 'Europe/Berlin')::date, interval '1 day') d
    left join playtime t on t.day = d::date::text
    group by d order by d`.catch(() => [])) as { day: string; run: number; menu: number; total: number; players: number }[];
  const modes = (await sql`select mode, sum(seconds)::int as seconds from playtime_modes group by mode order by seconds desc`.catch(() => [])) as { mode: string; seconds: number }[];
  const players = (await sql`
    select p.name, sum(t.seconds)::int as total, sum(t.run_seconds)::int as run, sum(t.sessions)::int as sessions,
           coalesce(sum(t.seconds) filter (where t.day >= ((now() at time zone 'Europe/Berlin')::date - 6)::text), 0)::int as week,
           max(t.updated_at) as last, max(t.version) as version
    from playtime t join players p on p.id = t.player_id
    group by p.id, p.name order by total desc limit 200`.catch(() => [])) as { name: string; total: number; run: number; sessions: number; week: number; last: string; version: string | null }[];
  const maxDay = Math.max(1, ...days.map(d => d.total));
  const maxMode = Math.max(1, ...modes.map(m => m.seconds));
  return (
    <>
      <h1>Spielzeit</h1>
      <div className="grid">
        <div className="card stat"><b>{fmtDur(pt.today)}</b><span>heute · {pt.players_today} Spieler</span></div>
        <div className="card stat"><b>{fmtDur(pt.week)}</b><span>letzte 7 Tage</span></div>
        <div className="card stat"><b>{fmtDur(pt.total)}</b><span>insgesamt</span></div>
        <div className="card stat"><b>{fmtDur(pt.avgSession)}</b><span>Ø Sitzung</span></div>
      </div>

      <h2>Letzte 30 Tage <span className="muted">· gelb: im Lauf, lila: im Menü</span></h2>
      <div className="bars">
        {days.map(d => (
          <div key={d.day} className="col" title={`${d.day}: ${fmtDur(d.total)} (Lauf ${fmtDur(d.run)}, Menü ${fmtDur(d.menu)}) · ${d.players} Spieler`}>
            <div className="run" style={{ height: `${(d.run / maxDay) * 150}px` }} />
            <div className="menu" style={{ height: `${(d.menu / maxDay) * 150}px` }} />
            <div className="lbl">{d.day.slice(8)}</div>
          </div>
        ))}
      </div>

      <h2>Nach Modus</h2>
      {modes.length === 0 ? <p className="muted">Noch keine Daten.</p> :
        <table><tbody>{modes.map(m => (
          <tr key={m.mode}><td style={{ width: 200 }}>{MODE_NAMES[m.mode] ?? m.mode}</td><td style={{ width: 110 }}>{fmtDur(m.seconds)}</td>
            <td><div className="hbar" style={{ width: `${(m.seconds / maxMode) * 100}%` }} /></td></tr>))}</tbody></table>}

      <h2>Je Spieler</h2>
      {players.length === 0 ? <p className="muted">Noch keine Daten – das Spiel meldet nach 1 Minute und dann alle 5 Minuten.</p> :
        <table><thead><tr><th>Spieler</th><th>Gesamt</th><th>davon im Lauf</th><th>7 Tage</th><th>Sitzungen</th><th>Ø Sitzung</th><th>Version</th><th>zuletzt</th></tr></thead>
          <tbody>{players.map((r, i) => (
            <tr key={i}><td>{r.name}</td><td>{fmtDur(r.total)}</td><td>{fmtDur(r.run)}</td><td>{fmtDur(r.week)}</td><td>{r.sessions}</td>
              <td>{fmtDur(r.sessions > 0 ? r.total / r.sessions : 0)}</td><td className="muted">{r.version ?? "–"}</td><td className="muted">{fmtTime(r.last)}</td></tr>))}</tbody></table>}
    </>
  );
}
