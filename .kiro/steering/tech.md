# FrankenStudy — Tech steering

- Static only: HTML + CSS + vanilla JS. No framework, no build step, no backend.
- External libraries load only when needed: pdf.js via CDN for PDF text
  extraction, Tesseract.js via CDN only when the OCR button is pressed
  (`chi_sim+eng`), Transformers.js Whisper tiny via CDN only when the
  audio-file transcription button is pressed. Speech transcription uses the
  browser's built-in Web Speech API — no key, no server of ours; in Chrome
  the audio goes to the browser vendor's service, and the UI must say so.
  If any of these fail to load, the app must still work from pasted text.
- All processing is client-side, except the two opt-in cases the user
  explicitly triggers: the LLM endpoint the user configures (key sent only
  there, only when Enhance is pressed) and Chrome's speech service for
  live-mic transcription. No analytics, no other upload.
- No secrets in the repo. The optional API-key input is stored only in the
  user's browser localStorage and is sent only to the user-configured
  OpenAI-compatible endpoint when the user presses “Enhance with LLM”.
  Never hardcode a key, never log one, never call any endpoint on page load.
- Keep functions small and testable: `splitSentences`, `scoreSentences`,
  `makeFlashcards`, `makeQuiz`, `topKeywords` are exported for Node checks.
- Keep `/.kiro` in version control. `.gitignore` must never ignore it.
