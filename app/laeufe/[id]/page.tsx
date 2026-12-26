import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { fmtDur, fmtTime, MODE_NAMES, runStatus } from "@/lib/dash";

export const dynamic = "force-dynamic";
type Ev = { ev: string; t: number; w: number; card?: string; relic?: string; pick?: string; free?: boolean; lives?: number; gold?: number; earned?: number; kills?: number; bought?: number; cards?: number; portals?: number; towers?: Record<string, [number, number, number, number]> };
const num = (n: number | undefined) => (n == null ? "–" : Number(n).toLocaleString("de-DE"));

/** Ein Lauf: Eckdaten, Karten, Türme am Ende und der Verlauf je Welle. */
export default async function Lauf({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = (await sql`select r.*, p.name from runs r join players p on p.id = r.player_id where r.id = ${id}`) as any[];
  if (rows.length === 0) notFound();
  const r = rows[0], start = r.start ?? {};
  const ev = ((await sql`select data from run_events where run_id = ${id} order by seq`) as { data: Ev[] }[]).flatMap(x => x.data);
  const waves = ev.filter(e => e.ev === "wave" || e.ev === "end");
  const last = waves[waves.length - 1];
  const cards = new Map<string, { n: number; w: number[] }>();
  for (const e of ev) if ((e.ev === "card_play" || e.ev === "card_apply" || e.ev === "card_focus") && e.card) { const c = cards.get(e.card) ?? { n: 0, w: [] }; c.n++; c.w.push(e.w); cards.set(e.card, c); }
  const relics = ev.filter(e => e.ev === "relic_take" && e.relic);
  const towers = Object.entries(last?.towers ?? {}).sort((a, b) => b[1][1] - a[1][1]);
  const total = towers.reduce((s, t) => s + t[1][1], 0) || 1;
  return (
    <>
      <h1>{r.name} · {MODE_NAMES[r.mode] ?? r.mode} · Welle {r.wave}</h1>
      <p className="muted">{fmtTime(r.created_at)} · {runStatus(r.status, r.updated_at)} · {fmtDur(r.seconds)} · Version {r.version || "–"} · Seed {start.seed || "–"} · <a href={`/api/runs?id=${id}`}>alle Daten als JSON</a></p>
      <div className="grid">
        <div className="card stat"><b>{num(r.kills)}</b><span>Kills</span></div>
        <div className="card stat"><b>{num(r.gold)}</b><span>Glimmer verdient</span></div>
        <div className="card stat"><b>{r.curse}</b><span>Fluchstufe</span></div>
        <div className="card stat"><b>{num(last?.cards)}</b><span>Sofortkarten gespielt ({num(last?.bought)} Karten gekauft)</span></div>
        <div className="card stat"><b>{r.perk || "–"}</b><span>Magier</span></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", marginTop: 8 }}>
        <div><h2>Karten</h2>
          <table><thead><tr><th>Karte</th><th>Anzahl</th><th>Wellen</th></tr></thead><tbody>{[...cards].sort((a, b) => b[1].n - a[1].n).map(([k, c]) => <tr key={k}><td>{k}</td><td>{c.n}</td><td className="muted">{c.w.join(", ")}</td></tr>)}</tbody></table></div>
        <div><h2>Türme am Ende</h2>
          <table><thead><tr><th>Turm : Stufe</th><th>Anzahl</th><th>Schaden</th><th>Anteil</th><th>Kills</th><th>max. Lv</th></tr></thead><tbody>{towers.map(([k, t]) => <tr key={k}><td>{k}</td><td>{t[0]}</td><td>{num(t[1])}</td><td>{Math.round((t[1] / total) * 100)} %</td><td>{num(t[2])}</td><td>{t[3]}</td></tr>)}</tbody></table></div>
      </div>
      <h2>Relikte</h2><p>{relics.length === 0 ? <span className="muted">keine</span> : relics.map((e, i) => <span key={i} className="tag">{e.relic} (Welle {e.w})</span>)}</p>
      <h2>Deck beim Start <span className="muted">· {start.deckName ?? ""} · {(start.deck ?? []).length} Karten, davon {start.deckInstant ?? "?"} Sofort{start.deckTiers ? ` · Common ${start.deckTiers[0]}, Rare ${start.deckTiers[1]}, Epic ${start.deckTiers[2]}, Legendary ${start.deckTiers[3]}` : ""} · ★ = aufgewertet, Zahl = im Lauf gespielt</span></h2>
      <p>{(start.deck ?? []).map((c: string, i: number) => <span key={i} className="tag">{c}{(start.cardUps ?? []).includes(c) ? " ★" : ""} · {cards.get(c)?.n ?? 0}×</span>)}</p>
      <h2>Verlauf je Welle</h2>
      <table><thead><tr><th>Welle</th><th>Zeit</th><th>Leben</th><th>Glimmer</th><th>verdient</th><th>Kills</th><th>Karten</th><th>gekauft</th><th>Portale</th></tr></thead>
        <tbody>{waves.map((e, i) => <tr key={i}><td>{e.ev === "end" ? "Ende" : e.w}</td><td>{fmtDur(e.t)}</td><td>{e.lives}</td><td>{num(e.gold)}</td><td>{num(e.earned)}</td><td>{num(e.kills)}</td><td>{e.cards}</td><td>{e.bought}</td><td>{e.portals}</td></tr>)}</tbody></table>
    </>
  );
}
