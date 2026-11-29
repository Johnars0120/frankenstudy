# FrankenStudy — Design (Kiro spec)

## Architecture
Static single-page app, three files, no build step, no backend:
- `index.html` — structure, three input cards, stitch bar, output section.
- `styles.css` — dark Frankenstein theme (deep green, stitched borders, monster SVG avatar).
- `app.js` — all logic. `pdf.js` from CDN is the only external dependency, and only for PDF text extraction.

## Stitching algorithm (extractive, client-side)
1. Collect non-empty texts from PDF, notes, voice transcript.
2. Split into sentences (`splitSentences`), score each sentence by the
   frequency of its non-stopwords across the whole corpus (`scoreSentences`).
3. Summary = top 3 scored sentences. Key points = top 6 scored sentences.
4. Flashcards (`makeFlashcards`): definition sentences first
   ("X is / are / refers to / means …" → "What is X?"), then top keyword
   pairs from the highest-scored sentences, capped at 6.
5. Quiz (`makeQuiz`): for the top sentences, blank out one frequent keyword
   (≥4 letters), offer it plus 3 distractors drawn from the corpus top
   keywords, shuffled. Capped at 5 questions. Answers are checked locally.

## Honest limits (by design)
- No in-browser OCR: note photos are previewed only; note text is pasted.
- No in-browser speech recognition: voice is recorded/played back only;
  transcript is pasted. Both limits are stated in the UI and in the README.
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
