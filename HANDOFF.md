# Handoff

**Ziel:** Kleine Web-Apps ohne Backend auf GitHub Pages: `geschenk/` (Geschenkspiel, fertig) und `tarab/` (arabische Musik auf dem Handy machen, ein Link, keine Anmeldung).

**Stand:** Beide live. Der Nutzer testet Tarab am iPhone und will jeden neuen Stand gleich online sehen. Offen: Test auf echtem iPhone und Android-Gerät.

**Entscheidungen Tarab**
- Statische Seite, ES-Module, kein Build, keine Abhängigkeiten. CSP in `index.html`: nur eigene Skripte; einzige fremde Adresse ist das Fenster von `youtube-nocookie.com`, und erst nach eingegebenem Link
- Klänge sind echte Aufnahmen (CC0, CC BY, Nachweis in `samples.js`); Bühnen-Keyboards, Bass und Drumcomputer (Kick, Snare, Hi-Hat, Rassel) eigene Synthese. Für Mijwiz, Arghul und Shabbaba fand sich nichts frei Lizenziertes, Rababa stammt aus einer Ribab-, Buzuq aus Bouzouki-Aufnahmen
- Keine Melodien, Texte oder Ausschnitte der Vorbild-Songs: geschützt. Lernen geht mit gemeinfreien Liedern (Quelle in `songs.js`) und Songs, die der Nutzer selbst öffnet oder vorspielt
- Stimme und eigene Klänge bleiben auf dem Gerät: IndexedDB `tarab`, Namen in `localStorage`
- Gespeichertes und Links gelten als fremde Eingabe: streng geprüft (`storage.js`, `isTrack`, `isPiece`, `isVoiceEvent`), Beschädigtes fällt einzeln weg; neue Felder dort aufnehmen. Neues Link-Format heißt neue `VERSION` in `share.js`
- Geholte Songs: Die Aufnahme bleibt auf dem Gerät und läuft mit den Noten mit (`originals.js`), langsamer in gleicher Tonhöhe (`stretch.js`). `tune` im Stück stimmt das Keyboard auf sie ein. Vorgabe beim Zuhören: Original leiser hinter dem Instrument, nie ein eigener Beat; `originals.level` macht alle Aufnahmen gleich laut
- Schön neben dem Original klingt es nur, wenn das Instrument der Stimme folgt: Noten tragen ihren Tonverlauf (`bend`, gespielt von `phrases`), unsichere fallen weg (`DOUBT`), Einsatz um `LEAD` früher. Gemessen am gerenderten Klang von 22 Liedern mit Gesang, Übergänge bis 50 ms nicht gezählt: 0,8 % falsche Töne, schlimmstes Lied 2,5 %, gespielt werden rund 3/4 des Gesangs. 100 % erkennt kein Verfahren, nur MIDI ist exakt. `timbre.js` wählt das Instrument (Gesang: Klarinette oder Ney), der Nutzer kann wechseln. Bessere Suche: `SEARCH` in `learn.js` erhöhen, dann bieten alte Songs neue Noten an
- „Manuel Spezial“ (`special.js`, `private.js`, `ui/special.js`): fünf Lieder des Nutzers in 14 Teilen, fertig mit Ton und Noten in `privat/`. Jeder Teil hat zwei Spuren, „Keyboard“ (aus dem herausgetrennten Keyboard abgeschrieben) und „Ganzes Lied“; mehr als 6 Sekunden ohne Noten verhindert ein Test. Auf seinen Wunsch für jeden antippbar, ohne Link oder Code; die Dateien sind verschlüsselt, der Schlüssel steht aber in der App, geschützt sind sie also nicht. Ob er die Rechte an den Liedern hat, ist offen
- Vorgabe des Nutzers: Qualität vor Tempo, die Notensuche darf eine Minute und länger dauern; das Wartefenster dreht dabei die Fotos wie einen Würfel weiter
- YouTube (`ui/youtube.js`): Das Video läuft im eingebetteten Player, das Mikrofon hört mit; kein Herunterladen, das verbietet YouTube. Aus Videodateien vom Handy (bis 200 MB) zieht `readSound` den Ton direkt. Hier nur mit nachgestelltem Player geprüft, YouTube sperrt Rechenzentren (Fehler 150)
- **Server** (`server/index.js`, Cloudflare Worker mit Datenbank D1, `wrangler.jsonc`): Songs für alle und das LOG unter `/log`. GitHub kann das nicht: Zum Speichern bräuchte jeder Besucher einen Schlüssel zum GitHub, und IP-Adressen zeigt es nicht. Ohne Server bleibt beides aus (`online.js`). Das LOG nennt auch Modell (`deviceOf`: beim iPhone aus Bildschirm und iOS eingegrenzt), Browserangaben und den ungefähren Ort zur IP (`placeOf`, von Cloudflare). Den Gerätenamen gibt kein Browser heraus, GPS fragt die App bewusst nicht ab. Bedingungen: Hinweis auf der Startseite, bevor etwas ins LOG kommt; nur Titel, Name und Noten für alle, nie die Aufnahme; Löschung nach 30 Tagen; Passwort nur als `LOG_PASSWORD` bei Cloudflare, nie im Code, mit Sperre gegen Raten
- Safari malt `preserve-3d` neben `will-change` an der falschen Stelle, obwohl die Maße stimmen: nur ein Foto des Fensters zeigt es
- Party-Stil: Übergänge je Rhythmus (`fills` in `theory.js`), Aufbau ganzer Lieder in `templates.js`, Echo der Keyboards im Tempo (`engine.tempo`). Vorbild sind Tempo, Klang und Aufbau der Lieder des Nutzers, die Melodien sind eigene
- Aufnahme speichert Ereignisse statt Audio, der Export rechnet mit derselben Engine eine WAV. `studio.play(from)` startet an jeder Stelle, Klingendes setzt mittendrin ein
- Laden: Trommeln, Bass und Party-Keyboard zuerst, der Rest im Hintergrund, Gebrauchtes vorgezogen (`engine.prefer`)
- Jedes neue Modul gehört in die `modulepreload`-Liste (Test prüft das): `notfall.js` und `sw.js` arbeiten damit
- `sw.js`: Seite, Skripte und Stile liegen als ein „Stand“ in einem Eintrag, damit sich nie etwas mischt. Jedes Öffnen fragt den Server, höchstens 4 Sekunden. **Nie löschen**, sonst behalten Handys den alten; Abschalten wie oben in der Datei beschrieben
- iPhone: `--safe-*` hält Dynamic Island und Home-Balken frei; kein `black-translucent` (Streifen unten), `only dark` gegen Umfärben. Safari löscht Gespeichertes nach 7 Tagen ohne Besuch, vom Home-Bildschirm aus nicht: `ui/install.js` erklärt das. Die App dort beginnt leer, Songs kommen über „Song-Link einfügen“ hinein
- 3D und Tanz (`ui/motion.js`): nur `transform` und `opacity`, bei „Bewegung reduzieren“ still. Trefferflächen von Tasten und Trommeln kippen nicht mit
- Mikrofon nur, solange die App zu sehen ist
- Vorgabe des Nutzers: übersichtlich, keine Umwege. Lernseite zeigt immer nur eine Liste (Reiter), die Übung oben nur zwei Reihen: was (Spur des Stücks) und wie (Zuhören, Üben, Im Takt); alles andere steht im Fenster „Einstellungen“ (`#options`). Neues dort einordnen, nicht daneben
- Halten: Trommel wirbelt, Soundboard wiederholt, beides im Raster des Beats (`flutter`, `studio.grid(after)`). Gesungenes wird auf Wunsch zur Instrumentenspur (`sing.js` mit `melody.js`)
- Fotos ohne EXIF/GPS; Abgebildete haben laut Nutzer zugestimmt

**Geschenkspiel:** Auslosung per `crypto.getRandomValues`, Geschenk steht vor dem Klick nirgends im Seiteninhalt, Ergebnis je Gerät in `localStorage`

**Dateien** (`tarab/js/`)
- `app.js` Laden, Seitenwechsel, Leiste; `ui/` die Seiten, `ui/practice.js` Übung, `ui/notefix.js` falsch erkannte Noten richtigstellen, `ui/songmap.js` ihre Songleiste, `ui/busy.js` Wartefenster, `ui/photos.js` alle Fotos mit ihren Filmen (`bilder/<name>.webp` und `.mp4`, animiert mit OpenArt), `ui/friends.js` der 3D-Ring „Freunde“, `ui/instruments.js` Fenster mit allen Instrumenten
- `engine.js` Klang, `samples.js` Aufnahmen, `beat.js` Beat, `theory.js` Tonleitern und Rhythmen, `held.js` Triller, Wirbel und Beugen, `studio.js` Spuren und Export
- `lesson.js` Lernlogik, `timbre.js` passendes Instrument (`TRAITS` an den Klängen der App gemessen, nach Klangänderungen neu messen), `melody.js` Noten aus Ton (rechnet im Worker mit dem kleinen Netz aus `../netz/`, `netz-2.wasm` entsteht aus `netz.c`; nach Änderungen neu benennen), `originals.js` und `stretch.js` mitlaufende Aufnahme, `midi.js`, `songs.js`, `templates.js`, `share.js`
- `recorder.js` Mikrofon, `voice.js` Effekte, `voice-store.js` Ablage, `own-boards.js`, `offline.js`
- `tests/`: ein Test je Bereich

**Risiken:** Klang ist gemessen, nicht mit dem Ohr beurteilt. Geprüft in Chromium und WebKitGTK, nicht auf echten Geräten. Rhythmus „Khaliji“ und Tonleitern nicht durch eine Fachquelle gegengeprüft

**Starten und testen:** `python3 -m http.server`, dann `http://localhost:8000/tarab/`; Tests mit `node --test`. Mit Server: `npx wrangler dev --var LOG_PASSWORD:test`

**Nächster Schritt:** Cloudflare baut `main` bei jedem Merge (Worker `schaakm-del-github-io`, Hochladen und „Von allen“ dort mit zwei Handys geprüft); rot sind nur die Probe-Bauten anderer Zweige, ohne Bedeutung. Vom Nutzer fehlt: Worker umbenennen in `tarab`, damit die Adresse nicht mehr zum GitHub führt. Danach `og:image` umstellen, altes Repo erst nach seinem Ja auf privat. Danach: Keyboard-Klang wie in den Liedern, bessere Notensuche für eigene Songs (weniger Lücken, bei Gesang noch zu viele falsche Töne)
