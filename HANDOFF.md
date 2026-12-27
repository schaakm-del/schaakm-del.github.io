# Handoff

**Ziel:** Kleine Web-Apps ohne Backend auf GitHub Pages: `geschenk/` (Geschenkspiel) und `tarab/` (arabische Musik auf dem Handy machen, ein Link, keine Anmeldung).

**Stand**
- `geschenk/`: fertig und live
- `tarab/`: gebaut und in Chromium geprüft; live nach dem Zusammenführen mit `main`
- Offen: Test auf echtem iPhone und Android-Gerät

**Entscheidungen Tarab**
- Statische Seite, ES-Module, kein Build, keine Abhängigkeiten
- Klänge sind echte Aufnahmen (CC0 und CC BY, Nachweis in `samples.js` und in der App unter „Klänge und Lizenzen“)
- Tonhöhe je Aufnahme gemessen, Vierteltöne über die Abspielgeschwindigkeit exakt gestimmt
- Aufnahme speichert Ereignisse statt Audio: klein, liegt in `localStorage`, Export rechnet mit derselben Engine eine WAV
- Fotos ohne EXIF/GPS; Abgebildete haben laut Nutzer zugestimmt

**Entscheidungen Geschenkspiel**
- Auslosung per `crypto.getRandomValues`; Geschenk steht vor dem Klick nirgends im Seiteninhalt
- Ergebnis bleibt pro Gerät in `localStorage`; Neustart nur mit Rückfrage

**Dateien**
- `tarab/js/theory.js` Tonleitern, Rhythmen, Läufe; `engine.js` Klang; `beat.js` Beat; `studio.js` Aufnahme und Export
- `tarab/js/app.js` Laden, Seitenwechsel, Leiste; `tarab/js/ui/` die fünf Seiten
- `tarab/js/samples.js` + `tarab/klang/` Klänge; `tarab/bilder/` Fotos, Freisteller, Filme; `tarab/schrift/` Schriften (OFL)
- `tests/tarab.test.js` Logiktests; `geschenk/index.html` komplettes Geschenkspiel

**Risiken**
- iPhone: ältere iOS-Versionen bleiben bei stummgeschaltetem Klingelschalter still
- Rhythmus „Khaliji“ und die Tonleitern sind nicht durch eine Fachquelle gegengeprüft

**Starten und testen:** `python3 -m http.server`, dann `http://localhost:8000/tarab/`; Tests mit `node --test`

**Nächster Schritt:** `https://schaakm-del.github.io/tarab/` am Handy durchspielen
