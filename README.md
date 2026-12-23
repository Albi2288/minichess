# Mini Chess · Schach-Varianten

Normales Schach und viele lustige Varianten, direkt im Browser spielbar – gegen den Computer (leicht, mittel, schwer), zu zweit an einem Gerät oder online mit Raumcode.

**Live:** https://albi2288.github.io/minichess/

## Varianten

| Gruppe | Varianten |
| --- | --- |
| Klassisch | Standard-Schach, Chess960 (Fischer Random) |
| Andere Bretter | Mini Chess 5×5, Los-Alamos-Schach 6×6, Capablanca-Schach 10×8 (Erzbischof und Kanzler) |
| Neue Siegbedingungen | King of the Hill, Drei Schachs, Racing Kings |
| Verrückte Regeln | Atomschach, Schlagzwang-Schach (Antichess), Horde, Crazyhouse, Zylinderschach |

Nicht dabei: Kriegspiel/Fog of War (versteckte Informationen) und Bughouse (4 Spieler).

## Dateien

- `index.html` – Oberfläche
- `engine.js` – Regeln aller Varianten und Computergegner (Alpha-Beta-Suche); läuft im Browser und auf dem Server
- `config.js` – öffentliche Supabase-Konfiguration (URL und publishable Key)
- `supabase/functions/chess/` – Edge Function für Online-Spiele (`index.ts`, `logic.js` und eine Kopie von `engine.js`)

## Online-Modus

Der Browser darf die Tabelle `games` nur lesen. Erstellen, Beitreten, Ziehen und Aufgeben laufen über die Edge Function `chess` (ohne JWT-Prüfung, die Authentifizierung läuft über einen geheimen Spielerschlüssel). Sie prüft jeden Zug mit derselben Engine. Spiele ohne Aktivität werden nach 7 Tagen gelöscht.

**Wichtig:** `supabase/functions/chess/engine.js` muss immer identisch mit `engine.js` im Hauptordner sein (`diff engine.js supabase/functions/chess/engine.js`). Nach jeder Änderung die Funktion neu deployen.

Kein Build-Schritt nötig: einfach `index.html` im Browser öffnen.
