# FrankenStudy — Design (Kiro spec)

## Architecture
Static single-page app, three files, no build step, no backend:
- `index.html` — structure, three input cards, stitch bar, output section.
- `styles.css` — dark Frankenstein theme (deep green, stitched borders, monster SVG avatar).
- `app.js` — all logic. External libraries are loaded only when needed:
  pdf.js from CDN for PDF text extraction, Tesseract.js from CDN only when
  the OCR button is pressed, and the browser's built-in Web Speech API for
  live transcription. No server is ever contacted by the app itself.

## Stitching algorithm (extractive, client-side)
1. Collect non-empty texts from PDF, notes, voice transcript.
2. Split into sentences (`splitSentences`): English `.!?` and Chinese
   `。！？；` are both terminators, so a Chinese paragraph splits into real
   sentences instead of one giant sentence.
3. Tokenise (`words`): English words (stopwords removed) plus Chinese
   character bigrams. Score each sentence by the frequency of its tokens
   across the whole corpus (`scoreSentences`).
4. Summary = top 3 scored sentences. Key points = top 6 scored sentences.
5. Flashcards (`makeFlashcards`): definition sentences first, but only when
   the subject is a short noun phrase at the start of the sentence
   (2–40 chars English, 2–20 chars Chinese, no comma/semicolon, not
   starting with If/When/This/It or 如果/当/这). English: "X is / are /
   refers to / means …" → "What is X?". Chinese: "X是… / X是指…" →
   "什么是X？". Then top keyword pairs from the highest-scored sentences,
   capped at 6. The old bug that produced "What is If the loss goes down,
   the weights?" is excluded by the subject rule.
6. Quiz (`makeQuiz`): for the top sentences, blank out one frequent keyword
   (≥4 letters English, or a whole Chinese term such as 过拟合 / 验证集 —
   never half a word), offer it plus 3 distractors drawn from the corpus top
   keywords, shuffled. Capped at 5 questions. Answers are checked locally;
   the source sentence for each question is revealed only after checking.
7. Persistence: inputs are saved to localStorage on Stitch and on change
   (debounced) and restored on load; Clear removes them. Saved guides are
   kept in a separate localStorage key (`frankenstudy.guides.v1`) with title,
   date, source counts, and the guide's summary/key points/flashcards/quiz.
   Review state lives in `frankenstudy.review.v1` keyed by flashcard front,
   storing the step (0–4) and the next-review date (ISO). Know steps +1/+3/
   +7/+30 days, Don't know resets to today. Anki export is built by
   `buildAnkiTsv` (front TAB back, one line per card).
8. Samples: `SAMPLES.en` (10-sentence neural-networks lecture) and
   `SAMPLES.zh` (10-sentence 神经网络 lecture) fill all three inputs.
9. Optional LLM enhance (`runEnhance`, `buildLlmRequest`): reads the key,
   endpoint, and model from the UI/localStorage; if no key, the button is
   disabled. On press it POSTs only the stitched sentences to the configured
   chat-completions endpoint with a system prompt that forbids inventing
   facts, and renders the reply labelled AI-enhanced beside the extractive
   summary. Failures show the error and keep the extractive guide. No call
   on page load; the key is never logged or committed.
10. Audio-file transcription (`runWhisperFile`): the Transformers.js bundle
    is an ES module, so it is loaded with dynamic `import()` (a classic
    `<script>` tag fails with "Unexpected token 'export'"). The Whisper tiny
    pipeline runs locally with progress callbacks; the uploaded file is
    decoded with AudioContext and resampled to 16 kHz mono before inference.
    The transcript is appended to the voice-text box for editing.
11. Audio API fallback (`runApiTranscription`, `audioApiBase`,
    `audioTranscriptionsUrl`, `transcriptionLanguage`): if local Whisper
    throws and a key is set, the app POSTs the file as multipart/form-data
    (`file`, `model`, optional `language`) to the configured endpoint's
    `/audio/transcriptions`, with `Authorization: Bearer <key>` and no
    manually-set Content-Type (the browser adds the multipart boundary).
    The base URL is derived from the LLM endpoint by stripping a trailing
    `/chat/completions`. The transcription model defaults to `whisper-1`
    and is editable; a “Prefer API transcription” checkbox (default off)
    skips local Whisper. Files over 25 MB (`MAX_AUDIO_BYTES`) are refused
    before any attempt. With no key, no request is ever sent. Both
    failures are reported plainly and existing text is kept.
12. Backup / restore (`buildBackupData`, `validateBackupData`,
    `exportAllData`, `importDataFile`): Export downloads one JSON file
    (`frankenstudy-backup`, version 1, with `exportedAt`) holding the saved
    guides, the review store, the current inputs, and the LLM settings
    minus the API key — the key is never serialised. Import parses the file
    and runs `validateBackupData` first (format, version, guides list with
    id/title/summary/cards-with-front-and-back/quiz, review entries with
    front/due); any failure refuses the file and changes nothing. If saved
    guides already exist and the backup has guides, a native `confirm()`
    asks before replacing them. On success the stores are written, inputs
    and LLM fields are restored (key untouched), and the saved-guides and
    due lists re-render.
13. Tests in the repo: `tests/run.js` requires `app.js` with a minimal DOM
    + localStorage stub (the app wires listeners at load time) and asserts
    the pure exported functions only — no network, no dependencies. CI
    (`.github/workflows/test.yml`) runs `node --check app.js` and `npm
    test` on push / pull request to `main`. The site itself has no build
    step; `package.json` only defines the `test` script.

## Honest limits (by design)
- OCR is on demand: Tesseract.js (`chi_sim+eng`) loads from CDN only when
  the OCR button is pressed; the first use needs network, and the user can
  edit the recognised text or paste instead.
- Speech recognition uses the browser's Web Speech API where supported
  (Chrome; audio goes to the browser vendor's service). If unsupported, the
  UI says so and the paste fallback still works.
- Uploaded-audio transcription is best-effort: Whisper tiny runs locally via
  Transformers.js + ONNX Runtime WebAssembly, needs network on first use
  (library + ~40 MB model) and a WebAssembly-capable browser. In our
  headless test browser the ONNX Runtime wasm backend failed to initialise,
  so local file transcription could not be verified there; the app reports
  the failure honestly and never fakes a transcript. If a key is set, the
  app retries automatically through the configured endpoint's audio API
  (about $0.006/min at the default OpenAI endpoint); with no key, no
  request is sent and the paste fallback still works.
- The LLM enhancement is optional: without a user-supplied key the button is
  disabled; the key is stored only in the browser and sent only to the
  user-configured endpoint on an explicit press; the model is instructed not
  to invent facts, and its output is always shown beside the extractive
  summary for comparison.

## Accessibility & layout
- Drop zones are focusable buttons; flashcards flip on click, Enter, or Space.
- `aria-live` status lines for PDF / note / voice / stitch / quiz feedback.
- Grid collapses to one column on narrow screens; contrast is kept readable
  (light text on dark green, amber status text).

## Files
- `index.html`, `styles.css`, `app.js`
- `tests/run.js` (Node unit tests, no dependencies), `package.json` (`test` script only)
- `.github/workflows/test.yml` (CI: `node --check app.js` + `npm test` on push/PR to main)
- `.kiro/specs/frankenstudy/{requirements,design,tasks}.md`
- `.kiro/steering/{product,tech}.md`, `.kiro/settings/mcp.json`
- `README.md`, `LICENSE` (MIT), `.gitignore` (must NOT ignore `/.kiro`)
