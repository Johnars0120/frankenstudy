# FrankenStudy — Tech steering

- Static only: HTML + CSS + vanilla JS. No framework, no build step, no backend.
- One external dependency: pdf.js via CDN, used only for PDF text extraction.
  If it fails to load, the app must still work from pasted text.
- All processing is client-side. No fetch to any API, no analytics, no upload.
- No secrets in the repo. The optional API-key input is never read by any
  network call in this build; do not add a call that sends it anywhere.
- Keep functions small and testable: `splitSentences`, `scoreSentences`,
  `makeFlashcards`, `makeQuiz`, `topKeywords` are exported for Node checks.
- Keep `/.kiro` in version control. `.gitignore` must never ignore it.
