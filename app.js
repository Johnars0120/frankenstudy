/* FrankenStudy — client-side stitching.
   The study guide itself is generated locally: PDF text uses pdf.js (CDN),
   OCR uses Tesseract.js (loaded from CDN only when you press the OCR
   button), and live speech transcription uses the browser's built-in Web
   Speech API where supported (in Chrome that service runs in the cloud).
   Two features are explicitly optional and send data only when you press
   their button: "Enhance with LLM" sends only the stitched sentences to a
   user-configured OpenAI-compatible endpoint with a key you supply (stored
   only in this browser's localStorage), and Whisper file transcription loads
   the model in your browser and runs locally. If local Whisper cannot run,
   and you have supplied an API key, the app can retry the transcription
   through your configured endpoint's audio API — only when you press
   Transcribe, and only the uploaded audio file is sent. No server of ours,
   no account, no analytics. */
'use strict';

const $ = (id) => document.getElementById(id);
const STOP = new Set(('a,an,the,and,or,but,if,then,else,when,while,of,at,by,for,with,about,into,through,after,over,between,out,against,during,without,before,under,around,among,is,are,was,were,be,been,being,have,has,had,do,does,did,will,would,shall,should,can,could,may,might,must,this,that,these,those,i,you,he,she,it,we,they,my,your,his,her,its,our,their,me,him,us,them,what,which,who,whom,how,why,not,no,yes,from,as,to,in,on,per,via,etc,also,more,most,other,some,any,each,used,use,using,one,two,three,first,second,third').split(','));
const CJK_RE = /[\u4e00-\u9fff]/;
const hasCJK = (s) => CJK_RE.test(s || '');
const isCJKToken = (t) => t.length === 2 && CJK_RE.test(t);
// Common Chinese function characters — bigrams containing one are not keywords.
const STOP_CHARS = new Set('的了是在和与或但如若因所被把对就也都还很最更非能会可应须通进使个这那此其么怎为什时哪以于之而及并且只才便'.split(''));
const BAD_SUBJECT_START = new Set(['if', 'when', 'this', 'it', 'there', 'and', 'but', 'because', 'while', 'although']);
const BAD_ZH_SUBJECT_START = ['如果', '当', '这', '它', '但', '因为', '所以', '而且', '然而'];

// Sentence splitting: English .!? and Chinese 。！？； are all terminators.
// Chinese sentences usually have no space after the punctuation, so the
// split does not require following whitespace.
function splitSentences(text) {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const parts = cleaned.split(/(?<=[.!?。！？；])\s*/).map(s => s.trim()).filter(Boolean);
  return parts.filter(s => s.length > 12 || (hasCJK(s) && s.length >= 6));
}

// Tokens: English words (lowercased, stopwords removed) plus Chinese
// character bigrams, so Chinese text is scored instead of being stripped.
function words(text) {
  const out = [];
  const lower = (text || '').toLowerCase();
  lower.replace(/[^a-z0-9\s\-']/g, ' ').split(/\s+/).forEach(w => {
    if (w.length > 2 && !STOP.has(w)) out.push(w);
  });
  const runs = (text || '').match(/[\u4e00-\u9fff]+/g) || [];
  runs.forEach(run => {
    for (let i = 0; i + 1 < run.length; i++) {
      const bg = run.slice(i, i + 2);
      if (STOP_CHARS.has(bg[0]) || STOP_CHARS.has(bg[1])) continue;
      out.push(bg);
    }
  });
  return out;
}
function scoreSentences(sentences) {
  const freq = new Map();
  sentences.forEach(s => words(s).forEach(w => freq.set(w, (freq.get(w) || 0) + 1)));
  return sentences.map(s => {
    const ws = words(s);
    const score = ws.reduce((a, w) => a + (freq.get(w) || 0), 0) / Math.max(1, ws.length);
    return { sentence: s, score };
  }).sort((a, b) => b.score - a.score);
}
function topKeywords(text, n = 12) {
  const freq = new Map();
  words(text).forEach(w => freq.set(w, (freq.get(w) || 0) + 1));
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w);
}

// One definition flashcard from a sentence, or null.
// The subject must be a short noun phrase at the very start of the sentence:
// 2–40 chars (English) / 2–20 chars (Chinese), no comma or semicolon, and not
// starting with a clause word such as If/When/This or 如果/当/这. This is the
// fix for the old bug that produced "What is If the loss goes down, the weights?".
function definitionCard(sentence) {
  if (hasCJK(sentence)) {
    const m = sentence.match(/^([^，。！？；,;]{2,20}?)(是指|指的是|定义为|意味着|是)(.+)$/);
    if (!m) return null;
    const subj = m[1].trim();
    if (subj.length < 2 || subj.length > 20) return null;
    if (BAD_ZH_SUBJECT_START.some(b => subj.startsWith(b))) return null;
    if (/[就也都还更很只才便]/.test(subj)) return null;
    if (m[3].trim().length < 2) return null;
    return { front: '什么是' + subj + '？', back: sentence };
  }
  const m = sentence.match(/^([A-Za-z][A-Za-z0-9'’\- ]{1,39}?)\s+(is defined as|refers to|is|are|means)\s+(.+)$/);
  if (!m) return null;
  const subj = m[1].trim();
  const first = subj.split(/\s+/)[0].toLowerCase();
  if (subj.length < 2 || subj.length > 40) return null;
  if (BAD_SUBJECT_START.has(first)) return null;
  if (subj.split(/\s+/).length > 6) return null;
  if (/^(if|when|because)\b/i.test(m[3].trim())) return null;
  if (m[3].trim().length < 2) return null;
  return { front: 'What is ' + subj + '?', back: sentence };
}
// Common Chinese study terms (2–4 characters). Quiz blanks use a whole term
// from this list when one appears in the sentence, so a blank never splits a
// word in half (e.g. "_____合是指…" from blanking only "过拟").
const ZH_TERMS = ['神经网络', '过拟合', '验证集', '训练集', '学习率', '正则化', '死记硬背',
  '训练数据', '新数据', '权重', '损失', '模型', '数据', '训练', '泛化', '误差', '检查',
  '调整', '变化', '规律', '考试', '老师', '课堂', '学习', '改善', '稳定', '减小', '控制',
  '帮助', '发生', '处理', '记住'];
function makeFlashcards(scored, corpus) {
  const cards = [];
  for (const x of scored) {
    if (cards.length >= 3) break;
    const c = definitionCard(x.sentence);
    if (c && !cards.some(d => d.front === c.front)) cards.push(c);
  }
  const corpusKws = topKeywords(corpus, 12);
  for (const s of scored) {
    if (cards.length >= 6) break;
    // Fallback card: the two most frequent corpus keywords actually in
    // this sentence. For Chinese, whole study terms first, so a card never
    // reads like a half-word bigram (e.g. "过拟").
    let kws;
    if (hasCJK(s.sentence)) {
      kws = ZH_TERMS.filter(t => s.sentence.includes(t)).slice(0, 2);
      if (!kws.length) kws = corpusKws.filter(k => s.sentence.includes(k)).slice(0, 2);
    } else {
      kws = corpusKws.filter(k => new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s.sentence)).slice(0, 2);
    }
    if (!kws.length) continue;
    const front = hasCJK(s.sentence) ? '关键点：' + kws.join(' / ') : 'Key idea: ' + kws.join(' / ');
    if (!cards.some(c => c.front === front)) cards.push({ front, back: s.sentence });
  }
  return cards.slice(0, 6);
}
function makeQuiz(scored, corpus) {
  const kws = topKeywords(corpus, 30);
  const corpusTerms = ZH_TERMS.filter(t => corpus.includes(t));
  const quiz = [];
  for (const s of scored) {
    if (quiz.length >= 5) break;
    const zh = hasCJK(s.sentence);
    let cand = null;
    let q = null;
    if (zh) {
      // Prefer a whole Chinese term over a single bigram.
      cand = ZH_TERMS.find(t => s.sentence.includes(t) &&
        [...t].some((_, i) => i + 1 < t.length && kws.includes(t.slice(i, i + 2))));
      if (cand) q = s.sentence.replace(cand, '_____');
    }
    if (!cand) {
      const ws = words(s.sentence);
      cand = ws.find(w => kws.includes(w) && (isCJKToken(w) || w.length >= 4));
      if (!cand) continue;
      if (isCJKToken(cand)) q = s.sentence.replace(cand, '_____');
      else {
        const re = new RegExp('\\b' + cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
        q = s.sentence.replace(re, '_____');
      }
    }
    if (!q || q === s.sentence) continue;
    let pool;
    if (zh && ZH_TERMS.includes(cand)) {
      pool = corpusTerms.filter(t => t !== cand && !t.includes(cand) && !cand.includes(t));
    } else {
      const sameKind = kws.filter(k => k !== cand && (isCJKToken(k) === isCJKToken(cand)));
      const others = kws.filter(k => k !== cand && !sameKind.includes(k));
      pool = [...sameKind, ...others];
    }
    const distractors = pool.slice(0, 3);
    while (distractors.length < 3) distractors.push(zh ? '以上都不是' : 'none of these');
    const options = shuffle([cand, ...distractors.slice(0, 3)]);
    if (new Set(options).size !== 4) continue;
    quiz.push({ question: q, options, answer: cand, source: s.sentence });
  }
  return quiz;
}
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
let currentQuiz = [];
let currentCards = [];
let lastSentences = [];
let lastGuide = null; // {summary, keyPoints, cards, quiz, sources, inputs}

// ---- Pure helpers (exported for Node tests) ----
// Anki import format: one card per line, front TAB back.
function buildAnkiTsv(cards) {
  return (cards || []).map(c =>
    String(c.front).replace(/[\t\r\n]+/g, ' ').trim() + '\t' +
    String(c.back).replace(/[\t\r\n]+/g, ' ').trim()).join('\n');
}
// Spaced review: Know steps through +1, +3, +7, +14, +30 days; Don't know
// resets to "review today". Dates are plain YYYY-MM-DD local dates.
const REVIEW_STEPS = [1, 3, 7, 14, 30];
function reviewKey(front) { return String(front || '').trim(); }
function addDaysISO(fromDate, days) {
  const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function todayISO(fromDate) {
  const d = fromDate || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function nextReviewDue(step, known, fromDate) {
  const base = fromDate || new Date();
  if (!known) return { step: 0, due: todayISO(base) };
  const nextStep = Math.min(step + 1, REVIEW_STEPS.length - 1);
  return { step: nextStep, due: addDaysISO(base, REVIEW_STEPS[nextStep]) };
}
// Build the LLM request from the stitched sentences only. Pure: no fetch,
// no key is logged or stored here. Throws if the key or sentences are missing.
function buildLlmRequest(opts) {
  const endpoint = (opts.endpoint || '').trim();
  const model = (opts.model || '').trim() || 'gpt-4o-mini';
  const key = opts.key || '';
  const sentences = opts.sentences || [];
  if (!key) throw new Error('No API key set.');
  if (!endpoint) throw new Error('No endpoint set.');
  if (!sentences.length) throw new Error('No stitched sentences yet — press “Stitch study guide” first.');
  const text = sentences.join(' ');
  return {
    url: endpoint,
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
    body: {
      model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: 'You are a study assistant. Rewrite the lecture sentences below into a clearer 3-sentence summary and 5 bullet key points, using ONLY the information in those sentences, in the same language as the sentences. Do not invent facts, names, or numbers that are not in the sentences.' },
        { role: 'user', content: text }
      ]
    }
  };
}

// ---- Audio transcription API fallback (pure helpers, exported for tests) ----
// The audio endpoint is derived from the same base URL the LLM panel uses:
// strip a trailing /chat/completions if present, otherwise use the base
// as-is, then append /audio/transcriptions. No fetch happens here.
const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB — the OpenAI audio API limit.
function audioApiBase(endpoint) {
  let base = (endpoint || '').trim().replace(/\/+$/, '');
  if (base.toLowerCase().endsWith('/chat/completions')) {
    base = base.slice(0, -'/chat/completions'.length).replace(/\/+$/, '');
  }
  return base;
}
function audioTranscriptionsUrl(endpoint) {
  return audioApiBase(endpoint) + '/audio/transcriptions';
}
// Map the UI language selector to the API's language codes; anything else
// (e.g. 'auto') means "omit language" and let the API detect it.
function transcriptionLanguage(selectorValue) {
  const v = (selectorValue || '').toLowerCase();
  if (v.startsWith('zh')) return 'zh';
  if (v.startsWith('en')) return 'en';
  return '';
}

// ---- Backup / restore (pure helpers, exported for tests) ----
// The backup is one JSON file: saved guides, review data, current inputs,
// and LLM settings WITHOUT the API key. A backup file can be stored or
// shared anywhere, so the key must never be in it — the key stays in the
// browser it was typed into, and an import leaves the current key untouched.
const BACKUP_FORMAT = 'frankenstudy-backup';
const BACKUP_VERSION = 1;
function buildBackupData(parts) {
  const p = parts || {};
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    guides: Array.isArray(p.guides) ? p.guides : [],
    review: (p.review && typeof p.review === 'object' && !Array.isArray(p.review)) ? p.review : {},
    inputs: {
      pdf: typeof (p.inputs && p.inputs.pdf) === 'string' ? p.inputs.pdf : '',
      note: typeof (p.inputs && p.inputs.note) === 'string' ? p.inputs.note : '',
      voice: typeof (p.inputs && p.inputs.voice) === 'string' ? p.inputs.voice : ''
    },
    llm: {
      endpoint: typeof (p.llm && p.llm.endpoint) === 'string' ? p.llm.endpoint : '',
      model: typeof (p.llm && p.llm.model) === 'string' ? p.llm.model : '',
      transcribeModel: typeof (p.llm && p.llm.transcribeModel) === 'string' ? p.llm.transcribeModel : '',
      preferApi: !!(p.llm && p.llm.preferApi)
    }
  };
}
function isGuideShape(g) {
  return g && typeof g === 'object' && typeof g.id === 'string' && typeof g.title === 'string' &&
    Array.isArray(g.summary) && Array.isArray(g.cards) && Array.isArray(g.quiz) &&
    g.cards.every(c => c && typeof c.front === 'string' && typeof c.back === 'string');
}
function validateBackupData(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: 'Not a JSON object.' };
  if (obj.format !== BACKUP_FORMAT) return { ok: false, error: 'Not a FrankenStudy backup file (missing format "' + BACKUP_FORMAT + '").' };
  if (obj.version !== BACKUP_VERSION) return { ok: false, error: 'Unsupported backup version ' + JSON.stringify(obj.version) + ' (expected ' + BACKUP_VERSION + ').' };
  if (!Array.isArray(obj.guides)) return { ok: false, error: '"guides" must be a list.' };
  if (!obj.guides.every(isGuideShape)) return { ok: false, error: 'A saved guide in the file is malformed (each guide needs id, title, summary, cards with front/back, and quiz).' };
  if (!obj.review || typeof obj.review !== 'object' || Array.isArray(obj.review)) return { ok: false, error: '"review" must be an object.' };
  for (const [k, v] of Object.entries(obj.review)) {
    if (!v || typeof v !== 'object' || typeof v.front !== 'string' || typeof v.due !== 'string') {
      return { ok: false, error: 'A review entry ("' + k + '") is malformed (each needs front and due).' };
    }
  }
  if (obj.inputs !== undefined && (typeof obj.inputs !== 'object' || Array.isArray(obj.inputs))) return { ok: false, error: '"inputs" must be an object.' };
  if (obj.llm !== undefined && (typeof obj.llm !== 'object' || Array.isArray(obj.llm))) return { ok: false, error: '"llm" must be an object.' };
  return { ok: true, data: buildBackupData(obj) };
}

// ---- Review store (localStorage) ----
const REVIEW_KEY = 'frankenstudy-review-v1';
function loadReview() {
  try { return JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}'); } catch (e) { return {}; }
}
function saveReview(store) {
  try { localStorage.setItem(REVIEW_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
}
// ---- Saved guides store (localStorage) ----
const GUIDES_KEY = 'frankenstudy-guides-v1';
function loadGuides() {
  try { const v = JSON.parse(localStorage.getItem(GUIDES_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function saveGuides(list) {
  try { localStorage.setItem(GUIDES_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ }
}

// ---- Sample lectures (fill all three inputs) ----
const SAMPLES = {
  en: {
    pdf: 'Training a neural network means adjusting the weights to reduce the error. ' +
      'When the loss falls, the weights improve. ' +
      'Overfitting happens when a model memorises the training data and fails on new data. ' +
      'A validation set is data used to check the model during training. ' +
      'Overfitting means the model memorised the data instead of learning from it. ' +
      'Remember that weights change a little at each step. ' +
      'A neural network learns patterns from examples during training. ' +
      'The learning rate controls how much the weights change at each step. ' +
      'If the learning rate is too high, the training becomes unstable. ' +
      'Regularisation helps the model generalise to new data instead of memorising it.',
    note: 'Exam tip: know the difference between training data and validation data. ' +
      'Remember that overfitting means memorising, not learning. ' +
      'The exam will ask what happens when the loss falls. ' +
      'Write down the definition of a validation set before the exam starts.',
    voice: 'In class, the professor said that training is about adjusting weights. ' +
      'She said the validation set checks the model during training. ' +
      'She also warned us about overfitting. ' +
      'She reminded us to revise the notes every evening.'
  },
  zh: {
    pdf: '神经网络是一种受大脑启发的机器学习模型。' +
      '训练神经网络就是调整权重，以减小模型的误差。' +
      '损失下降时，权重会不断改善。' +
      '过拟合是指模型记住了训练数据，却无法处理新数据。' +
      '验证集是用来在训练过程中检查模型的数据。' +
      '学习率控制着每一步权重变化的大小。' +
      '如果学习率太高，训练会变得不稳定。' +
      '正则化可以帮助模型泛化到新数据，而不是死记硬背。' +
      '过拟合意味着模型记住了数据，而不是真正学会了规律。' +
      '每一步训练中，权重只会发生很小的变化。',
    note: '考试提示：要区分训练集和验证集。记住，过拟合就是死记硬背，不是学习。考试会问损失下降时发生了什么。',
    voice: '老师在课堂上说，训练就是调整权重。她说验证集可以在训练中检查模型。她还提醒我们注意过拟合的问题。'
  }
};
function loadSample(kind) {
  const s = SAMPLES[kind];
  if (!s) return;
  $('pdf-text').value = s.pdf;
  $('note-text').value = s.note;
  $('voice-text').value = s.voice;
  saveInputs();
  $('stitch-status').textContent = kind === 'zh'
    ? 'Chinese sample loaded — press “Stitch study guide”.'
    : 'English sample loaded — press “Stitch study guide”.';
}

// ---- Persistence (localStorage, inputs only) ----
const STORE_KEY = 'frankenstudy-inputs-v1';
let saveTimer = null;
function saveInputs() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      pdf: $('pdf-text').value, note: $('note-text').value, voice: $('voice-text').value
    }));
  } catch (e) { /* storage unavailable (e.g. private mode) — app still works */ }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveInputs, 400);
}
function restoreInputs() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (typeof d.pdf === 'string') $('pdf-text').value = d.pdf;
    if (typeof d.note === 'string') $('note-text').value = d.note;
    if (typeof d.voice === 'string') $('voice-text').value = d.voice;
  } catch (e) { /* corrupt or unavailable storage — start empty */ }
}

function stitch() {
  const pdf = $('pdf-text').value.trim();
  const note = $('note-text').value.trim();
  const voice = $('voice-text').value.trim();
  const parts = [];
  if (pdf) parts.push({ label: 'Lecture PDF', text: pdf });
  if (note) parts.push({ label: 'Handwritten notes', text: note });
  if (voice) parts.push({ label: 'Voice transcript', text: voice });
  if (!parts.length) { $('stitch-status').textContent = 'Add at least one input — PDF text, note text, or a transcript — then stitch again.'; return; }
  const corpus = parts.map(p => p.text).join(' ');
  const sentences = splitSentences(corpus);
  if (sentences.length < 3) { $('stitch-status').textContent = 'Not enough text yet — please add a few more sentences in any input.'; return; }
  const scored = scoreSentences(sentences);
  const summary = scored.slice(0, 3).map(x => x.sentence);
  const keyPoints = scored.slice(0, 6).map(x => x.sentence);
  currentCards = makeFlashcards(scored, corpus);
  currentQuiz = makeQuiz(scored, corpus);
  lastSentences = sentences.slice();
  lastGuide = {
    summary, keyPoints, cards: currentCards, quiz: currentQuiz,
    sources: parts.map(p => ({ label: p.label, words: p.text.split(/\s+/).length })),
    inputs: { pdf, note, voice }, sentences: sentences.length
  };
  saveInputs();
  updateEnhanceState();

  $('source-summary').textContent = 'Stitched from: ' + parts.map(p => p.label).join(' + ') + ' — ' + sentences.length + ' sentences found.';
  $('summary').innerHTML = summary.map(s => '<p>' + escapeHtml(s) + '</p>').join('');
  $('key-points').innerHTML = keyPoints.map(s => '<li>' + escapeHtml(s) + '</li>').join('');
  $('flashcards').innerHTML = currentCards.map((c, i) => {
    const key = reviewKey(c.front);
    const rev = loadReview()[key];
    const dueLabel = rev ? (' · Next review: ' + rev.due) : '';
    return '<div class="flash-wrap"><div class="flash" tabindex="0" role="button" aria-label="Flashcard ' + (i + 1) + '"><div class="flash-inner">' +
    '<div class="flash-face"><strong>' + escapeHtml(c.front) + '</strong></div>' +
    '<div class="flash-face flash-back">' + escapeHtml(c.back) + '</div></div></div>' +
    '<div class="review-row"><button class="btn small review-know" type="button" data-front="' + escapeHtml(c.front) + '" data-back="' + escapeHtml(c.back) + '">✓ Know</button>' +
    '<button class="btn small secondary review-dont" type="button" data-front="' + escapeHtml(c.front) + '" data-back="' + escapeHtml(c.back) + '">✗ Don’t know</button>' +
    '<span class="hint review-due-label">' + escapeHtml(dueLabel.trim()) + '</span></div></div>';
  }).join('');
  document.querySelectorAll('.flash').forEach(el => {
    const flip = () => el.classList.toggle('flipped');
    el.addEventListener('click', flip);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  });
  // Quiz source sentences are hidden until answers are checked, so they
  // cannot give away the answer while the user is still answering.
  $('quiz').innerHTML = currentQuiz.map((q, i) =>
    '<div class="quiz-q" data-answer="' + escapeHtml(q.answer) + '"><p><strong>Q' + (i + 1) + '.</strong> ' + escapeHtml(q.question) + '</p>' +
    q.options.map(o => '<label><input type="radio" name="q' + i + '" value="' + escapeHtml(o) + '"> ' + escapeHtml(o) + '</label>').join('') +
    '<p class="hint quiz-source" hidden>Source sentence: ' + escapeHtml(q.source) + '</p></div>').join('') ||
    '<p>No quiz could be generated from this text — add more varied sentences.</p>';
  $('quiz-score').textContent = '';
  $('sources-used').innerHTML = parts.map(p => '<li><strong>' + escapeHtml(p.label) + ':</strong> ' + p.text.split(/\s+/).length + ' words</li>').join('');
  $('output').hidden = false;
  $('stitch-status').textContent = 'Stitched! ' + summary.length + ' summary sentences, ' + keyPoints.length + ' key points, ' + currentCards.length + ' flashcards, ' + currentQuiz.length + ' quiz questions.';
  $('llm-output').hidden = true;
  $('llm-enhanced').innerHTML = '';
  $('llm-status').textContent = '';
  const titleBox = $('guide-title');
  if (titleBox && !titleBox.value.trim()) titleBox.value = summary[0] ? summary[0].slice(0, 60) : 'My study guide';
  renderDueList();
  $('output').scrollIntoView({ behavior: 'smooth' });
}

// ---- Spaced review (localStorage, no backend) ----
function markReview(front, back, known) {
  const store = loadReview();
  const key = reviewKey(front);
  const prev = store[key] || { step: 0, due: todayISO() };
  const next = nextReviewDue(prev.step, known, new Date());
  store[key] = { front, back, step: next.step, due: next.due, known, updated: todayISO() };
  saveReview(store);
  renderDueList();
  // Refresh the due label on this card without re-stitching.
  document.querySelectorAll('.review-row').forEach(row => {
    const btn = row.querySelector('[data-front]');
    if (btn && reviewKey(btn.getAttribute('data-front')) === key) {
      const label = row.querySelector('.review-due-label');
      if (label) label.textContent = 'Next review: ' + next.due;
    }
  });
  return next;
}
function renderDueList() {
  const list = $('due-list');
  const count = $('due-count');
  if (!list || !count) return;
  const store = loadReview();
  const today = todayISO();
  const due = Object.values(store).filter(e => e.due <= today).sort((a, b) => a.due < b.due ? -1 : 1);
  const upcoming = Object.values(store).filter(e => e.due > today).sort((a, b) => a.due < b.due ? -1 : 1);
  count.textContent = due.length + ' due for review';
  let html = '';
  if (!due.length && !upcoming.length) {
    html = '<p class="hint">No review history yet — press “✓ Know” or “✗ Don’t know” on a flashcard after stitching a guide.</p>';
  } else {
    if (due.length) {
      html += '<p><strong>Due now:</strong></p><ul>' + due.map(e =>
        '<li>' + escapeHtml(e.front) + ' <span class="hint">(due ' + escapeHtml(e.due) + ')</span></li>').join('') + '</ul>';
    }
    if (upcoming.length) {
      html += '<p><strong>Coming up:</strong></p><ul>' + upcoming.map(e =>
        '<li>' + escapeHtml(e.front) + ' <span class="hint">(next review ' + escapeHtml(e.due) + ')</span></li>').join('') + '</ul>';
    }
  }
  list.innerHTML = html;
}

// ---- Saved guides (localStorage, no backend) ----
function saveCurrentGuide() {
  const status = $('save-status');
  if (!lastGuide || !lastGuide.summary.length) {
    status.textContent = 'Stitch a guide first, then save it.';
    return null;
  }
  const title = ($('guide-title').value || '').trim() || lastGuide.summary[0].slice(0, 60);
  const guides = loadGuides();
  const guide = {
    id: 'g' + Date.now(),
    title,
    date: todayISO(),
    summary: lastGuide.summary, keyPoints: lastGuide.keyPoints,
    cards: lastGuide.cards, quiz: lastGuide.quiz,
    sources: lastGuide.sources, inputs: lastGuide.inputs, sentences: lastGuide.sentences
  };
  guides.unshift(guide);
  saveGuides(guides);
  renderSavedGuides();
  status.textContent = 'Saved: “' + title + '”.';
  return guide;
}
function renderSavedGuides() {
  const list = $('saved-list');
  if (!list) return;
  const q = ($('guide-search').value || '').trim().toLowerCase();
  const guides = loadGuides();
  const shown = guides.filter(g => {
    if (!q) return true;
    const hay = (g.title + ' ' + g.summary.join(' ') + ' ' + g.cards.map(c => c.front + ' ' + c.back).join(' ')).toLowerCase();
    return hay.includes(q);
  });
  if (!guides.length) {
    list.innerHTML = '<p class="hint">No saved guides yet — stitch a guide, give it a title, and press “Save guide”.</p>';
    return;
  }
  if (!shown.length) {
    list.innerHTML = '<p class="hint">No saved guides match “' + escapeHtml(q) + '”.</p>';
    return;
  }
  list.innerHTML = shown.map(g =>
    '<div class="guide-item"><div><strong>' + escapeHtml(g.title) + '</strong><br>' +
    '<span class="hint">' + escapeHtml(g.date) + ' · ' + g.sentences + ' sentences · ' +
    g.cards.length + ' flashcards · ' + g.quiz.length + ' quiz questions</span></div>' +
    '<div><button class="btn small guide-load" type="button" data-id="' + escapeHtml(g.id) + '">Load</button> ' +
    '<button class="btn small secondary guide-delete" type="button" data-id="' + escapeHtml(g.id) + '">Delete</button></div></div>'
  ).join('');
}
function loadSavedGuide(id) {
  const g = loadGuides().find(x => x.id === id);
  if (!g) return;
  $('pdf-text').value = g.inputs.pdf || '';
  $('note-text').value = g.inputs.note || '';
  $('voice-text').value = g.inputs.voice || '';
  saveInputs();
  $('guide-title').value = g.title;
  stitch();
  $('save-status').textContent = 'Loaded saved guide: “' + g.title + '”.';
}
function deleteSavedGuide(id) {
  saveGuides(loadGuides().filter(x => x.id !== id));
  renderSavedGuides();
  $('save-status').textContent = 'Guide deleted.';
}

// ---- Backup / restore all data (one JSON file, local only) ----
// Saved guides and review history live only in this browser's localStorage,
// so clearing the browser or switching computers loses them. Export writes
// one JSON backup file; Import reads it back. The API key is never in the
// file (see buildBackupData) and an import never touches the current key.
function exportAllData() {
  const status = $('data-status');
  const data = buildBackupData({
    guides: loadGuides(),
    review: loadReview(),
    inputs: { pdf: $('pdf-text').value, note: $('note-text').value, voice: $('voice-text').value },
    llm: loadLlmSettings()
  });
  const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'frankenstudy-backup-' + todayISO() + '.json';
  a.click();
  status.textContent = 'Backup downloaded: ' + data.guides.length + ' saved guide(s), ' + Object.keys(data.review).length + ' review record(s). Your API key is NOT included in the file.';
  return data;
}
async function importDataFile(file) {
  const status = $('data-status');
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (err) {
    status.textContent = 'Import failed: this file is not valid JSON (' + err.message + '). Nothing was changed.';
    return null;
  }
  const checked = validateBackupData(parsed);
  if (!checked.ok) {
    status.textContent = 'Import failed: ' + checked.error + ' Nothing was changed.';
    return null;
  }
  const data = checked.data;
  const existing = loadGuides();
  if (existing.length && data.guides.length) {
    const ok = confirm('Import will replace your ' + existing.length + ' saved guide(s) with the ' + data.guides.length + ' guide(s) in this backup file, and replace the review history too. Continue?');
    if (!ok) { status.textContent = 'Import cancelled — nothing was changed.'; return null; }
  }
  saveGuides(data.guides);
  saveReview(data.review);
  $('pdf-text').value = data.inputs.pdf || '';
  $('note-text').value = data.inputs.note || '';
  $('voice-text').value = data.inputs.voice || '';
  saveInputs();
  if (data.llm.endpoint) $('llm-endpoint').value = data.llm.endpoint;
  if (data.llm.model) $('llm-model').value = data.llm.model;
  if (data.llm.transcribeModel) $('llm-transcribe-model').value = data.llm.transcribeModel;
  if ($('prefer-api-transcribe')) $('prefer-api-transcribe').checked = !!data.llm.preferApi;
  saveLlmSettings();
  updateEnhanceState();
  renderSavedGuides();
  renderDueList();
  status.textContent = 'Import complete: ' + data.guides.length + ' saved guide(s) and ' + Object.keys(data.review).length + ' review record(s) restored. Your API key was not in the backup, so it was left unchanged.';
  return data;
}

// ---- Anki export (tab-separated, one card per line) ----
function exportAnki() {
  const status = $('save-status');
  if (!currentCards.length) {
    status.textContent = 'Stitch a guide first — there are no flashcards to export yet.';
    return null;
  }
  const tsv = buildAnkiTsv(currentCards);
  const blob = new Blob([tsv + '\n'], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'frankenstudy-flashcards.txt';
  a.click();
  status.textContent = 'Anki file downloaded: ' + currentCards.length + ' cards (front TAB back). Import it in Anki with File → Import.';
  return tsv;
}

// ---- Optional LLM enhance (real call, only when the user presses Enhance) ----
// The key is stored only in this browser's localStorage, never in the repo,
// never logged, and sent only to the endpoint the user configured, only with
// the stitched sentences, and only when the user explicitly presses Enhance.
const LLM_STORE_KEY = 'frankenstudy-llm-v1';
function loadLlmSettings() {
  try { return JSON.parse(localStorage.getItem(LLM_STORE_KEY) || '{}'); } catch (e) { return {}; }
}
function saveLlmSettings() {
  try {
    localStorage.setItem(LLM_STORE_KEY, JSON.stringify({
      endpoint: $('llm-endpoint').value.trim(),
      model: $('llm-model').value.trim(),
      key: $('llm-key').value,
      transcribeModel: $('llm-transcribe-model').value.trim(),
      preferApi: !!($('prefer-api-transcribe') && $('prefer-api-transcribe').checked)
    }));
  } catch (e) { /* ignore */ }
}
function updateEnhanceState() {
  const btn = $('enhance-btn');
  const hint = $('llm-hint');
  if (!btn) return;
  const hasKey = !!($('llm-key').value || '').trim();
  const hasGuide = lastSentences.length > 0;
  btn.disabled = !(hasKey && hasGuide);
  if (hint) {
    hint.textContent = !hasGuide
      ? 'Stitch a guide first, then add your API key above to enable Enhance.'
      : !hasKey
        ? 'Add your API key above to enable Enhance. Without a key the extractive guide still works fully.'
        : 'Enhance will send only the stitched sentences to your configured endpoint.';
  }
}
function renderLlmText(text) {
  // Plain-text rendering: "- " lines become list items, the rest paragraphs.
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
  let html = '';
  let inList = false;
  for (const line of lines) {
    const item = line.replace(/^[-•*]\s+/, '');
    if (line !== item) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += '<li>' + escapeHtml(item) + '</li>';
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += '<p>' + escapeHtml(line) + '</p>';
    }
  }
  if (inList) html += '</ul>';
  return html;
}
async function runEnhance() {
  const btn = $('enhance-btn');
  const status = $('llm-status');
  const key = ($('llm-key').value || '').trim();
  const endpoint = ($('llm-endpoint').value || '').trim();
  const model = ($('llm-model').value || '').trim() || 'gpt-4o-mini';
  let req;
  try {
    req = buildLlmRequest({ endpoint, model, key, sentences: lastSentences });
  } catch (err) {
    status.textContent = 'Enhance is not ready: ' + err.message;
    return;
  }
  btn.disabled = true;
  status.textContent = 'Asking the model… (only your stitched sentences are sent)';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    let res;
    try {
      res = await fetch(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body),
        signal: controller.signal
      });
    } finally { clearTimeout(timer); }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error('The model endpoint returned ' + res.status + (detail ? ': ' + detail.slice(0, 200) : ''));
    }
    const data = await res.json();
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content || !String(content).trim()) throw new Error('The model returned no text.');
    $('llm-enhanced').innerHTML = renderLlmText(content);
    $('llm-output').hidden = false;
    status.textContent = 'AI-enhanced version ready — compare it with the extractive summary above. It was written only from your sentences.';
    $('llm-output').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    status.textContent = 'Enhance failed: ' + err.message + ' The extractive guide above is unchanged.';
  } finally {
    updateEnhanceState();
  }
}

// ---- Uploaded-audio transcription: local Whisper first, API fallback ----
// Loads @xenova/transformers only when the button is pressed, runs the tiny
// Whisper model in this browser, and appends the transcript to the voice box.
// Nothing is uploaded by the local path. If local Whisper fails and the user
// has set an API key, the app retries through the configured endpoint's
// /audio/transcriptions API (the audio file is sent only there, only on this
// press). If no key is set, or the API also fails, the UI says so clearly
// and the paste fallback still works — no transcript is invented.
let whisperTranscriber = null;
let whisperRunning = false;
let audioFile = null;
function resampleTo16k(floatData, sampleRate) {
  if (sampleRate === 16000) return floatData;
  const ratio = sampleRate / 16000;
  const outLen = Math.floor(floatData.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = floatData[idx] || 0;
    const b = floatData[Math.min(idx + 1, floatData.length - 1)] || 0;
    out[i] = a + (b - a) * frac;
  }
  return out;
}
// Local Whisper only. Returns the transcript text, or throws on any failure.
async function runLocalWhisper(file) {
  const status = $('whisper-status');
  if (typeof window.transformers === 'undefined' || !window.transformers.pipeline) {
    status.textContent = 'Loading the Whisper library (first use only, needs network)…';
    // The jsdelivr build is an ES module (it ends in `export {...}`), so a
    // classic <script> tag fails with "Unexpected token 'export'". Load it
    // with a dynamic import instead.
    const mod = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js');
    window.transformers = mod;
  }
  if (typeof window.transformers === 'undefined' || !window.transformers.pipeline) {
    throw new Error('Whisper library did not load.');
  }
  if (!whisperTranscriber) {
    status.textContent = 'Loading the Whisper tiny model (first use only, about 40 MB, needs network)…';
    whisperTranscriber = await window.transformers.pipeline(
      'automatic-speech-recognition', 'Xenova/whisper-tiny',
      { progress_callback: (p) => {
        if (p && typeof p.progress === 'number') {
          status.textContent = 'Loading Whisper model… ' + Math.round(p.progress * 100) + '%';
        }
      } }
    );
  }
  status.textContent = 'Decoding your audio file…';
  const buf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(buf.slice(0));
  } finally {
    try { await ctx.close(); } catch (e) { /* ignore */ }
  }
  const channel = decoded.getChannelData(0);
  const audio16k = resampleTo16k(channel, decoded.sampleRate);
  status.textContent = 'Transcribing with Whisper (runs locally in your browser)…';
  const lang = (($('transcribe-lang') && $('transcribe-lang').value) || 'zh-CN');
  const out = await whisperTranscriber(audio16k, {
    chunk_length_s: 30, stride_length_s: 5,
    language: lang.startsWith('zh') ? 'chinese' : 'english',
    task: 'transcribe'
  });
  const text = (out && out.text || '').trim();
  if (!text) throw new Error('Whisper finished but produced no text (the audio may be silent or too short).');
  return text;
}
// API fallback: POST the audio file as multipart/form-data to the configured
// endpoint's /audio/transcriptions, with the key the user supplied. The file
// goes only to that endpoint, only when this is called. Returns the text.
async function runApiTranscription(file) {
  const key = ($('llm-key').value || '').trim();
  const endpoint = ($('llm-endpoint').value || '').trim();
  const model = ($('llm-transcribe-model').value || '').trim() || 'whisper-1';
  if (!key) throw new Error('No API key set.');
  if (!endpoint) throw new Error('No endpoint set.');
  const url = audioTranscriptionsUrl(endpoint);
  const form = new FormData();
  form.append('file', file, file.name || 'audio.wav');
  form.append('model', model);
  const lang = transcriptionLanguage(($('transcribe-lang') && $('transcribe-lang').value) || '');
  if (lang) form.append('language', lang);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  let res;
  try {
    // Do not set Content-Type: the browser adds the multipart boundary.
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + key },
      body: form,
      signal: controller.signal
    });
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error('The transcription endpoint returned ' + res.status + (detail ? ': ' + detail.slice(0, 200) : ''));
  }
  const data = await res.json();
  const text = (data && data.text || '').trim();
  if (!text) throw new Error('The API returned no transcript text.');
  return text;
}
function appendTranscript(text, via) {
  const box = $('voice-text');
  box.value = box.value.trim() ? box.value.trim() + ' ' + text : text;
  // Save immediately, not debounced: a reload within the 400 ms input
  // debounce would otherwise lose a transcript the user just received.
  saveInputs();
  $('whisper-status').textContent = 'Transcript added via ' + via + ' (' + text.length + ' characters). Edit it below if anything is wrong.';
}
async function runWhisperFile() {
  const status = $('whisper-status');
  const btn = $('whisper-btn');
  if (whisperRunning) return;
  if (!audioFile) {
    status.textContent = 'Upload an audio file first, then press “Transcribe uploaded audio”. You can also paste a transcript below.';
    return;
  }
  if (audioFile.size > MAX_AUDIO_BYTES) {
    status.textContent = 'That audio file is over 25 MB (' + (audioFile.size / 1048576).toFixed(1) + ' MB) — the transcription API rejects files that large. Please use a shorter clip, or paste a transcript below.';
    return;
  }
  whisperRunning = true;
  btn.disabled = true;
  try {
    const key = ($('llm-key').value || '').trim();
    const preferApi = !!($('prefer-api-transcribe') && $('prefer-api-transcribe').checked);
    if (preferApi) {
      if (!key) {
        status.textContent = '“Prefer API transcription” is on but no API key is set. Add your key in the LLM panel below, or turn the option off to use local Whisper instead. Nothing was sent anywhere.';
        return;
      }
      status.textContent = 'Transcribing with the API… (your audio file is sent only to your configured endpoint)';
      try {
        appendTranscript(await runApiTranscription(audioFile), 'the API');
      } catch (err) {
        status.textContent = 'API transcription failed: ' + err.message + ' Paste a transcript below instead — the guide still works from pasted text.';
      }
      return;
    }
    try {
      appendTranscript(await runLocalWhisper(audioFile), 'local Whisper');
    } catch (localErr) {
      if (!key) {
        status.textContent = 'Local Whisper failed (' + localErr.message + '). Add your API key in the LLM panel below to retry automatically via the API, or paste a transcript below instead — the guide still works from pasted text.';
        return;
      }
      status.textContent = 'Local Whisper failed, trying the API with your key… (' + localErr.message + ')';
      try {
        appendTranscript(await runApiTranscription(audioFile), 'the API (after local Whisper failed)');
      } catch (apiErr) {
        status.textContent = 'Both transcription methods failed. Local: ' + localErr.message + ' API: ' + apiErr.message + ' Paste a transcript below instead — the guide still works from pasted text.';
      }
    }
  } finally {
    whisperRunning = false;
    btn.disabled = false;
  }
}

// PDF upload
function setupDrop(dropId, inputId, handler) {
  const drop = $(dropId), input = $(inputId);
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('dragover'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) handler(f); });
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') input.click(); });
  input.addEventListener('change', () => { if (input.files[0]) handler(input.files[0]); });
}
async function handlePdf(file) {
  $('pdf-status').textContent = 'Reading PDF: ' + file.name + ' …';
  try {
    if (typeof pdfjsLib === 'undefined') throw new Error('pdf.js failed to load (check network / CDN). Paste the text instead.');
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    let text = '';
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      text += tc.items.map(it => it.str).join(' ') + '\n';
    }
    if (text.trim().length < 20) { $('pdf-status').textContent = 'PDF has little extractable text (it may be scanned images). Please paste the text below.'; return; }
    $('pdf-text').value = text.trim();
    scheduleSave();
    $('pdf-status').textContent = 'Extracted ' + text.trim().split(/\s+/).length + ' words from ' + pdf.numPages + ' page(s).';
  } catch (err) {
    $('pdf-status').textContent = 'Could not parse this PDF automatically: ' + err.message + ' Paste the text below instead.';
  }
}

// ---- Handwritten notes: OCR on demand (Tesseract.js, lazy CDN load) ----
let notePhotoDataUrl = null;
let ocrRunning = false;
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}
function handleNote(file) {
  const reader = new FileReader();
  reader.onload = () => {
    notePhotoDataUrl = reader.result;
    const img = $('note-preview');
    img.src = reader.result;
    img.hidden = false;
    $('note-status').textContent = 'Photo attached: ' + file.name + '. Press “Recognise text (OCR)” to read it, or paste the note text below.';
  };
  reader.readAsDataURL(file);
}
async function runOcr() {
  const status = $('note-status');
  const btn = $('ocr-btn');
  if (ocrRunning) return;
  if (!notePhotoDataUrl) {
    status.textContent = 'Upload a note photo first, then press “Recognise text (OCR)”. You can also paste the note text below.';
    return;
  }
  ocrRunning = true;
  btn.disabled = true;
  try {
    if (typeof Tesseract === 'undefined') {
      status.textContent = 'Loading the OCR library (first use only, needs network)…';
      await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    }
    if (typeof Tesseract === 'undefined') throw new Error('OCR library did not load.');
    status.textContent = 'Recognising text…';
    const worker = await Tesseract.createWorker('chi_sim+eng', undefined, {
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          status.textContent = 'Recognising text… ' + Math.round(m.progress * 100) + '%';
        }
      }
    });
    try {
      const result = await worker.recognize(notePhotoDataUrl);
      const text = (result && result.data && result.data.text || '').trim();
      if (!text) {
        status.textContent = 'OCR finished but found no readable text. Check the photo is clear, or paste the note text below.';
        return;
      }
      const box = $('note-text');
      box.value = box.value.trim() ? box.value.trim() + '\n' + text : text;
      scheduleSave();
      status.textContent = 'OCR done — ' + text.length + ' characters recognised. Edit the text below if anything is wrong.';
    } finally {
      try { await worker.terminate(); } catch (e) { /* ignore */ }
    }
  } catch (err) {
    status.textContent = 'OCR is unavailable right now (' + err.message + '). Paste the note text below instead — the guide still works from pasted text.';
  } finally {
    ocrRunning = false;
    btn.disabled = false;
  }
}

// ---- Voice: live transcription via the Web Speech API ----
let recog = null;
let recogActive = false;
function toggleTranscribe() {
  const btn = $('transcribe-btn');
  const status = $('voice-status');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    status.textContent = 'Speech recognition is not supported in this browser (try Chrome). Paste a transcript below instead.';
    return;
  }
  if (recogActive && recog) { try { recog.stop(); } catch (e) { /* ignore */ } return; }
  try {
    recog = new SR();
    recog.lang = ($('transcribe-lang') && $('transcribe-lang').value) || 'zh-CN';
    recog.interimResults = false;
    recog.continuous = true;
    recog.onresult = (event) => {
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
      }
      if (finalText.trim()) {
        const box = $('voice-text');
        box.value = box.value.trim() ? box.value.trim() + ' ' + finalText.trim() : finalText.trim();
        scheduleSave();
        status.textContent = 'Transcribed: “' + finalText.trim().slice(0, 80) + '” — keep speaking, or press Stop.';
      }
    };
    recog.onerror = (event) => {
      recogActive = false;
      btn.textContent = '🎙️ Transcribe speech';
      status.textContent = 'Speech recognition stopped (' + (event && event.error ? event.error : 'error') + '). Paste a transcript below instead.';
    };
    recog.onend = () => {
      recogActive = false;
      btn.textContent = '🎙️ Transcribe speech';
      if (status.textContent.indexOf('Listening') === 0) {
        status.textContent = 'Stopped listening. Paste a transcript below if anything is missing.';
      }
    };
    recog.start();
    recogActive = true;
    btn.textContent = '■ Stop transcribing';
    status.textContent = 'Listening… speak now. (Uses your browser’s built-in speech service.)';
  } catch (err) {
    recogActive = false;
    status.textContent = 'Speech recognition could not start (' + err.message + '). Paste a transcript below instead.';
  }
}

// Voice recording
let mediaRecorder = null, chunks = [];
$('rec-start').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    chunks = [];
    mediaRecorder.ondataavailable = e => chunks.push(e.data);
    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      const url = URL.createObjectURL(blob);
      const p = $('rec-player'); p.src = url; p.hidden = false;
      $('rec-status').textContent = 'Recording saved for playback. Paste a transcript below, or use “Transcribe speech”, to include it in the guide.';
      stream.getTracks().forEach(t => t.stop());
    };
    mediaRecorder.start();
    $('rec-start').disabled = true; $('rec-stop').disabled = false;
    $('rec-status').textContent = 'Recording… press Stop when done.';
  } catch (err) { $('rec-status').textContent = 'Microphone unavailable: ' + err.message + ' You can upload an audio file instead.'; }
});
$('rec-stop').addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  $('rec-start').disabled = false; $('rec-stop').disabled = true;
});
$('audio-input').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  audioFile = f;
  const p = $('rec-player'); p.src = URL.createObjectURL(f); p.hidden = false;
  $('voice-status').textContent = 'Audio attached: ' + f.name + '. Press “Transcribe uploaded audio” for Whisper, or “Transcribe speech” for live speech, or paste a transcript below.';
  $('whisper-status').textContent = f.size > MAX_AUDIO_BYTES
    ? 'Note: this file is over 25 MB (' + (f.size / 1048576).toFixed(1) + ' MB) — too large for transcription. Use a shorter clip, or paste a transcript below.'
    : '';
});

setupDrop('pdf-drop', 'pdf-input', handlePdf);
setupDrop('note-drop', 'note-input', handleNote);
$('ocr-btn').addEventListener('click', runOcr);
$('transcribe-btn').addEventListener('click', toggleTranscribe);
$('whisper-btn').addEventListener('click', runWhisperFile);
$('enhance-btn').addEventListener('click', runEnhance);
['llm-endpoint', 'llm-model', 'llm-key', 'llm-transcribe-model'].forEach(id => {
  $(id).addEventListener('input', () => { saveLlmSettings(); updateEnhanceState(); });
  $(id).addEventListener('change', () => { saveLlmSettings(); updateEnhanceState(); });
});
$('prefer-api-transcribe').addEventListener('change', saveLlmSettings);
$('save-guide-btn').addEventListener('click', saveCurrentGuide);
$('export-data-btn').addEventListener('click', exportAllData);
$('import-input').addEventListener('change', e => { const f = e.target.files[0]; if (f) importDataFile(f); e.target.value = ''; });
$('anki-btn').addEventListener('click', exportAnki);
$('guide-search').addEventListener('input', renderSavedGuides);
// Flashcard review buttons (delegated — cards are re-rendered on each stitch).
$('flashcards').addEventListener('click', (e) => {
  const btn = e.target.closest('.review-know, .review-dont');
  if (!btn) return;
  e.stopPropagation();
  const known = btn.classList.contains('review-know');
  const next = markReview(btn.getAttribute('data-front'), btn.getAttribute('data-back'), known);
  btn.textContent = known ? '✓ Known — next ' + next.due : '✗ Again — due today';
});
// Saved-guide list buttons (delegated).
$('saved-list').addEventListener('click', (e) => {
  const loadBtn = e.target.closest('.guide-load');
  const delBtn = e.target.closest('.guide-delete');
  if (loadBtn) loadSavedGuide(loadBtn.getAttribute('data-id'));
  if (delBtn) deleteSavedGuide(delBtn.getAttribute('data-id'));
});
$('sample-en-btn').addEventListener('click', () => loadSample('en'));
$('sample-zh-btn').addEventListener('click', () => loadSample('zh'));
['pdf-text', 'note-text', 'voice-text'].forEach(id => $(id).addEventListener('input', scheduleSave));
$('stitch-btn').addEventListener('click', stitch);
$('clear-btn').addEventListener('click', () => {
  ['pdf-text', 'note-text', 'voice-text'].forEach(id => { $(id).value = ''; });
  notePhotoDataUrl = null;
  try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
  $('output').hidden = true; $('note-preview').hidden = true; $('rec-player').hidden = true;
  currentQuiz = []; currentCards = [];
  ['pdf-status', 'note-status', 'voice-status', 'stitch-status'].forEach(id => { $(id).textContent = ''; });
});
$('check-quiz').addEventListener('click', () => {
  let correct = 0;
  document.querySelectorAll('.quiz-q').forEach((box, i) => {
    const picked = box.querySelector('input:checked');
    const ok = picked && picked.value === box.dataset.answer;
    box.classList.toggle('correct', !!ok); box.classList.toggle('wrong', !ok);
    if (ok) correct++;
  });
  // Reveal the source sentence for each question only now that it is checked.
  document.querySelectorAll('.quiz-source').forEach(el => { el.hidden = false; });
  $('quiz-score').textContent = 'Score: ' + correct + ' / ' + currentQuiz.length;
});
$('download-btn').addEventListener('click', () => {
  const lines = ['# FrankenStudy — Study Guide', '', '## Summary'];
  lines.push(...[...document.querySelectorAll('#summary p')].map(p => '- ' + p.textContent));
  lines.push('', '## Key points');
  lines.push(...[...document.querySelectorAll('#key-points li')].map(li => '- ' + li.textContent));
  if (currentCards.length) {
    lines.push('', '## Flashcards');
    currentCards.forEach(c => lines.push('- **' + c.front + '** → ' + c.back));
  }
  if (currentQuiz.length) {
    lines.push('', '## Quiz');
    currentQuiz.forEach((q, i) => {
      lines.push((i + 1) + '. ' + q.question);
      q.options.forEach(o => lines.push('   - ' + o + (o === q.answer ? ' (answer)' : '')));
    });
  }
  lines.push('', '## Sources');
  lines.push(...[...document.querySelectorAll('#sources-used li')].map(li => '- ' + li.textContent));
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/markdown' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'frankenstudy-guide.md'; a.click();
});

// Restore saved inputs on page load (refreshing does not lose your work).
// Guarded so Node unit tests can require this file without a DOM.
if (typeof document !== 'undefined') {
  restoreInputs();
  // Restore LLM settings (endpoint/model/key) from this browser only.
  (function restoreLlm() {
    const s = loadLlmSettings();
    if (s.endpoint) $('llm-endpoint').value = s.endpoint;
    if (s.model) $('llm-model').value = s.model;
    if (s.key) $('llm-key').value = s.key;
    if (s.transcribeModel) $('llm-transcribe-model').value = s.transcribeModel;
    if (s.preferApi) $('prefer-api-transcribe').checked = true;
    updateEnhanceState();
  })();
  renderSavedGuides();
  renderDueList();
}
// Expose for testing in Node / headless checks
if (typeof module !== 'undefined') module.exports = { splitSentences, scoreSentences, makeFlashcards, makeQuiz, topKeywords, words, hasCJK, definitionCard, SAMPLES, buildAnkiTsv, buildLlmRequest, nextReviewDue, reviewKey, REVIEW_STEPS, todayISO, addDaysISO, audioApiBase, audioTranscriptionsUrl, transcriptionLanguage, MAX_AUDIO_BYTES, buildBackupData, validateBackupData, BACKUP_FORMAT, BACKUP_VERSION };
