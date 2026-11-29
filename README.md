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

Press **“Stitch study guide”** and you get a summary, key points, flip
flashcards, and a 5-question quiz — all generated locally from *your own*
words. Nothing is uploaded anywhere, no account and no API key are needed.
Two one-click sample lectures (English and 中文) fill all three inputs so
you can try it immediately, and your inputs are saved in the browser so a
refresh does not lose them.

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

## Honest limits

- **OCR is on demand, not magic.** Tesseract.js loads from CDN the first
  time you press “Recognise text (OCR)”, with the `chi_sim+eng` language data
  — that first use needs network. Recognition is local after that, and you
  can always edit the recognised text or paste the note text instead.
- **Speech recognition depends on the browser.** It uses the Web Speech API,
  which is supported in Chrome (where the recognition service runs in the
  cloud — audio goes to the browser vendor, not to us). If the API is
  unavailable, the app says so and the paste fallback still works.
- **No LLM call.** The study guide is extractive (top-scored sentences from
  your inputs). The optional API-key field on the page is inert — it is
  never sent anywhere by this page.
- **No server.** There is no backend, no account, and no upload. Quiz source
  sentences are shown only after you check your answers, so they cannot give
  the answer away while you are answering.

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

## Project structure

```
index.html          UI: three input cards, stitch bar, study-guide output
styles.css          Dark Frankenstein theme
app.js              PDF parsing, voice recording, extractive stitching, quiz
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
