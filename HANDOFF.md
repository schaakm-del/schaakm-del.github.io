# Handoff

**Ziel:** Kleine Web-Apps ohne Backend auf GitHub Pages: `geschenk/` (Geschenkspiel) und `tarab/` (arabische Musik auf dem Handy machen, ein Link, keine Anmeldung).

**Stand**
- `geschenk/`: fertig und live
- `tarab/`: live; der Nutzer testet am iPhone und will jeden neuen Stand gleich online sehen
- Offen: Test auf echtem iPhone und Android-Gerät

**Entscheidungen Tarab**
- Statische Seite, ES-Module, kein Build, keine Abhängigkeiten
- Klänge sind echte Aufnahmen (CC0 und CC BY, Nachweis in `samples.js` und in der App); Party-Keyboard, Bass und Kick sind eigene Synthese, ebenso „Keyboard Mijwiz/Zamr/Streicher/Synth“ (freesound.org hat davon nichts unter CC0 oder CC BY)
- Rababa stammt aus einer Ribab-Aufnahme (Marokko), Buzuq aus Bouzouki-Tönen; für Mijwiz, Arghul und Shabbaba fand sich nichts frei Lizenziertes
- Keine Melodien, Texte oder Ausschnitte der Vorbild-Songs: geschützt. Lernen geht mit gemeinfreien Liedern, eigenen Aufnahmen und Songs, die der Nutzer selbst öffnet (MP3, M4A, WAV, MIDI) oder der App vorspielt; alles bleibt auf dem Gerät
- Stimme und eigene Soundboard-Klänge bleiben auf dem Gerät: Töne in IndexedDB `tarab` (`stimmen`, `klaenge`), Namen in `localStorage`; Aufnahme per AudioWorklet, damit sie im Takt liegt
- Laden: Trommeln, Bass und Party-Keyboard zuerst, der Rest im Hintergrund (`sounds.complete`)
- GitHub Pages lässt Dateien 10 Minuten zwischenspeichern: `notfall.js` holt bei Startfehlern einmal alles aus der `modulepreload`-Liste frisch, deshalb gehört jedes neue Modul dort hinein (Test prüft das)
- Melodieerkennung (`melody.js`): Obertonsumme je 15 ms, wahrscheinlichster Verlauf über Vierteltöne; auf eigenen Testmischungen im Schnitt 89 (allein) und 73 (volle Begleitung) von 100 Punkten
- iPhone: `--safe-*` hält Dynamic Island und Home-Balken auf allen Seiten frei; kein `black-translucent`, das lässt in iOS 26/27 unten einen Streifen; `only dark`, damit Safari nicht umfärbt
- `sw.js` (Service Worker): Startseite, Skripte und Stile liegen als ein „Stand“ in einem einzigen Speichereintrag, jeder Tab bleibt bei seinem Stand; so mischt sich nie etwas. Jedes Öffnen fragt den Server, wartet aber höchstens 4 Sekunden. Klänge und Bilder kommen aus dem Speicher; ändert sich `samples.js`, werden sie zuerst frisch geholt. Filme laufen am Worker vorbei
- Der Worker findet die Dateien selbst über Startseite und Importe. Er wird erst angemeldet, wenn alle Klänge da sind (`offline.js`). Startet die App nicht, meldet `notfall.js` ihn ab
- `sw.js` nie löschen, sonst behalten Handys den alten: zum Abschalten den Inhalt wie oben in der Datei beschrieben ersetzen und den Aufruf in `app.js` entfernen
- CSP in `index.html`: nur eigene Skripte, keine fremden Adressen
- Gespeichertes wird beim Laden streng geprüft (`storage.js`, `isTrack`, `isPiece`, `isVoiceEvent`): Beschädigtes fällt einzeln weg, der Rest bleibt; neue Felder dort mit aufnehmen
- Mikrofon nur, solange die App zu sehen ist; nach jedem Fehler beim Öffnen geht es wieder zu
- Zwei Fenster: Hat das andere gespeichert, lädt dieses neu, sobald es den Fokus bekommt
- Bass (`Beat.event`) und Begleitung (`Beat.backing`) folgen der Tonleiter, nicht der gespielten Taste
- Tasten: seitlich wischen gleitet, hoch oder runter ziehen beugt bis zu einem Ganzton. Triller sind `glides` mit Übergangszeit als drittem Wert
- Tonhöhe je Aufnahme gemessen, Vierteltöne über die Abspielgeschwindigkeit exakt gestimmt
- Aufnahme speichert Ereignisse statt Audio (`localStorage`), Export rechnet mit derselben Engine eine WAV
- Song als Link: gepackt im Fragment (`#song=1z…`, höchstens 8.000 Zeichen), nichts wird hochgeladen. Beim Lesen fremde Eingabe: begrenzt, geprüft (`isTrack`), ausgedünnt. Neues Format heißt neue `VERSION` in `share.js`. Den eigenen Song ersetzt er nur nach Rückfrage
- Fotos ohne EXIF/GPS; Abgebildete haben laut Nutzer zugestimmt

**Entscheidungen Geschenkspiel**
- Auslosung per `crypto.getRandomValues`; Geschenk steht vor dem Klick nirgends im Seiteninhalt
- Ergebnis bleibt pro Gerät in `localStorage`; Neustart nur mit Rückfrage

**Dateien**
- `tarab/js/theory.js` Tonleitern, Rhythmen, Läufe; `engine.js` Klang; `beat.js` Beat; `held.js` Triller und Beugen; `studio.js` Aufnahme und Export
- `tarab/js/app.js` Laden, Seitenwechsel, Leiste; `tarab/js/ui/` die Seiten
- `tarab/js/lesson.js` Lernlogik, `midi.js` MIDI lesen, `melody.js` Noten aus Ton, `songs.js` Lieder mit Quelle
- `tarab/js/share.js` Song-Links (Format), `ui/share.js` das Fenster dazu, `templates.js` Vorlagen; `tests/teilen.test.js`
- `tarab/js/recorder.js` Mikrofon, `voice.js` Stimmeffekte, `voice-store.js` Ablage, `own-boards.js` eigene Boards; `tests/stimme.test.js`, `tests/eigene.test.js`, `tests/melodie.test.js`; `tests/sicherheit.test.js` beschädigte Daten und Mikrofon
- `tarab/js/samples.js` + `tarab/klang/` Klänge; `tarab/bilder/` Fotos, Freisteller, Filme; `tarab/schrift/` Schriften (OFL)
- `tarab/sw.js` und `tarab/js/offline.js` Start ohne Netz; `tests/offline.test.js`
- `tests/tarab.test.js` Logiktests, `tests/spielhilfen.test.js` Triller, Beugen, Begleitung; `geschenk/index.html` komplettes Geschenkspiel

**Risiken**
- Lautstärken und Klang sind gemessen, nicht mit dem Ohr beurteilt
- iPhone: ältere iOS-Versionen bleiben bei stummgeschaltetem Klingelschalter still
- Geprüft in Chromium und WebKitGTK (Safaris Unterbau), nicht auf einem echten iPhone
- Rhythmus „Khaliji“ und die Tonleitern sind nicht durch eine Fachquelle gegengeprüft

**Starten und testen:** `python3 -m http.server`, dann `http://localhost:8000/tarab/`; Tests mit `node --test`

**Nächster Schritt:** `https://schaakm-del.github.io/tarab/` am Handy durchspielen, vor allem Mikrofon, eigene Boards und Zoom auf dem iPhone
