---
title: FaceReact KI
emoji: 🎭
colorFrom: indigo
colorTo: pink
sdk: docker
app_port: 7860
pinned: false
short_description: Echt aussehender Gesichtstausch für FaceReact-Reaktionsvideos
---

# FaceReact KI-Server

Tauscht in einem fertigen FaceReact-Reaktionsvideo **nur dein Gesicht** gegen das Gesicht aus einem Foto.
Gesichter im TikTok-/Instagram-Video bleiben unverändert (die App schickt ein Bild deines echten Gesichts mit,
der Server tauscht nur das passende Gesicht). Ton bleibt erhalten.

- KI: InsightFace (Erkennung + inswapper_128) und GPEN-256 zum Nachschärfen, alles per ONNX auf der CPU.
- Kostenloser Hugging-Face-Space (2 CPU-Kerne): etwa **15 Minuten Rechenzeit pro Minute Video**.
  Mit Grafikkarte (`SWAP_EVERY=1`) geht es in Echtzeit.
- Eingaben werden nach dem Rechnen sofort gelöscht, das Ergebnis nach 2 Stunden.
- Hinweis: Das Modell inswapper_128 ist nur für nicht-kommerzielle Nutzung freigegeben.

API: `POST /jobs` (photo, video, ref, enhance) → `{id}` · `GET /jobs/{id}` → Fortschritt · `GET /jobs/{id}/result` → MP4
