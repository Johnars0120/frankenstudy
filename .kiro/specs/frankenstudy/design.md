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
   (debounced) and restored on load; Clear removes them.
8. Samples: `SAMPLES.en` (10-sentence neural-networks lecture) and
   `SAMPLES.zh` (10-sentence 神经网络 lecture) fill all three inputs.

## Honest limits (by design)
- OCR is on demand: Tesseract.js (`chi_sim+eng`) loads from CDN only when
  the OCR button is pressed; the first use needs network, and the user can
  edit the recognised text or paste instead.
- Speech recognition uses the browser's Web Speech API where supported
  (Chrome; audio goes to the browser vendor's service). If unsupported, the
  UI says so and the paste fallback still works.
- No LLM call is made. The optional API-key field is inert in this build.

## Accessibility & layout
- Drop zones are focusable buttons; flashcards flip on click, Enter, or Space.
- `aria-live` status lines for PDF / note / voice / stitch / quiz feedback.
- Grid collapses to one column on narrow screens; contrast is kept readable
  (light text on dark green, amber status text).

## Files
- `index.html`, `styles.css`, `app.js`
- `.kiro/specs/frankenstudy/{requirements,design,tasks}.md`
- `.kiro/steering/{product,tech}.md`, `.kiro/settings/mcp.json`
- `README.md`, `LICENSE` (MIT), `.gitignore` (must NOT ignore `/.kiro`)
