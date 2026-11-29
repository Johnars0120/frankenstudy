# FrankenStudy — Tasks (Kiro spec)

- [x] 1. Scaffold static app: `index.html`, `styles.css`, `app.js` — three input cards, stitch bar, output section.
- [x] 2. Implement PDF upload / drag-drop with pdf.js extraction and pasted-text fallback.
- [x] 3. Implement note-photo upload with preview; note text via pasted text (no OCR — stated in UI).
- [x] 4. Implement voice recording (MediaRecorder) and audio upload with playback; transcript via pasted text (no STT — stated in UI).
- [x] 5. Implement extractive stitching: summary, key points, flashcards, 5-question quiz, score check, Markdown download.
- [x] 6. Apply Frankenstein / Halloween theme, monster avatar, responsive + keyboard-accessible UI.
- [x] 7. Add `/.kiro` specs, steering, and MCP settings; README; MIT LICENSE; `.gitignore` that does not ignore `/.kiro`.
- [x] 8. Test locally: load `index.html`, run the stitcher on sample text, verify summary / flashcards / quiz and the download.
- [x] 11. Quick fixes: flashcard subject rule (no "What is If…"), quiz source hidden until checked, Markdown download includes flashcards + quiz, English + Chinese sample lectures, localStorage persistence.
- [x] 12. Real inputs: OCR button (Tesseract.js, lazy CDN load, `chi_sim+eng`, progress + fallback) and speech transcription (Web Speech API, zh-CN / en-US selector, fallback message).
- [x] 13. Chinese support: sentence splitting on `。！？；`, CJK bigram keywords, Chinese definition flashcards (`什么是X？`), whole-term quiz blanks.
- [x] 14. Docs: README honest-limits section, requirements R3/R4/R6/R8/R11–R13, design algorithm, and steering updated for the new features.
- [x] 15. Test: Node unit tests (English + Chinese samples, flashcard regression, quiz, splitting, tokenisation) and headless-browser tests (sample buttons, stitch, quiz reveal, download, persistence, OCR/speech fallbacks) — all passing before push.
- [ ] 9. (User) Create the public GitHub repo and push this folder — do NOT do this in the local build step.
- [ ] 10. (User) Record a <3-minute public YouTube demo and submit on Devpost before Dec 4, 14:00 PT (Dec 5, 06:00 Beijing).
