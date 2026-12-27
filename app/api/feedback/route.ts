import { route, json, playerFrom, unauthorized } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE = 2_000_000;   // Base64-Zeichen (≈ 1,5 MB JPG)
const PER_DAY = 30;            // Feedbacks je Spieler und Tag

type Body = { text?: unknown; state?: unknown; mode?: unknown; wave?: unknown; version?: unknown; image?: unknown };
const str = (v: unknown, max: number) => (typeof v === "string" ? v : "").slice(0, max);

/** Feedback aus dem Spiel (F9) speichern. */
export const POST = route(async (req: Request) => {
  const id = playerFrom(req); if (!id) return unauthorized();
  const b = (await req.json().catch(() => null)) as Body | null;
  if (!b) return json({ error: "ungültige Anfrage" }, 400);
  const text = str(b.text, 2000).trim();
  if (!text) return json({ error: "leer" }, 400);
  const cnt = (await sql`select count(*)::int as n from feedback where player_id = ${id} and created_at > now() - interval '1 day'`) as { n: number }[];
  if ((cnt[0]?.n ?? 0) >= PER_DAY) return json({ error: "heute schon genug Feedback" }, 429);
  const img = typeof b.image === "string" && b.image.length > 0 && b.image.length <= MAX_IMAGE ? b.image : null;
  const rows = (await sql`
    insert into feedback (player_id, text, state, mode, wave, version, image)
    values (${id}, ${text}, ${str(b.state, 8000)}, ${str(b.mode, 32)}, ${Number(b.wave) || 0}, ${str(b.version, 32)}, ${img})
    returning id`) as { id: number }[];
  return json({ ok: true, id: rows[0]?.id });
});

/** Als erledigt markieren oder wieder öffnen: { id, done }. Gleicher Zugriff wie beim Lesen (FEEDBACK_KEY, falls gesetzt). */
export const PATCH = route(async (req: Request) => {
  const key = process.env.FEEDBACK_KEY;
  if (key && new URL(req.url).searchParams.get("key") !== key) return json({ error: "kein Zugriff" }, 403);
  const b = (await req.json().catch(() => null)) as { id?: unknown; done?: unknown } | null;
  const id = Number(b?.id);
  if (!b || !Number.isSafeInteger(id) || id <= 0 || typeof b.done !== "boolean") return json({ error: "ungültige Anfrage" }, 400);
  const rows = (b.done
    ? await sql`update feedback set done_at = coalesce(done_at, now()) where id = ${id} returning id`
    : await sql`update feedback set done_at = null where id = ${id} returning id`) as { id: number }[];
  return rows.length ? json({ ok: true, id, done: b.done }) : json({ error: "nicht gefunden" }, 404);
});

/** Feedback lesen.  Liste: /api/feedback (nur offene: ?open=1)    Bild: /api/feedback?img=<id>
 *  Offen lesbar. Wird in Vercel FEEDBACK_KEY gesetzt, braucht es zusätzlich ?key=… */
export const GET = route(async (req: Request) => {
  const u = new URL(req.url);
  const key = process.env.FEEDBACK_KEY;
  if (key && u.searchParams.get("key") !== key) return json({ error: "kein Zugriff" }, 403);
  const img = u.searchParams.get("img");
  if (img) {
    const r = (await sql`select image from feedback where id = ${Number(img)}`) as { image: string | null }[];
    if (!r[0]?.image) return json({ error: "kein Bild" }, 404);
    return new Response(Buffer.from(r[0].image, "base64"), { headers: { "content-type": "image/jpeg" } });
  }
  const rows = await sql`
    select f.id, f.created_at, p.name, f.mode, f.wave, f.version, f.text, f.state, (f.image is not null) as has_image, f.done_at
    from feedback f join players p on p.id = f.player_id
    where ${u.searchParams.get("open") !== "1"} or f.done_at is null
    order by f.created_at desc limit 200`;
  return json({ rows });
});
