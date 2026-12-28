import { sql } from "@/lib/db";
import { rank } from "@/lib/elo";
import { stats, feedbackRows, feedbackKeyOk, fmtTime, playStats, fmtDur } from "@/lib/dash";

export const dynamic = "force-dynamic";

/** Übersicht: Kennzahlen, neuestes Feedback, Top-Spieler und alle Schnittstellen auf einen Blick. */
export default async function Home() {
  const s = await stats(); const pt = await playStats();
  const fbOpen = feedbackKeyOk(undefined);
  const fb = fbOpen ? await feedbackRows(4, "offen").catch(() => []) : [];
  const elo = (await sql`select name, elo, games, wins from players where elo is not null and games > 0 order by elo desc limit 10`.catch(() => [])) as { name: string; elo: number; games: number; wins: number }[];
  const endless = (await sql`
    select p.name, max(s.score) as score, max(s.wave) as wave from scores s join players p on p.id = s.player_id
    where s.mode = 'endless' group by p.name order by score desc limit 10`.catch(() => [])) as { name: string; score: number; wave: number }[];
  return (
    <>
      <h1>Übersicht</h1>
      <div className="grid">
        <div className="card stat"><b>{s.players}</b><span>Spieler</span></div>
        <div className="card stat"><b>{s.today}</b><span>aktiv in 24 h (Runden gemeldet)</span></div>
        <div className="card stat"><b>{s.duels}</b><span>gewertete Duelle</span></div>
        <div className="card stat"><b>{s.scores}</b><span>gemeldete Runden</span></div>
        <div className="card stat"><b>{s.feedback}</b><span>offenes Feedback</span></div>
      </div>

      <h2>Spielzeit <a className="muted" href="/spielzeit">· Details</a></h2>
      <div className="grid">
        <div className="card stat"><b>{fmtDur(pt.today)}</b><span>heute · {pt.players_today} Spieler</span></div>
        <div className="card stat"><b>{fmtDur(pt.week)}</b><span>letzte 7 Tage</span></div>
        <div className="card stat"><b>{fmtDur(pt.total)}</b><span>insgesamt</span></div>
        <div className="card stat"><b>{fmtDur(pt.avgSession)}</b><span>Ø Sitzung ({pt.sessions} Sitzungen)</span></div>
      </div>

      <h2>Offenes Feedback {fbOpen && <a className="muted" href="/feedback">· alle ansehen</a>}</h2>
      {!fbOpen ? <p className="muted">Geschützt – <a href="/feedback">Feedback-Seite</a> mit <code>?key=…</code> öffnen.</p>
        : fb.length === 0 ? <p className="muted">Nichts offen.</p>
        : <div className="grid">{fb.map(f => (
            <a key={f.id} className="card" href={`/feedback#f${f.id}`}>
              {f.has_image && <img src={`/api/feedback?img=${f.id}`} alt="" style={{ width: "100%", borderRadius: 6, marginBottom: 8 }} />}
              <div style={{ color: "#fff" }}>{f.text.length > 140 ? f.text.slice(0, 140) + " …" : f.text}</div>
              <div className="muted">{f.name} · {fmtTime(f.created_at)}</div>
            </a>))}</div>}

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", marginTop: 8 }}>
        <div>
          <h2>Duell-Wertung (Top 10)</h2>
          <table><thead><tr><th>#</th><th>Spieler</th><th>Elo</th><th>Rang</th><th>Siege</th></tr></thead>
            <tbody>{elo.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{r.elo}</td><td>{rank(r.elo)}</td><td>{r.wins}/{r.games}</td></tr>)}</tbody></table>
        </div>
        <div>
          <h2>Expedition (Top 10)</h2>
          <table><thead><tr><th>#</th><th>Spieler</th><th>Punkte</th><th>Welle</th></tr></thead>
            <tbody>{endless.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{Number(r.score).toLocaleString("de-DE")}</td><td>{r.wave}</td></tr>)}</tbody></table>
        </div>
      </div>

      <h2>Links</h2>
      <div className="card">
        <ul className="links">
          <li><a href="/feedback">/feedback</a> – Feedback mit Bildschirmfotos und Spielstand, als erledigt markierbar</li>
          <li><a href="/laeufe">/laeufe</a> – alle Läufe mit Karten, Türmen und Verlauf je Welle; als JSON: <a href="/api/runs">/api/runs</a>, einzeln <code>/api/runs?id=…</code></li>
          <li><a href="/spielzeit">/spielzeit</a> – Spielzeit je Tag, Spieler und Modus</li>
          <li><a href="/bestenliste">/bestenliste</a> – alle Bestenlisten als Tabellen</li>
          <li><a href="/api/leaderboard">/api/leaderboard</a> – Duell-Wertung (JSON, Top 100)</li>
          <li><a href="/api/scores?mode=endless">/api/scores?mode=endless</a> – Expeditions-Bestenliste (JSON); weitere Modi: <a href="/api/scores?mode=hexfestung">hexfestung</a>, <a href="/api/scores?mode=gauntlet">gauntlet</a>, daily/weekly mit <code>&amp;day=…</code></li>
          <li><a href="/api/playtime">/api/playtime</a> – Spielzeit (JSON)</li>
          <li><a href="/api/feedback">/api/feedback</a> – Feedback (JSON), nur offene: <a href="/api/feedback?open=1">?open=1</a>, Bild: <code>/api/feedback?img=&lt;id&gt;</code></li>
          <li className="muted">Nur für das Spiel (mit Anmeldung): /api/auth/steam, /api/auth/dev, /api/me, /api/match/create, /api/match/report, /api/match/ai, /api/ghost, POST /api/playtime</li>
        </ul>
      </div>
    </>
  );
}
