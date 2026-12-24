# Handoff: Geschenkspiel

**Ziel:** Kleine Web-App ohne Backend. Zwei Geschenke werden gezeigt, gemischt und verdeckt; nach der Wahl von Karte A oder B wird eines enthüllt.

**Stand**
- Erledigt: kompletter Ablauf, Bilder, Handy/Tablet/Desktop, Browserprüfung in Chromium
- Offen: Merge nach `main` (erst dann ist `/geschenk/` öffentlich erreichbar), Test auf echtem iPhone

**Entscheidungen**
- Startbild zeigt nur Bilder und Geschenkwert, keine Namen darunter
- Eine HTML-Datei ohne Build: am schnellsten zu ändern, keine Abhängigkeiten
- Auslosung per `crypto.getRandomValues`, unabhängig von der Animation: Mitverfolgen verrät nichts
- Vor dem Klick steht kein Geschenk im Seiteninhalt oder Browserspeicher
- Ergebnis wird beim Klick in `localStorage` gemerkt: Neuladen gibt keinen zweiten Versuch
- Neustart nur über eigenen Knopf mit Rückfrage

**Dateien**
- `geschenk/index.html`: Seite, Stil und Logik; Geschenke stehen im Block `GIFTS`
- `geschenk/bilder/`: die beiden Gutscheinbilder (3:4)
- `geschenk/gloock.woff2`: Schrift (SIL OFL 1.1)

**Risiken**
- „500 €“ und die Texte sind Teil der Bilder: Wert ändern heißt auch Bild tauschen
- Ergebnis gilt pro Gerät und Browser; privates Fenster oder anderes Gerät erlaubt ein neues Spiel

**Starten und testen:** `python3 -m http.server` im Projekt-Root, dann `http://localhost:8000/geschenk/`

**Nächster Schritt:** Pull Request mergen, danach `https://schaakm-del.github.io/geschenk/` am Handy durchspielen
