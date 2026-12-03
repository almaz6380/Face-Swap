# FaceReact – Reaction-Videos mit Face-Swap

Web-App fürs Handy: Du reagierst auf ein TikTok- oder Instagram-Video. Dein Gesicht wird dabei **live ersetzt** und
macht deine Kopfbewegung und Mimik mit. Das fertige Video teilst du direkt zu TikTok oder Instagram.

Vier Varianten, in Schritt 1 wählbar:
- **🎭 3D-Figur:** ein 3D-Kopf sitzt auf deinem Kopf. Kein Foto nötig. Es gibt drei fertige Figuren (Robo, Alien,
  Kater) und unter **✏️ Eigene** einen Baukasten für deine eigene Figur.
- **📷 Foto-Gesicht:** das Gesicht aus einem Foto wird auf dein Gesicht gelegt.
- **🤖 KI-Gesicht (echt):** du nimmst mit deinem eigenen Gesicht auf, danach malt eine KI auf deinem kostenlosen
  KI-Server (Hugging Face) das Gesicht aus dem Foto in jedes Bild. Sieht echt aus (Mimik, Licht, Mund), dauert aber
  etwa 15 Minuten pro Minute Video. Nur dein Gesicht wird getauscht, nicht die Leute im TikTok. Siehe `ki/`.
- **🙂 Mein Gesicht:** kein Tausch – du reagierst mit deinem echten Gesicht (Freistellen, Pausen und Layouts wie immer).

**Kostenlos:** keine API-Keys, kein Server, kein Konto. Alles läuft im Browser auf dem Handy. Foto, Kamera und
Videos verlassen das Gerät nicht.

**Echte Web-App (PWA):**
- Installierbar mit eigenem Icon und Vollbild, ohne Browserleiste.
- Läuft nach dem ersten Start auch offline.
- Merkt sich dein letztes Gesichts-Foto, nur auf deinem Handy.
- Auf Android direkt aus der Galerie per **„Teilen an FaceReact“** nutzbar.

## Als App installieren
- **Android (Chrome):** Seite öffnen → oben auf **„📲 App installieren“** tippen (oder Menü ⋮ → *App installieren*).
- **iPhone (Safari):** Seite öffnen → unten auf **Teilen** → **„Zum Home-Bildschirm“**. Die App zeigt diesen
  Hinweis selbst an.
- Danach liegt FaceReact als Icon auf dem Startbildschirm. Ein Video aus der Galerie kannst du auf Android über
  *Teilen → FaceReact* direkt hineinschicken.

## So funktioniert's
1. **Gesicht wählen:**
   - *3D-Figur:* Figur antippen, die Vorschau zeigt sie in Bewegung.
   - *Foto-Gesicht:* Foto von vorne, gut beleuchtet. Nur eigene Fotos oder Fotos von Personen, die zugestimmt haben.
2. **Video wählen:** Das Video vorher in TikTok oder Instagram speichern („Speichern“ bzw. „Zur Galerie“) und dann
   aus der Galerie auswählen.
3. **Layout wählen:**
   - **Freigestellt (Standard):** Video im Vollbild, du ohne deinen Hintergrund davor – wie bei Reaction-Creatorn.
     Mit dem Finger verschieben, mit dem Regler größer oder kleiner machen.
   - **Geteilt:** Video oben, du unten.
   - **Kreis:** dein Gesicht als Kreis, verschiebbar.
   - **Kopf groß:** dein Kopf freigestellt über dem Video.
4. **Aufnehmen:** Nach dem Countdown laufen Video und Kamera gleichzeitig.
   - **⏸ Video** (links neben dem Aufnahmeknopf) hält nur das Originalvideo an. Du redest weiter, die Aufnahme läuft
     weiter. Mit ▶ geht das Video an derselben Stelle weiter.
   - **⏸ Aufnahme** (rechts) hält alles an: Video, Kamera und Ton. In der Pause wird nichts aufgenommen. Mit
     **● Weiter** geht es nahtlos weiter; läuft das Video vorher, läuft es auch danach weiter.
   - Am Ende ist alles **eine durchgehende Aufnahme**.
   - Am Videoende stoppt die Aufnahme automatisch (abschaltbar). Höchstens 5 Minuten pro Aufnahme.
5. **Teilen:** Das Teilen-Menü des Handys öffnet sich, dort TikTok oder Instagram wählen. Alternativ speichern und
   in der App hochladen.

## Eigene Figur bauen
In Schritt 1 auf **🎭 3D-Figur → ✏️ Eigene** tippen. Die Vorschau zeigt jede Änderung sofort.
- **Kopf:** Rund, Eckig, Ei, Birne
- **Augen:** Rund, Groß, Katze, Leucht
- **Ohren:** Keine, Katze, Bär, Elf, Bolzen
- **Nase:** Keine, Knopf, Schnauze
- **Extra:** Keins, Antenne, Hörner, Haare
- **Farben:** Haut, Augen und Akzent (Nase, Ohren-Innenseite, Extra) frei wählbar
- **🎲 Zufall** würfelt eine Figur.

Die Figur wird nur auf deinem Handy gespeichert und ist beim nächsten Start wieder da.

**Eigenes Bild statt Baukasten:** Ein gezeichnetes oder KI-erzeugtes Mustergesicht lädst du unter **📷 Foto-Gesicht**
hoch. Es muss von vorne zu sehen sein und menschliche Proportionen haben, sonst wird kein Gesicht gefunden.

## So bewegt sich die 3D-Figur
- Die App liest aus dem Kamerabild die Drehung deines Kopfes und 52 Mimik-Werte (z. B. Blinzeln, Mund auf, Lächeln).
- Der 3D-Kopf wird an die Stelle deines Kopfes gesetzt, genauso gedreht und so groß wie dein Kopf gezeichnet.
- Übertragen werden: Kopfdrehung, Blinzeln, Blickrichtung, Mund auf/zu, Lächeln, Kussmund und (beim Robo) Augenbrauen.
- Die Figuren sind im Code aus Grundformen gebaut. Es gibt keine Modell-Dateien und keine fremden Lizenzen.

**Grenzen:** Hals, Schultern und sehr lange Haare bleiben sichtbar. Die Mimik ist comichaft, nicht lippengenau.

## So bewegt sich das Foto-Gesicht
- **3D-Kopf** (Schritt 1, standardmäßig an): Aus dem Foto werden die 468 Gesichtspunkte mit Tiefe gelesen. Daraus
  entsteht ein räumlicher Kopf mit der Kopfform der Person auf dem Foto. Er wird live so gedreht, geneigt und verschoben
  wie dein Kopf und mit Tiefenpuffer gezeichnet (Nase verdeckt beim Drehen die Wange, Haare liegen als 3D-Kappe auf dem
  Kopf). Deine Mimik kommt als Abweichung von deiner Ruhehaltung dazu (die App merkt sich, wie dein Gesicht
  entspannt aussieht). Der Mund ist mit dem Mund aus dem Foto gefüllt und wird beim Öffnen dunkler.
  Ohne Haken wird das Foto wie früher flach auf deine eigene Gesichtsform gezogen.
- **Frisur vom Foto übernehmen** (Schritt 1, standardmäßig an): Um das Gesicht kommen drei zusätzliche Ringe, die nach
  oben weit in die Haare reichen. Der Hintergrund des Fotos wird dabei per Personen-Maske durchsichtig, so werden nur
  Haare übertragen. Ohne Haken wird wie früher nur die Gesichtsfläche (Augenbrauen bis Kinn) ersetzt.
- **Bestes Foto:** frontal, neutraler Mund (ein breites Lachen mit Zähnen wird auf deinen Mund gezogen), Haare nicht
  vom Bildrand abgeschnitten, ruhiger heller Hintergrund.
- Die App erkennt 478 Punkte im Gesicht: einmal im Foto und in jedem Kamerabild.
- Das Foto wird in rund 900 Dreiecke zerlegt. Jedes Dreieck folgt live deinen Gesichtspunkten.
- Damit macht das Foto Kopfdrehung, Abstand, Mund, Augenbrauen und Lächeln mit.
- **Mund:** Der Mundinnenraum bleibt frei. Beim Sprechen siehst du deinen echten Mund mit Zähnen, das wirkt natürlicher.
- **Übergänge:** Weicher Rand und automatische Farbanpassung an dein Kamerabild.

**Grenzen:**
- Das ist kein Profi-Deepfake.
- Bei starker Seitenansicht, sehr anderem Licht oder Brille im Foto sieht man den Tausch.
- Am besten frontal in die Kamera schauen.

## Wichtig
- **Einwilligung:** Nur Gesichter von dir selbst oder von Personen, die zugestimmt haben. Keine Promis, keine Fremden.
- **Kennzeichnung:** Beim Foto-Gesicht ist der „Face-Swap“-Hinweis im Video standardmäßig an (bei der 3D-Figur gibt es ihn nicht). TikTok verlangt eine Kennzeichnung
  bei realistisch veränderten Personen. Beim Posten zusätzlich das KI-Label der Plattform setzen.
- **Fremde Videos:** Nur Videos verwenden, bei denen Reaktionen erlaubt sind, und den Original-Account nennen.
- **Ton:** Mit Kopfhörern aufnehmen, sonst nimmt das Mikrofon den Videoton ein zweites Mal auf.
- **Dateiformat:**
  - iPhone (Safari) und aktuelles Chrome erzeugen `.mp4`.
  - Ältere Browser erzeugen `.webm`. TikTok nimmt das an, Instagram nicht.

## Im Browser nutzen (kostenlos)
Kamera und Installation funktionieren nur über HTTPS. GitHub Pages liefert das gratis:
1. In diesem Repo **Settings → Pages:** *Deploy from a branch*, Branch `main`, Ordner `/ (root)`, **Save**.
2. Nach 1–2 Minuten läuft die App unter `https://almaz6380.github.io/Face-Swap/`. Auf dem Handy öffnen und
   installieren (siehe oben).

**Updates:** Wenn du später Dateien änderst, holt sich die installierte App die neue Version beim nächsten Start mit
Internet. Bei Änderungen an `sw.js` die Versionsnummer `VERSION` dort hochzählen.

## iPhone-App (TestFlight) ohne Mac
Die Web-App steckt zusätzlich in einer App-Hülle (Capacitor 6, wie bei Mahjong). Gebaut wird auf GitHub.
- `ios/` ist das Xcode-Projekt, `capacitor.config.json` und `package.json` gehören dazu. Bundle-ID:
  `io.github.almaz6380.facereact`.
- `npm run sync` kopiert die Web-Dateien nach `www/` und in das iOS-Projekt.
- **Simulator-Test** (`.github/workflows/ios-test.yml`, in diesem Repo): baut die App ohne Signierung, startet sie im
  iPhone-Simulator und legt einen Screenshot ab. Braucht keine Schlüssel. Der Simulator hat keine Kamera.
- **TestFlight** (`store/facereact-release.yml`; die Datei gehört nach `.github/workflows/` im Repo
  `almaz6380/mahjong-app`, weil dort die Apple-Schlüssel als Secrets hinterlegt sind): registriert die Bundle-ID, holt ein Signier-Profil per API (`scripts/asc.py`), baut,
  signiert und lädt zu TestFlight hoch.

Einmalig von Hand nötig: die App in App Store Connect anlegen (*Apps → + → Neue App*, Bundle-ID
`io.github.almaz6380.facereact`). Das kann Apples API nicht. Vorher muss der TestFlight-Workflow einmal gelaufen sein,
damit die Bundle-ID zur Auswahl steht.

In der App ersetzt das Teilen-Menü den Speichern-Knopf: Das Video wird in den Zwischenspeicher der App geschrieben und
über das iOS-Teilen-Menü weitergegeben („Video sichern“, TikTok, Instagram).

## Technik
- Eine Datei `index.html`, reines JavaScript.
- 3D-Figur: [three.js](https://threejs.org) r160 (MIT-Lizenz) liegt als `lib/three.module.min.js` im Repo und wird erst
  geladen, wenn die 3D-Figur gewählt ist. Kopfdrehung aus MediaPipes Kopf-Matrix, Mimik aus den Blendshapes. Gezeichnet
  wird ohne Perspektive direkt in Bildpunkten des Kamerabilds.
- Gesichtserkennung: [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
  (`@mediapipe/tasks-vision@0.10.14`, Apache-2.0, liegt unter `lib/mediapipe/` im Repo; es wird nichts von fremden
  Servern geladen). Das Modell `models/face_landmarker.task` (3,7 MB, Apache-2.0)
  liegt im Repo.
- Face-Swap per WebGL: ein Zeichenaufruf für das Foto-Gitter. Umgeklappte Dreiecke werden verworfen
  (Backface-Culling). Weicher Rand über Alpha pro Punkt, Farbangleich über einen Verstärkungsfaktor pro Farbkanal.
- Freistellen: MediaPipe Selfie Segmenter (`models/selfie_segmenter.tflite`, 250 KB, Apache-2.0). Gerechnet wird auf
  einem 256 Pixel breiten Bild, die Maske wird weich hochskaliert und mit dem vorigen Bild gemischt (ruhiger Rand).
  Der Figurenkopf wird erst nach dem Freistellen gezeichnet, damit Ohren und Antenne nicht abgeschnitten werden.
- Aufnahme: Canvas 720×1280 (9:16) + Videoton + Mikrofon über WebAudio gemischt, aufgezeichnet mit `MediaRecorder`.
- Teilen: `navigator.share({ files })`, sonst Download.
- Web-App:
  - `manifest.webmanifest` mit Icons und `share_target`
  - `sw.js`: App-Dateien und Modell vorab speichern; Bibliothek aus dem Speicher, sonst aus dem Netz; Seite selbst
    erst aus dem Netz, damit Updates ankommen
  - geteilte Dateien im Cache `facereact-shared`, letztes Foto im Cache `facereact-user`

## Tests
- `tests/e2e.test.js` spielt alles mit einer künstlichen Kamera durch: Foto, Video, drei Layouts, Aufnahme, Export.
- `tests/figur.test.js` prüft die 3D-Figuren: Vorschau aller Figuren, alle Baukasten-Optionen samt Speicherung, Studio
  mit drei Layouts, Aufnahme, Export und den Wechsel zum Foto-Modus. Aufruf: `node tests/figur.test.js "$PWD/fx"`.
- `tests/pwa.test.js` prüft die Web-App-Funktionen:
  - Chromes eigene Installierbarkeits-Prüfung und das Manifest
  - Offline-Start mit Gesichtserkennung
  - „Letztes Foto verwenden“
  - „Teilen an FaceReact“ per Formular-POST wie beim Android-Teilen-Menü

  Aufruf wie unten, mit `node tests/pwa.test.js "$PWD/fx"`.
Vorbereitung (Playwright und ffmpeg nötig):
```bash
mkdir fx && cd fx
# photo.jpg = ein Porträtfoto (z. B. ein gemeinfreies Gemälde); face.jpg = ein zweites Porträt für die Kamera
ffmpeg -loop 1 -framerate 30 -i face.jpg -t 6 -vf "scale=640:360:force_original_aspect_ratio=increase,crop=640:360,format=yuv420p" cam.y4m
ffmpeg -f lavfi -i "sine=frequency=330:duration=6" mic.wav
ffmpeg -f lavfi -i "testsrc2=size=720x1280:rate=30:duration=5" -f lavfi -i "sine=frequency=550:duration=5" -c:v libvpx-vp9 -c:a libopus -shortest clip.webm
cd .. && (python3 -m http.server 8765 &) && node tests/e2e.test.js "$PWD/fx"
```
Der Test gibt Erkennung, Videoinfo, Ergebnisdatei und Konsolenfehler aus. Screenshots und `out.mp4` landen im
fx-Ordner.

## KI-Server (Ordner `ki/`)
- `ki/app.py`: FastAPI-Server mit InsightFace (Erkennung, inswapper_128) und GPEN-256 (Nachschärfen), alles per ONNX.
  Nur jedes 3. Bild wird neu gemalt, dazwischen wird das letzte Gesicht in die neue Kopflage gesetzt (CPU-tauglich).
- `ki/Dockerfile` + `ki/README.md`: so wie sie sind als **Hugging-Face-Space (Docker, kostenlos, CPU)** hochladen.
  Adresse des Spaces (`https://<name>-<space>.hf.space`) in FaceReact unter 🤖 KI-Gesicht eintragen,
  oder die App mit `?ki=<name>/<space>` öffnen.
- Ablauf: App lädt Foto, Video und ein Bild deines echten Gesichts hoch → Server tauscht nur dieses Gesicht →
  App holt das MP4 ab (auch nach dem Schließen der App, der Auftrag wird gemerkt). Eingaben werden sofort gelöscht,
  Ergebnisse nach 2 Stunden.
- Hinweis: inswapper_128 ist nur für nicht-kommerzielle Nutzung freigegeben.
