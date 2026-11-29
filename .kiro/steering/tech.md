# FrankenStudy — Tech steering

- Static only: HTML + CSS + vanilla JS. No framework, no build step, no backend.
- External libraries load only when needed: pdf.js via CDN for PDF text
  extraction, Tesseract.js via CDN only when the OCR button is pressed
  (`chi_sim+eng`). Speech transcription uses the browser's built-in Web
  Speech API — no key, no server of ours; in Chrome the audio goes to the
  browser vendor's service, and the UI must say so. If any of these fail to
  load, the app must still work from pasted text.
- All processing is client-side. No fetch to any API, no analytics, no upload.
- No secrets in the repo. The optional API-key input is never read by any
  network call in this build; do not add a call that sends it anywhere.
- Keep functions small and testable: `splitSentences`, `scoreSentences`,
  `makeFlashcards`, `makeQuiz`, `topKeywords` are exported for Node checks.
- Keep `/.kiro` in version control. `.gitignore` must never ignore it.
