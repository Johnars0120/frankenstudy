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
  option shuffling. No paid API or API key is required for the extractive
  guide. An optional “Enhance with LLM” action may call a user-configured
  OpenAI-compatible chat completions endpoint (default
  `https://api.openai.com/v1/chat/completions`, model default `gpt-4o-mini`,
  both editable): the key is stored only in browser localStorage, sent only
  to the configured endpoint and only when the user presses Enhance, only
  the stitched sentences are sent, the result is labelled AI-enhanced and
  shown beside the extractive summary, and without a key the button is
  disabled with an explanation. No endpoint is called on page load.
- R8. The guide can be downloaded as Markdown, including the summary, key
  points, flashcards (front → back), quiz (question, options, answer) and sources.
- R14. Audio-file transcription: a “Transcribe audio file” button first
  tries Transformers.js Whisper tiny (`Xenova/whisper-tiny`) from CDN on
  demand, running locally in the browser with progress shown, decoding and
  resampling the uploaded file to 16 kHz mono, and appending the transcript
  to the voice-text box for editing. If local Whisper fails and the user
  has set an API key (the same key/endpoint fields the LLM panel uses),
  the app must automatically retry via the configured endpoint's
  `/audio/transcriptions` (base URL derived by stripping a trailing
  `/chat/completions` if present; transcription model default `whisper-1`,
  editable; language from the transcribe selector, zh → `zh`, en → `en`,
  otherwise omitted), with clear status at each step. A “Prefer API
  transcription” checkbox (default off) must skip local Whisper and go
  straight to the API when a key is set. Files over 25 MB must be refused
  with a clear message. If no key is set, no request must be sent; if the
  API also fails, the error must be shown plainly and existing text kept.
  No transcript may ever be faked. Live-mic Web Speech transcription (R4)
  keeps working.
- R15. Saved guides: after stitching, the user can save the guide under an
  editable title (auto-suggested from the first summary sentence). Saved
  guides are listed with date and source counts, can be searched by title
  or keyword, loaded back, or deleted. They persist in localStorage across
  reloads.
- R16. Anki export: the current guide's flashcards can be exported as a
  tab-separated `.txt` (front TAB back, one card per line) for Anki import,
  in addition to the Markdown download (R8).
- R17. Spaced review: each flashcard has Know / Don't know buttons. Know
  steps the next-review date forward (+1, +3, +7 days, then up to +30 days);
  Don't know marks the card due today. Review state is stored in
  localStorage and the page shows a “Due for review” count and list.
- R18. Backup / restore: an “Export all data” button downloads one JSON file
  (format `frankenstudy-backup`, version 1, with the export date) containing
  the saved guides (R15), the review data (R17), the current inputs, and the
  LLM settings without the API key. An “Import data” file picker reads a
  backup back: the file must be validated before anything is applied — a
  file that is not valid JSON, has the wrong format or version, or contains
  a malformed guide or review entry is refused with a clear error and
  nothing is changed. If saved guides already exist and the backup contains
  guides, the app must ask for confirmation (native confirm dialog) before
  replacing them. Import restores the guides, review data, inputs, and LLM
  settings; it never changes the current API key.
- R19. Tests in the repo + CI: `tests/run.js` contains Node unit tests for
  the pure functions in `app.js` (splitting, scoring, flashcards, quiz,
  Anki export, review scheduling, LLM/audio helpers, backup validation),
  runnable with plain `node tests/run.js` (or `npm test`) with no extra
  dependencies and no network. A GitHub Actions workflow
  (`.github/workflows/test.yml`) runs `node --check app.js` and `npm test`
  on every push / pull request to `main`.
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
  first use only; Whisper needs network on first use (library + model) and
  a WebAssembly-capable browser; speech transcription needs a supporting
  browser. The LLM enhancement needs a user-supplied key and network to the
  configured endpoint, and is always optional. The audio API fallback needs
  the same key and sends only the uploaded audio file, only on an explicit
  transcribe press after local Whisper fails (or when “Prefer API
  transcription” is ticked).
- N2. Dark, readable Halloween / Frankenstein styling; keyboard-accessible
  flashcards and drop zones; responsive down to 360px wide.
- N3. All file processing is local; no upload to any server except the three
  opt-in cases the user explicitly triggers (the configured LLM endpoint,
  the audio API fallback for uploaded audio, and the browser vendor's speech
  service for live-mic transcription). A backup file is written only when
  the user presses Export, and it never contains the API key.
- N4. The repo ships its own tests (`tests/run.js`, no dependencies) and CI
  (`.github/workflows/test.yml`); the static site has no build step.
