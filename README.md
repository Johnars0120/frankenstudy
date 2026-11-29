# FrankenStudy 🧟

**Kiroween 2026 · Frankenstein category**

FrankenStudy stitches three inputs that normally never work together into one
study guide:

1. **A lecture PDF** — text extracted in your browser with pdf.js.
2. **A photo of handwritten notes** — previewed in the app, and readable with
   one click: “Recognise text (OCR)” runs Tesseract.js in your browser
   (Chinese + English), loaded from CDN only when you press the button.
3. **A voice recording** — recorded or uploaded, with playback, and
   transcribable live with your browser's built-in speech recognition
   (Chinese zh-CN / English en-US) via the “Transcribe speech” button.
   Uploaded audio files can also be transcribed locally with Whisper
   (see “Honest limits” — this depends on your browser). If local Whisper
   cannot run and you have added your own API key, the app automatically
   retries through your configured endpoint's audio API instead.

Press **“Stitch study guide”** and you get a summary, key points, flip
flashcards, and a 5-question quiz — all generated locally from *your own*
words. Nothing is uploaded anywhere, no account and no API key are needed.
Two one-click sample lectures (English and 中文) fill all three inputs so
you can try it immediately, and your inputs are saved in the browser so a
refresh does not lose them.

You can also **save a guide** (with a title, searchable, reloadable),
**export flashcards to Anki** (tab-separated `.txt`), and **review
flashcards** with Know / Don't know buttons and a next-review date. An
optional **“Enhance with LLM”** action can polish the summary using a
model of your choice — only if you paste your own API key; without a key
the button is disabled and the local guide still works fully (see
“Optional LLM enhancement” below).

## The Frankenstein concept

Each input is a body part from a different creature: the PDF is the brain
(structured lecture text), the handwritten notes are the hands (what you
actually wrote down), the voice memo is the voice (what the lecturer said).
The stitcher sews them into one living guide, and every quiz question shows
the source sentence it came from, so you can check the stitches.

## How Kiro was used

This project was built spec-first, the way Kiro is meant to be used:

- **Specs** in `.kiro/specs/frankenstudy/` — `requirements.md` (what the app
  must do, including its honest limits), `design.md` (architecture and the
  extractive stitching algorithm), `tasks.md` (the build checklist).
- **Steering** in `.kiro/steering/` — `product.md` (never invent lecture
  content; trace everything to the student's own words) and `tech.md`
  (static only, no secrets, keep `/.kiro` in version control).
- **Hooks / MCP** — `.kiro/settings/mcp.json` documents the local filesystem
  MCP server Kiro uses to read and write this project. No remote MCP server
  is needed to run the app.
- The app itself was written to those specs: the stitching logic is plain,
  testable JavaScript in `app.js` (`splitSentences`, `scoreSentences`,
  `makeFlashcards`, `makeQuiz`).

## Chinese support

The stitcher works in Chinese as well as English: sentence splitting handles
`。！？；` as well as `.!?`, keywords are scored from Chinese character
bigrams, definition flashcards handle `X是…` / `X是指…` (for example
“什么是过拟合？”), and quiz blanks use whole Chinese terms (for example
`过拟合`, `验证集`) instead of splitting a word in half. The UI stays in
English; only the lecture content can be Chinese. Try “Load sample lecture
(中文)” for a full Chinese example.

## Learning features

- **Saved guides.** After stitching, press “Save this guide”. The title is
  suggested from the first summary sentence and is editable. Saved guides
  are listed with their date and source counts, can be searched by title or
  keyword, loaded back, or deleted. They live in the browser's
  `localStorage` — no account, no server.
- **Anki export.** “Export flashcards (.txt)” downloads a tab-separated file
  (front `TAB` back, one card per line) that Anki can import directly.
  The Markdown download (summary + key points + flashcards + quiz) still
  works as before.
- **Spaced review.** Every flashcard has **Know** / **Don't know** buttons.
  Know moves the next-review date forward (+1, +3, +7 days, then up to
  +30 days); Don't know marks it due today. The page shows a “Due for
  review” count and list, stored in `localStorage`.
- **Backup / restore.** Saved guides and review history live only in this
  browser, so “Export all data (.json)” downloads one JSON backup file
  (format `frankenstudy-backup`, version 1, with the export date) and
  “Import data” reads it back — on this computer or another one. The file
  is validated before anything is applied (a malformed file is refused with
  a clear error and nothing is changed), and if you already have saved
  guides, the app asks for confirmation before replacing them. Your API
  key is **never** in the backup file.

## Optional LLM enhancement

The extractive guide is the default and needs nothing. If you want a
polished version, paste your own API key into the “LLM API key (optional)”
field, check the endpoint and model (defaults: OpenAI-compatible chat
completions at `https://api.openai.com/v1/chat/completions`, model
`gpt-4o-mini` — both editable), then press **“Enhance with LLM”**. Rules:

- The key is stored **only in your browser's `localStorage`** and is never
  committed, never logged, and never sent anywhere except the endpoint you
  configured — and only when you press the button.
- Only the stitched sentences from your own inputs are sent; nothing else.
- The result is shown **labelled “AI-enhanced” next to the extractive
  summary**, so you can compare. If the call fails, the error is shown and
  the extractive guide stays.
- Without a key the button is disabled with an explanation. No call is
  ever made on page load, and there is no built-in key.

The same key and endpoint are also used for the uploaded-audio
transcription fallback. If local Whisper fails, the app retries by POSTing
the audio file (multipart, with the transcription model — default
`whisper-1`, editable — and the language from the transcribe selector) to
your endpoint's `/audio/transcriptions` (the base URL is derived from the
endpoint above by stripping a trailing `/chat/completions` if present).
Ticking “Prefer API transcription” skips local Whisper and goes straight
to the API. Cost at the default OpenAI endpoint is about $0.006 per
minute of audio; other endpoints may differ. Files over 25 MB are
rejected with a clear message, since the audio API rejects them.

## Honest limits

- **OCR is on demand, not magic.** Tesseract.js loads from CDN the first
  time you press “Recognise text (OCR)”, with the `chi_sim+eng` language data
  — that first use needs network. Recognition is local after that, and you
  can always edit the recognised text or paste the note text instead.
- **Speech recognition depends on the browser.** It uses the Web Speech API,
  which is supported in Chrome (where the recognition service runs in the
  cloud — audio goes to the browser vendor, not to us). If the API is
  unavailable, the app says so and the paste fallback still works.
- **Uploaded-audio transcription (Whisper) is best-effort, with an API
  fallback.** “Transcribe audio file” first tries Transformers.js Whisper
  tiny (`Xenova/whisper-tiny`) from CDN on demand and runs it locally in
  your browser, with progress shown. It needs network on first use
  (library + ~40 MB model), a modern browser with WebAssembly, and a few
  minutes on the first run. In our headless test browser the ONNX Runtime
  WebAssembly backend failed to initialise, so local file transcription
  could **not** be verified there. If local Whisper fails and you have
  added an API key, the app automatically retries via your configured
  endpoint's `/audio/transcriptions` (about $0.006/min at the default
  OpenAI endpoint); the audio file is sent only to that endpoint, only
  when you press Transcribe. With no key, the app says so plainly and
  pasting a transcript always works. No transcript is ever faked.
- **The LLM enhancement is optional and costs whatever your key costs.**
  The model can only rephrase the sentences you give it; it is instructed
  not to invent facts, but always check the result against your lecture —
  the extractive summary beside it is the ground truth.
- **No server.** There is no backend, no account, and no upload (except
  the three opt-in cases above: the LLM endpoint you configure, the audio
  API fallback for uploaded audio when local Whisper fails and you have
  added a key, and Chrome's speech service for live-mic transcription). Quiz source sentences are
  shown only after you check your answers, so they cannot give the answer
  away while you are answering.

## How to run

No build step, no backend:

```bash
# Option 1 — just open it
open index.html        # or double-click index.html in your file manager

# Option 2 — serve it statically (needed for full PDF support in some browsers)
python3 -m http.server 8000
# then open http://localhost:8000
```

PDF text extraction uses the pdf.js CDN. If you are offline, that step is
skipped — paste the lecture text into the PDF text box instead and the
stitcher works the same way. OCR also needs network on first use (see above);
speech transcription needs a browser that supports the Web Speech API.

## Tests

No dependencies, no network, no build step:

```bash
node --check app.js
npm test            # runs node tests/run.js — unit tests for the pure
                    # functions in app.js (splitting, scoring, flashcards,
                    # quiz, Anki export, review scheduling, LLM/audio
                    # helpers, backup validation)
```

Every push to `main` also runs these checks in GitHub Actions
(`.github/workflows/test.yml`).

## Project structure

```
index.html          UI: three input cards, stitch bar, study-guide output
styles.css          Dark Frankenstein theme
app.js              PDF parsing, voice recording, extractive stitching, quiz
tests/run.js        Node unit tests for the pure functions in app.js
package.json        "test": "node tests/run.js" (no dependencies, no build)
.github/workflows/test.yml   CI: node --check + npm test on push to main
.kiro/
  specs/frankenstudy/  requirements.md, design.md, tasks.md
  steering/            product.md, tech.md
  settings/mcp.json    local filesystem MCP documentation
README.md
LICENSE             MIT
.gitignore          does NOT ignore /.kiro
```

## Author

Zhu Zhongqi (JohnarsZhu) — junior AI major, Chengdu University of
Information Technology. GitHub: [Johnars0120](https://github.com/Johnars0120)
