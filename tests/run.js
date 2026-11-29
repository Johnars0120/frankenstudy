'use strict';
// FrankenStudy — Node unit tests for the pure functions in app.js.
// No dependencies, no network. Run from the repo root:
//   node tests/run.js        (or: npm test)
//
// app.js wires DOM listeners at load time, so the minimum DOM + localStorage
// surface it touches is stubbed before requiring it. The tests below only
// exercise the pure, exported functions — nothing here touches the network,
// the real DOM, or a real API key.

function makeElement() {
  return {
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    checked: false,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {},
    removeEventListener() {},
    click() {},
    focus() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
    getAttribute() { return null; },
    setAttribute() {},
    appendChild() {}
  };
}
const elementCache = {};
global.document = {
  getElementById(id) { return (elementCache[id] = elementCache[id] || makeElement()); },
  createElement() { return makeElement(); },
  querySelectorAll() { return []; }
};
const storage = new Map();
global.localStorage = {
  getItem(k) { return storage.has(k) ? storage.get(k) : null; },
  setItem(k, v) { storage.set(k, String(v)); },
  removeItem(k) { storage.delete(k); },
  clear() { storage.clear(); }
};

const fs = require('fs');
const path = require('path');
const app = require(path.join(__dirname, '..', 'app.js'));

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; }
  else {
    failed++;
    failures.push(name + (extra !== undefined ? ' — ' + extra : ''));
    console.log('FAIL — ' + name + (extra !== undefined ? ' — ' + extra : ''));
  }
}
function equal(name, actual, expected) {
  check(name, actual === expected, 'got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected));
}
function throws(name, fn) {
  let threw = false;
  try { fn(); } catch (e) { threw = true; }
  check(name, threw);
}

const EN = [app.SAMPLES.en.pdf, app.SAMPLES.en.note, app.SAMPLES.en.voice].join(' ');
const ZH = [app.SAMPLES.zh.pdf, app.SAMPLES.zh.note, app.SAMPLES.zh.voice].join(' ');

// ---- Sentence splitting ----
const enSentences = app.splitSentences(EN);
const zhSentences = app.splitSentences(ZH);
equal('EN sample splits into 18 sentences', enSentences.length, 18);
equal('ZH sample splits into 16 sentences', zhSentences.length, 16);
equal('splitSentences("") is empty', app.splitSentences('').length, 0);
equal('splitSentences filters tiny fragments', app.splitSentences('Hi there. This is a longer sentence here.').length, 1);
check('splitSentences keeps short Chinese sentences', app.splitSentences('过拟合是指模型记住了数据。').length === 1);
check('EN sentences contain the overfitting sentence',
  enSentences.some(s => s.includes('Overfitting happens when a model memorises')));
check('ZH sentences contain the 过拟合 sentence',
  zhSentences.some(s => s.includes('过拟合是指模型记住了训练数据')));

// ---- Scoring / keywords ----
const scored = app.scoreSentences(enSentences);
equal('scoreSentences keeps every sentence', scored.length, enSentences.length);
check('scoreSentences sorts by score descending',
  scored.every((x, i) => i === 0 || x.score <= scored[i - 1].score + 1e-9));
check('scoreSentences entries have sentence + score',
  scored.every(x => typeof x.sentence === 'string' && typeof x.score === 'number'));
const kws = app.topKeywords(EN, 12);
check('topKeywords finds frequent words', kws.includes('weights') || kws.includes('training'));
equal('topKeywords respects the limit', app.topKeywords(EN, 3).length, 3);
check('topKeywords scores Chinese bigrams', app.topKeywords(ZH, 12).length > 0);
check('words() does not strip Chinese text', app.words('神经网络训练').length > 0);

// ---- Flashcards ----
const enCards = app.makeFlashcards(scored, EN);
const zhScored = app.scoreSentences(zhSentences);
const zhCards = app.makeFlashcards(zhScored, ZH);
equal('EN flashcards: 6 cards', enCards.length, 6);
equal('ZH flashcards: 6 cards', zhCards.length, 6);
check('EN flashcards: no "What is If/When/This" bug',
  enCards.every(c => !/^What is (If|When|This|It|There)\b/.test(c.front)));
check('EN flashcards: at least one definition card',
  enCards.some(c => c.front.startsWith('What is ')));
check('ZH flashcards: includes 什么是过拟合？',
  zhCards.some(c => c.front === '什么是过拟合？'));
check('ZH flashcards: no half-word fronts',
  zhCards.every(c => !c.front.includes('过拟') || c.front.includes('过拟合')));
check('flashcard fronts are unique',
  new Set(enCards.map(c => c.front)).size === enCards.length);

// ---- Quiz ----
const enQuiz = app.makeQuiz(scored, EN);
const zhQuiz = app.makeQuiz(zhScored, ZH);
equal('EN quiz: 5 questions', enQuiz.length, 5);
check('ZH quiz: at least 4 questions', zhQuiz.length >= 4);
for (const [label, quiz, corpus] of [['EN', enQuiz, enSentences], ['ZH', zhQuiz, zhSentences]]) {
  check(label + ' quiz: every question has a blank',
    quiz.every(q => q.question.includes('_____')));
  check(label + ' quiz: 4 unique options per question',
    quiz.every(q => q.options.length === 4 && new Set(q.options).size === 4));
  check(label + ' quiz: answer is among the options',
    quiz.every(q => q.options.includes(q.answer)));
  check(label + ' quiz: blank + answer reconstructs a real sentence',
    // Case-insensitive: keywords are stored lowercased, so a sentence-initial
    // capitalised word ("Overfitting") is blanked with the lowercase keyword.
    quiz.every(q => corpus.some(s => s.toLowerCase() === q.question.replace('_____', q.answer).toLowerCase())));
}

// ---- Anki export ----
const tsv = app.buildAnkiTsv(enCards);
equal('Anki TSV: one line per card', tsv.split('\n').length, 6);
check('Anki TSV: exactly one TAB per line',
  tsv.split('\n').every(line => (line.match(/\t/g) || []).length === 1));
check('Anki TSV: tabs/newlines inside a card are sanitised',
  app.buildAnkiTsv([{ front: 'a\tb\nc', back: 'x\ty' }]) === 'a b c\tx y');
equal('Anki TSV: empty list is empty', app.buildAnkiTsv([]), '');

// ---- Spaced review ----
const fixed = new Date(2026, 10, 29); // 2026-11-29
equal('review todayISO uses a fixed date', app.todayISO(fixed), '2026-11-29');
equal("Don't know: due today, step 0", JSON.stringify(app.nextReviewDue(2, false, fixed)), JSON.stringify({ step: 0, due: '2026-11-29' }));
equal('Know from step 0: +3 days, step 1', JSON.stringify(app.nextReviewDue(0, true, fixed)), JSON.stringify({ step: 1, due: '2026-12-02' }));
equal('Know from step 1: +7 days, step 2', JSON.stringify(app.nextReviewDue(1, true, fixed)), JSON.stringify({ step: 2, due: '2026-12-06' }));
equal('Know from last step: caps at +30 days', JSON.stringify(app.nextReviewDue(4, true, fixed)), JSON.stringify({ step: 4, due: '2026-12-29' }));
equal('REVIEW_STEPS', JSON.stringify(app.REVIEW_STEPS), JSON.stringify([1, 3, 7, 14, 30]));

// ---- LLM request builder ----
throws('buildLlmRequest throws without a key',
  () => app.buildLlmRequest({ endpoint: 'https://example.test/v1/chat/completions', model: 'm', key: '', sentences: enSentences }));
throws('buildLlmRequest throws without sentences',
  () => app.buildLlmRequest({ endpoint: 'https://example.test/v1/chat/completions', model: 'm', key: 'k', sentences: [] }));
const req = app.buildLlmRequest({ endpoint: 'https://example.test/v1/chat/completions', model: '', key: 'sk-test', sentences: enSentences.slice(0, 3) });
equal('buildLlmRequest uses the endpoint URL', req.url, 'https://example.test/v1/chat/completions');
equal('buildLlmRequest defaults the model to gpt-4o-mini', req.body.model, 'gpt-4o-mini');
equal('buildLlmRequest sends a Bearer key', req.headers.Authorization, 'Bearer sk-test');
check('buildLlmRequest instructs the model not to invent facts',
  req.body.messages[0].content.includes('Do not invent'));
check('buildLlmRequest sends only the stitched sentences',
  req.body.messages[1].content.includes('Overfitting happens'));

// ---- Audio API helpers ----
equal('audioApiBase strips /chat/completions',
  app.audioApiBase('https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1');
equal('audioApiBase keeps a plain base, minus trailing slash',
  app.audioApiBase('https://example.test/v1/'), 'https://example.test/v1');
equal('audioTranscriptionsUrl appends the path',
  app.audioTranscriptionsUrl('https://api.openai.com/v1/chat/completions'),
  'https://api.openai.com/v1/audio/transcriptions');
equal("transcriptionLanguage('zh-CN') is zh", app.transcriptionLanguage('zh-CN'), 'zh');
equal("transcriptionLanguage('en-US') is en", app.transcriptionLanguage('en-US'), 'en');
equal("transcriptionLanguage('auto') is empty", app.transcriptionLanguage('auto'), '');
equal('MAX_AUDIO_BYTES is 25 MB', app.MAX_AUDIO_BYTES, 25 * 1024 * 1024);

// ---- Backup / restore ----
const guide = {
  id: 'g1', title: 'Neural networks', date: '2026-11-29',
  summary: enSentences.slice(0, 3), keyPoints: enSentences.slice(0, 6),
  cards: enCards, quiz: enQuiz, sources: [], inputs: { pdf: EN, note: '', voice: '' },
  sentences: enSentences.length
};
const review = { 'What is Overfitting?': { front: 'What is Overfitting?', back: enSentences[2], step: 1, due: '2026-12-02', known: true, updated: '2026-11-29' } };
const backup = app.buildBackupData({
  guides: [guide], review,
  inputs: { pdf: EN, note: 'notes', voice: 'voice' },
  llm: { endpoint: 'https://example.test/v1/chat/completions', model: 'gpt-4o-mini', transcribeModel: 'whisper-1', preferApi: true, key: 'sk-should-not-be-in-backup' }
});
equal('backup format field', backup.format, 'frankenstudy-backup');
equal('backup version field', backup.version, 1);
check('backup exportedAt is an ISO date', typeof backup.exportedAt === 'string' && !isNaN(Date.parse(backup.exportedAt)));
equal('backup keeps the saved guide', backup.guides.length, 1);
equal('backup keeps the review record', Object.keys(backup.review).length, 1);
check('backup never contains the API key',
  !JSON.stringify(backup).includes('sk-should-not-be-in-backup'));
const roundTrip = app.validateBackupData(JSON.parse(JSON.stringify(backup)));
check('validateBackupData accepts a valid backup', roundTrip.ok === true);
equal('validateBackupData round-trips the guide', roundTrip.ok ? roundTrip.data.guides.length : -1, 1);
check('validateBackupData rejects null', app.validateBackupData(null).ok === false);
check('validateBackupData rejects a plain object', app.validateBackupData({}).ok === false);
check('validateBackupData rejects a wrong version',
  app.validateBackupData({ format: 'frankenstudy-backup', version: 99, guides: [], review: {} }).ok === false);
check('validateBackupData rejects a guide without cards',
  app.validateBackupData({ format: 'frankenstudy-backup', version: 1, guides: [{ id: 'x', title: 't', summary: [], quiz: [] }], review: {} }).ok === false);
check('validateBackupData rejects a review entry without due',
  app.validateBackupData({ format: 'frankenstudy-backup', version: 1, guides: [], review: { x: { front: 'f' } } }).ok === false);
check('validateBackupData rejects guides that are not a list',
  app.validateBackupData({ format: 'frankenstudy-backup', version: 1, guides: 'no', review: {} }).ok === false);

console.log('\n' + passed + ' passed, ' + failed + ' failed.');
if (failed) { console.log('Failures:\n- ' + failures.join('\n- ')); process.exit(1); }
