# FrankenStudy — Requirements (Kiro spec)

## Purpose
FrankenStudy is a Kiroween 2026 Frankenstein-category entry. It stitches three
inputs that normally never work together — a lecture PDF, a photo of handwritten
notes, and a voice recording — into one study guide (summary, key points,
flashcards, 5-question quiz).

## User
Zhu Zhongqi (JohnarsZhu, GitHub Johnars0120), junior AI major, Chengdu
University of Information Technology. Solo entrant, student.

## Functional requirements
- R1. The app must run as a static web app with no backend and no account.
- R2. Lecture PDF: drag-drop or file picker; extract text client-side with
  pdf.js; if extraction fails or text is too short, the user can paste text.
- R3. Handwritten notes: upload a photo, show a preview. This build does NOT
  run OCR in the browser; the note text used for the guide is text the user
  types or pastes, and the UI must say that plainly.
- R4. Voice: record with MediaRecorder or upload an audio file, with playback.
  This build does NOT run speech recognition in the browser; the transcript
  used for the guide is text the user types or pastes, and the UI must say so.
- R5. Stitch: one button combines all supplied inputs into a study guide.
  At least one non-empty input is required; fewer than 3 sentences is an
  error with a clear message.
- R6. Study guide must contain: a summary (top scored sentences), key points,
  up to 6 flashcards (click to flip), and a 5-question fill-in-the-blank quiz
  with checkable answers and a score.
- R7. Generation is client-side, extractive, deterministic apart from quiz
  option shuffling. No paid API or API key is required. An optional API-key
  field may be present but must never be sent anywhere by this page.
- R8. The guide can be downloaded as Markdown.
- R9. No secrets, no API keys, and no fake demo data that pretends to be a
  real lecture. Empty state must be honest about what is missing.
- R10. The repo must contain a `/.kiro` directory at the root (not git-ignored),
  an open-source LICENSE, and a README explaining how Kiro was used.

## Non-functional requirements
- N1. Works offline in the browser except for the pdf.js CDN (graceful
  fallback to pasted text when the CDN is unavailable).
- N2. Dark, readable Halloween / Frankenstein styling; keyboard-accessible
  flashcards and drop zones; responsive down to 360px wide.
- N3. All file processing is local; no upload to any server.
