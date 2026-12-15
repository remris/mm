# Mages & Mortar – Backend (Duell-Wertung)

Kleine Next.js-Schnittstelle für die Elo-Wertung der Online-Duelle. Die Duelle selbst laufen weiter direkt
zwischen den Spielern; der Server speichert nur Spieler, Wertung und Ergebnisse.

## Was der Server macht

| Pfad | Zweck |
|---|---|
| `POST /api/auth/dev` | Test-Anmeldung mit Geräte-ID (solange `ALLOW_DEV_LOGIN=true`) |
| `POST /api/auth/steam` | Anmeldung mit Steam-Ticket (sobald Steam eingerichtet ist) |
| `GET /api/me` | eigene Wertung |
| `POST /api/match/create` | Host meldet ein gewertetes Duell an → `matchId` |
| `POST /api/match/report` | beide melden `{ matchId, won }` |
| `GET /api/leaderboard` | Duell-Bestenliste (Top 50 nach Elo) |
| `POST /api/scores` | Endlos-/Tages-Runde eintragen (Punkte rechnet der Server nach) |
| `GET /api/scores?mode=endless` · `?mode=daily&day=tag-JJJJMMTT` | Online-Bestenliste (beste Runde je Spieler, Top 50) |

Wertung: Stimmen beide Meldungen überein, wird gewertet. Widersprechen sie sich, zählt das Duell nicht.
Meldet sich ein Spieler 10 Minuten lang nicht, zählt die Meldung des anderen (wer abhaut, verliert).
Elo: K = 48 in den ersten 10 Spielen, danach 32. Startwert 900–1100 je nach Fortschritt.

## Einmalig einrichten

1. Abhängigkeiten installiert Vercel beim Deployen selbst. Lokal nur nötig, wenn du den Server auf dem PC testen willst (`npm install`, dann `npm run dev`).
2. **Auf GitHub hochladen** (neues privates Repository), dann in Vercel **Add New → Project** und das Repository importieren.
   Alternativ ohne GitHub: `npm i -g vercel`, dann `vercel` im Ordner ausführen.
3. **Datenbank anlegen:** Im Vercel-Projekt **Storage → Create Database → Neon (Postgres)** und mit dem Projekt verbinden.
   Dadurch wird `DATABASE_URL` automatisch gesetzt.
4. **Umgebungsvariablen** in Vercel (Settings → Environment Variables):
   - `AUTH_SECRET` = lange Zufallszeichenkette (z. B. 48 Zeichen)
   - `ALLOW_DEV_LOGIN` = `true` (für die Tests vor Steam)
5. **Tabellen:** legt der Server beim ersten Aufruf selbst an. (`npm run db:setup` geht weiterhin, ist aber nicht nötig.)
6. **Neu deployen** (Vercel → Deployments → Redeploy), damit die Variablen greifen.
7. **Im Spiel eintragen:** die Vercel-Adresse (z. B. `https://mm-backend.vercel.app`) in
   `D:\ArcaneMerge\Assets\Resources\ArcaneMerge\backend_url.txt` schreiben. Leer = Wertung bleibt lokal.

Test im Browser: `https://<deine-adresse>/api/leaderboard` sollte `[]` zeigen.

## Später mit Steam

- Steamworks-Portal: Publisher-Web-API-Schlüssel anlegen, in Vercel `STEAM_WEB_API_KEY` und `STEAM_APP_ID` setzen.
- Im Spiel Steamworks.NET einbinden und statt der Test-Anmeldung `SteamUser.GetAuthTicketForWebApi("mmbackend")`
  aufrufen; das Ticket hex-kodiert an `/api/auth/steam` schicken.
- Dann `ALLOW_DEV_LOGIN=false` setzen.
- Der Web-API-Schlüssel gehört nur auf den Server, nie ins Spiel.
# mm
