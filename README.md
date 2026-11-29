# FrankenStudy 🧟

**Kiroween 2026 · Frankenstein category**

FrankenStudy stitches three inputs that normally never work together into one
study guide:

1. **A lecture PDF** — text extracted in your browser with pdf.js.
2. **A photo of handwritten notes** — previewed in the app.
3. **A voice recording** — recorded or uploaded, with playback.

Press **“Stitch study guide”** and you get a summary, key points, flip
flashcards, and a 5-question quiz — all generated locally from *your own*
words. Nothing is uploaded anywhere, no account and no API key are needed.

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

## Honest limits

- **No OCR in this build.** A note photo is previewed, but the text used
  for the guide is text you type or paste. The UI says this on the card.
- **No speech recognition in this build.** Voice is recorded / played back,
  but the transcript used for the guide is text you type or paste. The UI
  says this on the card.
- **No LLM call.** The study guide is extractive (top-scored sentences from
  your inputs). The optional API-key field on the page is inert — it is
  never sent anywhere by this page.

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
stitcher works the same way.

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
