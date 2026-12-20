# Mini Chess

Schach auf einem 5×5-Brett, direkt im Browser spielbar – gegen den Computer (drei Stufen) oder zu zweit an einem Gerät.

**Live:** https://albi2288.github.io/minichess/

## Regeln

- 5×5-Brett, Aufstellung: Turm, Springer, Läufer, Dame, König
- keine Rochade, kein Doppelschritt, kein en passant
- Bauern werden auf der letzten Reihe automatisch zur Dame
- Remis bei Patt, dreifacher Stellungswiederholung, zu wenig Material oder 50 Zügen ohne Bauernzug/Schlagen

## Dateien

- `index.html` – Oberfläche
- `engine.js` – Spiellogik und Computergegner (Alpha-Beta-Suche)

Kein Build-Schritt nötig: einfach `index.html` im Browser öffnen.
