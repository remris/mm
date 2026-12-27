"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Knopf „Erledigt“ / „Wieder öffnen“ an einem Feedback-Eintrag. */
export default function DoneButton({ id, done, apiKey }: { id: number; done: boolean; apiKey?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  async function toggle() {
    setBusy(true); setErr("");
    try {
      const r = await fetch(`/api/feedback${apiKey ? `?key=${encodeURIComponent(apiKey)}` : ""}`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, done: !done }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Fehler ${r.status}`);
      start(() => router.refresh());
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }
  return (
    <>
      <button className={done ? "btn" : "btn ok"} onClick={toggle} disabled={busy || pending}>
        {busy || pending ? "…" : done ? "Wieder öffnen" : "✓ Erledigt"}
      </button>
      {err && <span className="err"> {err}</span>}
    </>
  );
}
