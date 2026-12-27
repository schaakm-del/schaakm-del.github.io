# Handoff

**Ziel:** Kleine Web-Apps ohne Backend auf GitHub Pages: `geschenk/` (Geschenkspiel) und `tarab/` (arabische Musik auf dem Handy machen, ein Link, keine Anmeldung).

**Stand**
- `geschenk/`: fertig und live
- `tarab/`: live; der Nutzer testet am iPhone und will jeden neuen Stand gleich online sehen
- Offen: Test auf echtem iPhone und Android-Gerät

**Entscheidungen Tarab**
- Statische Seite, ES-Module, kein Build, keine Abhängigkeiten
- Klänge sind echte Aufnahmen (CC0 und CC BY, Nachweis in `samples.js` und in der App); Party-Keyboard, Bass und Kick sind eigene Synthese, ebenso „Keyboard Mijwiz/Zamr/Streicher/Synth“ (freesound.org hat davon nichts unter CC0 oder CC BY)
- Keine Melodien, Texte oder Ausschnitte der Vorbild-Songs: geschützt. Lernen geht mit gemeinfreien Liedern, eigenen Aufnahmen und Songs, die der Nutzer selbst öffnet (MP3, M4A, WAV, MIDI) oder der App vorspielt; alles bleibt auf dem Gerät
- Stimme und eigene Soundboard-Klänge bleiben auf dem Gerät: Töne in IndexedDB `tarab` (`stimmen`, `klaenge`), Namen in `localStorage`; Aufnahme per AudioWorklet, damit sie im Takt liegt
- Laden: Trommeln, Bass und Party-Keyboard zuerst, der Rest im Hintergrund (`sounds.complete`)
- GitHub Pages lässt Dateien 10 Minuten zwischenspeichern: `notfall.js` holt bei Startfehlern einmal alles aus der `modulepreload`-Liste frisch, deshalb gehört jedes neue Modul dort hinein (Test prüft das)
- Melodieerkennung (`melody.js`): Obertonsumme je 15 ms, wahrscheinlichster Verlauf über Vierteltöne, Anschläge nur, wenn sie das übliche Vibrato klar übertreffen; auf eigenen Testmischungen im Schnitt 89 (allein) und 73 (volle Begleitung) von 100 Punkten
- CSP in `index.html`: nur eigene Skripte, keine fremden Adressen
- Der Bass im Beat spielt die gewählte Tonleiter mit (`Beat.event`)
- Begleitung (`Beat.backing`): Streicher halten den Akkord der Tonleiter und landen in der Beat-Spur. Sie folgen nicht der gespielten Taste, weil der Bass auf dem Grundton bleibt und die untere Reihe Melodie spielt
- Tasten: seitlich wischen gleitet, hoch oder runter ziehen beugt bis zu einem Ganzton; für die Taste zählt die Höhe beim Aufsetzen. Ein Rad bräuchte die zweite Hand und Platz
- Triller sind `glides` mit eigener Übergangszeit als drittem Wert, eingeplant auf dem Raster des Beats
- Tonhöhe je Aufnahme gemessen, Vierteltöne über die Abspielgeschwindigkeit exakt gestimmt
- Aufnahme speichert Ereignisse statt Audio: klein, liegt in `localStorage`, Export rechnet mit derselben Engine eine WAV
- Song als Link: der ganze Song steckt gepackt im Fragment (`#song=1z…`, höchstens 8.000 Zeichen), nichts wird hochgeladen. Beim Lesen gilt er als fremde Eingabe: begrenzt, geprüft (`isTrack`), ausgedünnt. Ändert sich das Format, `VERSION` in `share.js` erhöhen
- Ein geschickter Song ersetzt den eigenen nur nach Rückfrage; Stimme und eigene Klänge gehen nur als Tondatei mit
- Vorlagen sind selbst geschriebene Läufe in Stufen des Maqams; `studio.open` macht daraus normale Spuren
- Fotos ohne EXIF/GPS; Abgebildete haben laut Nutzer zugestimmt

**Entscheidungen Geschenkspiel**
- Auslosung per `crypto.getRandomValues`; Geschenk steht vor dem Klick nirgends im Seiteninhalt
- Ergebnis bleibt pro Gerät in `localStorage`; Neustart nur mit Rückfrage

**Dateien**
- `tarab/js/theory.js` Tonleitern, Rhythmen, Läufe; `engine.js` Klang; `beat.js` Beat; `held.js` Triller und Beugen; `studio.js` Aufnahme und Export
- `tarab/js/app.js` Laden, Seitenwechsel, Leiste; `tarab/js/ui/` die Seiten
- `tarab/js/lesson.js` Lernlogik, `midi.js` MIDI lesen, `melody.js` Noten aus Ton, `songs.js` Lieder mit Quelle
- `tarab/js/share.js` Song-Links (Format), `ui/share.js` das Fenster dazu, `templates.js` Vorlagen; `tests/teilen.test.js`
- `tarab/js/recorder.js` Mikrofon, `voice.js` Stimmeffekte, `voice-store.js` Ablage, `own-boards.js` eigene Boards; `tests/stimme.test.js`, `tests/eigene.test.js`, `tests/melodie.test.js`
- `tarab/js/samples.js` + `tarab/klang/` Klänge; `tarab/bilder/` Fotos, Freisteller, Filme; `tarab/schrift/` Schriften (OFL)
- `tests/tarab.test.js` Logiktests, `tests/spielhilfen.test.js` Triller, Beugen, Begleitung; `geschenk/index.html` komplettes Geschenkspiel

**Risiken**
- Sperre gegen Doppeltipp-Zoom, Lautstärken und Klang nur in Chromium bzw. gemessen geprüft, nicht am iPhone gehört
- iPhone: ältere iOS-Versionen bleiben bei stummgeschaltetem Klingelschalter still
- Triller und Begleitung sind gemessen, nicht mit dem Ohr beurteilt
- Rhythmus „Khaliji“ und die Tonleitern sind nicht durch eine Fachquelle gegengeprüft

**Starten und testen:** `python3 -m http.server`, dann `http://localhost:8000/tarab/`; Tests mit `node --test`

**Nächster Schritt:** `https://schaakm-del.github.io/tarab/` am Handy durchspielen, vor allem Mikrofon, eigene Boards und Zoom auf dem iPhone
