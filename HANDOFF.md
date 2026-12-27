# Handoff

**Ziel:** Kleine Web-Apps ohne Backend auf GitHub Pages: `geschenk/` (Geschenkspiel) und `tarab/` (arabische Musik auf dem Handy machen, ein Link, keine Anmeldung).

**Stand**
- `geschenk/`: fertig und live
- `tarab/`: live; der Nutzer testet am iPhone und will jeden neuen Stand gleich online sehen
- Offen: Test auf echtem iPhone und Android-Gerät

**Entscheidungen Tarab**
- Statische Seite, ES-Module, kein Build, keine Abhängigkeiten
- Klänge sind echte Aufnahmen (CC0 und CC BY, Nachweis in `samples.js` und in der App); Party-Keyboard, Bass und Kick sind eigene Synthese
- Keine Melodien, Texte oder Ausschnitte der Vorbild-Songs: geschützt. Lernen geht mit gemeinfreien Liedern, eigenen Aufnahmen und MIDI-Dateien vom Handy
- Stimme und eigene Soundboard-Klänge bleiben auf dem Gerät: Töne in IndexedDB `tarab` (`stimmen`, `klaenge`), Namen in `localStorage`; Aufnahme per AudioWorklet, damit sie im Takt liegt
- Laden: Trommeln, Bass und Party-Keyboard zuerst, der Rest im Hintergrund (`sounds.complete`)
- GitHub Pages lässt Dateien 10 Minuten zwischenspeichern: `notfall.js` holt bei Startfehlern einmal alles aus der `modulepreload`-Liste frisch, deshalb gehört jedes neue Modul dort hinein (Test prüft das)
- `sw.js` (Service Worker): Startseite, Skripte und Stile liegen als ein „Stand“ in einem einzigen Speichereintrag, jeder Tab bleibt bei seinem Stand; so mischt sich nie etwas. Jedes Öffnen fragt den Server, wartet aber höchstens 4 Sekunden. Klänge und Bilder kommen aus dem Speicher; ändert sich `samples.js`, werden sie zuerst frisch geholt. Filme laufen am Worker vorbei
- Der Worker findet die Dateien selbst über Startseite und Importe. Er wird erst angemeldet, wenn alle Klänge da sind (`offline.js`). Startet die App nicht, meldet `notfall.js` ihn ab
- `sw.js` nie löschen, sonst behalten Handys den alten: zum Abschalten den Inhalt wie oben in der Datei beschrieben ersetzen und den Aufruf in `app.js` entfernen
- CSP in `index.html`: nur eigene Skripte, keine fremden Adressen
- Der Bass im Beat spielt die gewählte Tonleiter mit (`Beat.event`)
- Tonhöhe je Aufnahme gemessen, Vierteltöne über die Abspielgeschwindigkeit exakt gestimmt
- Aufnahme speichert Ereignisse statt Audio: klein, liegt in `localStorage`, Export rechnet mit derselben Engine eine WAV
- Fotos ohne EXIF/GPS; Abgebildete haben laut Nutzer zugestimmt

**Entscheidungen Geschenkspiel**
- Auslosung per `crypto.getRandomValues`; Geschenk steht vor dem Klick nirgends im Seiteninhalt
- Ergebnis bleibt pro Gerät in `localStorage`; Neustart nur mit Rückfrage

**Dateien**
- `tarab/js/theory.js` Tonleitern, Rhythmen, Läufe; `engine.js` Klang; `beat.js` Beat; `studio.js` Aufnahme und Export
- `tarab/js/app.js` Laden, Seitenwechsel, Leiste; `tarab/js/ui/` die Seiten
- `tarab/js/lesson.js` Lernlogik, `midi.js` MIDI lesen, `songs.js` Lieder mit Quelle
- `tarab/js/recorder.js` Mikrofon, `voice.js` Stimmeffekte, `voice-store.js` Ablage, `own-boards.js` eigene Boards; `tests/stimme.test.js`, `tests/eigene.test.js`
- `tarab/js/samples.js` + `tarab/klang/` Klänge; `tarab/bilder/` Fotos, Freisteller, Filme; `tarab/schrift/` Schriften (OFL)
- `tarab/sw.js` und `tarab/js/offline.js` Start ohne Netz; `tests/offline.test.js`
- `tests/tarab.test.js` Logiktests; `geschenk/index.html` komplettes Geschenkspiel

**Risiken**
- Sperre gegen Doppeltipp-Zoom, Lautstärken und Klang nur in Chromium bzw. gemessen geprüft, nicht am iPhone gehört
- Service Worker nur in Chromium geprüft; auf dem iPhone Update, Start ohne Netz und Filme ansehen
- iPhone: ältere iOS-Versionen bleiben bei stummgeschaltetem Klingelschalter still
- Rhythmus „Khaliji“ und die Tonleitern sind nicht durch eine Fachquelle gegengeprüft

**Starten und testen:** `python3 -m http.server`, dann `http://localhost:8000/tarab/`; Tests mit `node --test`

**Nächster Schritt:** `https://schaakm-del.github.io/tarab/` am Handy durchspielen, vor allem Mikrofon, eigene Boards und Zoom auf dem iPhone
