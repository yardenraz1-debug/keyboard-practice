---
title: Sheet Music Scanner
emoji: 🎼
colorFrom: purple
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
license: agpl-3.0
---

# Sheet music scanner

Photos of sheet music → MusicXML, for the keyboard practice app ("יומן נגינה").
Built on [homr](https://github.com/liebharc/homr) (AGPL-3.0). Source of this Space: `app.py` and `Dockerfile` in this repository.

- `POST /scan` with one or more images (form field `pages`) → `{"id": ...}`
- `GET /scan/{id}` → status, page progress, and the MusicXML when done.
