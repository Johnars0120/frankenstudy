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
- R3. Handwritten notes: upload a photo, show a preview. An “Recognise text
  (OCR)” button loads Tesseract.js from CDN only when pressed, recognises the
  photo with `chi_sim+eng`, shows progress, and puts the recognised text into
  the note-text box for editing. If OCR is unavailable or fails, the UI must
  say so clearly and the paste fallback must still work.
- R4. Voice: record with MediaRecorder or upload an audio file, with playback.
  A “Transcribe speech” button with a language selector (zh-CN / en-US) uses
  the browser Web Speech API, appends the recognised transcript to the
  transcript box, and shows status while listening. If the API is unsupported
  or fails, the UI must say so clearly and the paste fallback must still work.
- R5. Stitch: one button combines all supplied inputs into a study guide.
  At least one non-empty input is required; fewer than 3 sentences is an
  error with a clear message.
- R6. Study guide must contain: a summary (top scored sentences), key points,
  up to 6 flashcards (click to flip), and a 5-question fill-in-the-blank quiz
  with checkable answers and a score. Quiz source sentences must be hidden
  until the user presses “Check answers”.
- R7. Generation is client-side, extractive, deterministic apart from quiz
  option shuffling. No paid API or API key is required. An optional API-key
  field may be present but must never be sent anywhere by this page.
- R8. The guide can be downloaded as Markdown, including the summary, key
  points, flashcards (front → back), quiz (question, options, answer) and sources.
- R9. No secrets, no API keys, and no fake demo data that pretends to be a
  real lecture. Empty state must be honest about what is missing.
- R10. The repo must contain a `/.kiro` directory at the root (not git-ignored),
  an open-source LICENSE, and a README explaining how Kiro was used.
- R11. Sample lectures: one-click buttons load a full English sample
  (neural-networks lecture, exam tips, voice transcript) and a full Chinese
  sample (神经网络, at least 8 sentences, with exam tips and a transcript),
  filling all three inputs so Stitch works immediately.
- R12. Persistence: inputs are saved to localStorage on Stitch and on change
  (debounced) and restored on page load; Clear removes the saved inputs.
- R13. Chinese support: sentence splitting handles `。！？；` as well as
  `.!?`; keywords are scored from Chinese character bigrams (CJK characters
  must not be stripped); definition flashcards handle `X是…` / `X是指…`
  with the same short-subject rule as English; quiz blanks use whole Chinese
  terms, never half a word. The UI stays in English.

## Non-functional requirements
- N1. Works offline in the browser except for the pdf.js CDN (graceful
  fallback to pasted text when the CDN is unavailable). OCR needs network on
  first use only; speech transcription needs a supporting browser.
- N2. Dark, readable Halloween / Frankenstein styling; keyboard-accessible
  flashcards and drop zones; responsive down to 360px wide.
- N3. All file processing is local; no upload to any server.
