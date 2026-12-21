/**
 * Elo wie im Spiel (Meta.ApplyElo): K = 48 in den ersten 10 Spielen, danach 32.
 * close (0–1) = wie knapp der Verlierer dran war (Anteil der Leben, die er dem Sieger genommen hat).
 * Ergebnis-Wert: Sieg 1 − 0,25·close, Niederlage 0,25·close – eine knappe Niederlage kostet weniger.
 * Der Sieger bekommt immer mindestens +1, der Verlierer nie Punkte dazu (vorher: knapper Sieg gegen
 * Schwächere ergab ein Minus für den Sieger und ein Plus für den Verlierer).
 */
export function expected(me: number, opp: number): number {
  return 1 / (1 + Math.pow(10, (opp - me) / 400));
}
export function next(me: number, opp: number, won: boolean, games: number, close = 0): number {
  const k = games < 10 ? 48 : 32;
  const c = Math.min(1, Math.max(0, Number.isFinite(close) ? close : 0));
  const score = won ? 1 - 0.25 * c : 0.25 * c;
  let d = Math.round(k * (score - expected(me, opp)));
  d = won ? Math.max(1, d) : Math.min(0, d);
  return Math.max(100, me + d);
}
export function rank(elo: number): string {
  return elo < 900 ? "Bronze" : elo < 1100 ? "Silber" : elo < 1300 ? "Gold" : elo < 1500 ? "Platin" : "Meister";
}
/** Startwert aus dem Fortschritt (0–1), wie im Spiel: 900 bis 1100. */
export function startElo(progress: number): number {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  return 900 + Math.round(200 * p);
}
