import { createHmac, timingSafeEqual } from "node:crypto";

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET fehlt oder ist zu kurz.");
  return s;
};
const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

/** Anmelde-Token: Spieler-ID und Ablauf, mit HMAC signiert (30 Tage gültig). */
export function issueToken(playerId: string): string {
  const exp = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  const data = `${b64(playerId)}.${exp}`;
  return `${data}.${sign(data)}`;
}

/** Prüft „Authorization: Bearer <token>“ und liefert die Spieler-ID oder null. */
export function playerFrom(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const tok = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  const parts = tok.split(".");
  if (parts.length !== 3) return null;
  const [id64, exp, sig] = parts;
  const want = Buffer.from(sign(`${id64}.${exp}`)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return Buffer.from(id64, "base64url").toString();
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}
export const unauthorized = () => json({ error: "nicht angemeldet" }, 401);

/** Spielername bereinigen (für die Anzeige, keine Sonderzeichen-Spielereien). */
export function cleanName(n: unknown): string {
  const s = typeof n === "string" ? n : "";
  return s.replace(/[^\p{L}\p{N} _\-.]/gu, "").trim().slice(0, 24) || "Spieler";
}

/** Schnittstelle mit Fehlerausgabe: statt eines leeren 500ers kommt { error } als JSON (und ins Vercel-Log). */
export function route(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try { return await fn(req); }
    catch (e) { console.error(e); return json({ error: e instanceof Error ? e.message : String(e) }, 500); }
  };
}
