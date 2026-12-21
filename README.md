# AVD-INVADERS – MECKI NOVA ARCADE

Responsives Neon-Arcade-Weltraumshooterspiel mit lokalem Highscore, eigener
Fighter-Grafik, Alien-Schiffen, Soundeffekten und Soundtrack. Die Dateien
sind eine eigenständige statische Website. Kein Build, keine Datenbank und
keine zusätzlichen Pakete sind erforderlich.

## GitHub Pages

1. ZIP entpacken.
2. Auf https://github.com ein neues Repository namens `avd-invaders` anlegen.
   Bei GitHub Free muss das Repository für Pages öffentlich sein.
3. Im Repository die entpackten Inhalte hochladen, einschließlich des gesamten
   Ordners `assets`. Nicht nur das ZIP oder einen übergeordneten Ordner hochladen.
   `index.html`, `game.js` und `style.css` müssen direkt im Repository liegen.
4. Commit auf den Branch `main` erstellen.
5. Unter Settings → Pages → Build and deployment die Quelle
   "Deploy from a branch" auswählen. Branch: `main`; Ordner: `/(root)`.
   Anschließend speichern.
6. Den bereitgestellten Link unter Settings → Pages öffnen. Üblicherweise:
   https://DEIN-BENUTZERNAME.github.io/avd-invaders/

GitHub-Hilfe:
https://docs.github.com/de/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

Hinweis: GitHub Pages ist in der Regel öffentlich zugänglich. Die Musik wird
beim Spielstart durch eine Nutzeraktion aktiviert. Der Highscore wird pro
Browser lokal gespeichert; er wird nicht von der bisherigen Website übertragen.

## Lokal ausprobieren

Optional: im entpackten Ordner einen lokalen Webserver starten, z. B. mit
`python -m http.server 8000`, und http://localhost:8000 im Browser aufrufen.
