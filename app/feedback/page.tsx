import { feedbackRows, feedbackCounts, feedbackKeyOk, keyQuery, fmtTime, MODE_NAMES, type FbFilter } from "@/lib/dash";
import DoneButton from "./DoneButton";

export const dynamic = "force-dynamic";

/** Feedback aus dem Spiel (F9): Bildschirmfoto, Text und Spielstand – neueste zuerst. Reiter: offen, erledigt, alle. */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ key?: string; status?: string }> }) {
  const { key, status } = await searchParams;
  if (!feedbackKeyOk(key)) return <><h1>Feedback</h1><p className="muted">Geschützt – bitte mit <code>?key=…</code> öffnen.</p></>;
  const filter: FbFilter = status === "erledigt" || status === "alle" ? status : "offen";
  const [rows, cnt] = await Promise.all([feedbackRows(200, filter).catch(() => []), feedbackCounts().catch(() => ({ open: 0, done: 0 }))]);
  const tabs: [FbFilter, string, number][] = [["offen", "Offen", cnt.open], ["erledigt", "Erledigt", cnt.done], ["alle", "Alle", cnt.open + cnt.done]];
  return (
    <>
      <h1>Feedback</h1>
      <div className="tabs">{tabs.map(([f, name, n]) => <a key={f} className={f === filter ? "on" : ""} href={`/feedback?status=${f}${keyQuery(key)}`}>{name} ({n})</a>)}</div>
      {rows.length === 0 && <p className="muted">{cnt.open + cnt.done === 0 ? "Noch kein Feedback. Im Spiel mit F9 senden." : filter === "offen" ? "Alles erledigt." : "Noch nichts erledigt."}</p>}
      {rows.map(f => (
        <div key={f.id} id={`f${f.id}`} className={f.done_at ? "card fb done" : "card fb"}>
          {f.has_image
            ? <a href={`/api/feedback?img=${f.id}${keyQuery(key)}`} target="_blank"><img src={`/api/feedback?img=${f.id}${keyQuery(key)}`} alt="Bildschirmfoto" loading="lazy" /></a>
            : <div className="noimg">kein Bild</div>}
          <div>
            <div>
              <span className="tag">#{f.id}</span>
              <span className="tag">{f.name}</span>
              {f.mode && <span className="tag">{MODE_NAMES[f.mode] ?? f.mode}{f.wave ? ` · Welle ${f.wave}` : ""}</span>}
              {f.version && <span className="tag">v{f.version}</span>}
              {f.done_at && <span className="tag green">erledigt {fmtTime(f.done_at)}</span>}
              <span className="muted">{fmtTime(f.created_at)}</span>
            </div>
            <p>{f.text}</p>
            {f.state && <details><summary>Spielstand</summary><pre>{f.state}</pre></details>}
            <div className="act"><DoneButton id={Number(f.id)} done={!!f.done_at} apiKey={key} /></div>
          </div>
        </div>
      ))}
    </>
  );
}
