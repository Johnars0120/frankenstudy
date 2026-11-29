# FrankenStudy — Product steering

FrankenStudy is for a university student who has lecture material in three
incompatible forms: a PDF, handwriting on paper, and a voice memo. The product
promise is simple: feed the monster all three, get one study guide back.

Rules:
- The student is the judge. The guide must be traceable to their own words —
  every quiz question shows its source sentence after the user checks answers,
  so the source cannot give the answer away while answering.
- Never invent lecture content. If there is not enough text, say so instead
  of generating plausible-sounding filler.
- Never pretend a capability exists. OCR and speech recognition are real but
  have limits (OCR loads on demand, speech needs a supporting browser): the
  UI must say what happened and always offer the paste fallback.
- Chinese input must work as well as English: splitting, keywords, flashcards
  and quiz must all be generated from Chinese text, not empty.
- One click to stitch, one click to flip a flashcard, one click to check a quiz.
- Frankenstein theme is a costume, not a barrier: dark and spooky, but the
  text must stay readable at a glance.
