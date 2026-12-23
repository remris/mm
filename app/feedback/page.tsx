import { feedbackRows, feedbackKeyOk, keyQuery, fmtTime } from "@/lib/dash";

export const dynamic = "force-dynamic";

/** Feedback aus dem Spiel (F9): Bildschirmfoto, Text und Spielstand – neueste zuerst. */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams;
  if (!feedbackKeyOk(key)) return <><h1>Feedback</h1><p className="muted">Geschützt – bitte mit <code>?key=…</code> öffnen.</p></>;
  const rows = await feedbackRows(200).catch(() => []);
  return (
    <>
      <h1>Feedback <span className="muted">({rows.length})</span></h1>
      {rows.length === 0 && <p className="muted">Noch kein Feedback. Im Spiel mit F9 senden.</p>}
      {rows.map(f => (
        <div key={f.id} id={`f${f.id}`} className="card fb">
          {f.has_image
            ? <a href={`/api/feedback?img=${f.id}${keyQuery(key)}`} target="_blank"><img src={`/api/feedback?img=${f.id}${keyQuery(key)}`} alt="Bildschirmfoto" loading="lazy" /></a>
            : <div className="noimg">kein Bild</div>}
          <div>
            <div>
              <span className="tag">#{f.id}</span>
              <span className="tag">{f.name}</span>
              {f.mode && <span className="tag">{f.mode}{f.wave ? ` · Welle ${f.wave}` : ""}</span>}
              {f.version && <span className="tag">v{f.version}</span>}
              <span className="muted">{fmtTime(f.created_at)}</span>
            </div>
            <p>{f.text}</p>
            {f.state && <details><summary>Spielstand</summary><pre>{f.state}</pre></details>}
          </div>
        </div>
      ))}
    </>
  );
}
