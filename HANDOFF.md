# Handoff

**Ziel:** Kleine Web-Apps ohne Backend auf GitHub Pages: `geschenk/` (Geschenkspiel) und `tarab/` (arabische Musik auf dem Handy machen, ein Link, keine Anmeldung).

**Stand**
- `geschenk/`: fertig und live
- `tarab/`: live; der Nutzer testet am iPhone und will jeden neuen Stand gleich online sehen
- Offen: Test auf echtem iPhone und Android-Gerät

**Entscheidungen Tarab**
- Statische Seite, ES-Module, kein Build, keine Abhängigkeiten
- Klänge sind echte Aufnahmen (CC0 und CC BY, Nachweis in `samples.js` und in der App); Party-Keyboard, Bass und Kick sind eigene Synthese
- Keine Melodien, Texte oder Ausschnitte der Vorbild-Songs: geschützt. Lernen geht mit gemeinfreien Liedern, eigenen Aufnahmen und Songs, die der Nutzer selbst öffnet (MP3, M4A, WAV, MIDI) oder der App vorspielt; alles bleibt auf dem Gerät
- Stimme und eigene Soundboard-Klänge bleiben auf dem Gerät: Töne in IndexedDB `tarab` (`stimmen`, `klaenge`), Namen in `localStorage`; Aufnahme per AudioWorklet, damit sie im Takt liegt
- Laden: Trommeln, Bass und Party-Keyboard zuerst, der Rest im Hintergrund (`sounds.complete`)
- GitHub Pages lässt Dateien 10 Minuten zwischenspeichern: `notfall.js` holt bei Startfehlern einmal alles aus der `modulepreload`-Liste frisch, deshalb gehört jedes neue Modul dort hinein (Test prüft das)
- Melodieerkennung (`melody.js`): Obertonsumme je 15 ms, wahrscheinlichster Verlauf über Vierteltöne, Anschläge nur, wenn sie das übliche Vibrato klar übertreffen; auf eigenen Testmischungen im Schnitt 89 (allein) und 73 (volle Begleitung) von 100 Punkten
- CSP in `index.html`: nur eigene Skripte, keine fremden Adressen
- Gespeichertes wird beim Laden streng geprüft (`storage.js`, `isTrack`, `isPiece`, `isVoiceEvent`): Beschädigtes fällt einzeln weg, der Rest bleibt; neue Felder dort mit aufnehmen
- Mikrofon nur, solange die App zu sehen ist; nach jedem Fehler beim Öffnen geht es wieder zu
- Zwei Fenster: Hat das andere gespeichert, lädt dieses neu, sobald es den Fokus bekommt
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
- `tarab/js/lesson.js` Lernlogik, `midi.js` MIDI lesen, `melody.js` Noten aus Ton, `songs.js` Lieder mit Quelle
- `tarab/js/recorder.js` Mikrofon, `voice.js` Stimmeffekte, `voice-store.js` Ablage, `own-boards.js` eigene Boards; `tests/stimme.test.js`, `tests/eigene.test.js`, `tests/melodie.test.js`; `tests/sicherheit.test.js` beschädigte Daten und Mikrofon
- `tarab/js/samples.js` + `tarab/klang/` Klänge; `tarab/bilder/` Fotos, Freisteller, Filme; `tarab/schrift/` Schriften (OFL)
- `tests/tarab.test.js` Logiktests; `geschenk/index.html` komplettes Geschenkspiel

**Risiken**
- Sperre gegen Doppeltipp-Zoom, Lautstärken und Klang nur in Chromium bzw. gemessen geprüft, nicht am iPhone gehört
- iPhone: ältere iOS-Versionen bleiben bei stummgeschaltetem Klingelschalter still
- Rhythmus „Khaliji“ und die Tonleitern sind nicht durch eine Fachquelle gegengeprüft

**Starten und testen:** `python3 -m http.server`, dann `http://localhost:8000/tarab/`; Tests mit `node --test`

**Nächster Schritt:** `https://schaakm-del.github.io/tarab/` am Handy durchspielen, vor allem Mikrofon, eigene Boards und Zoom auf dem iPhone
