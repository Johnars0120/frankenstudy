/* FrankenStudy — client-side stitching.
   No data leaves this page for the study guide itself: PDF text uses pdf.js
   (CDN), OCR uses Tesseract.js (loaded from CDN only when you press the OCR
   button), and speech transcription uses the browser's built-in Web Speech
   API where supported (in Chrome that service runs in the cloud). No server,
   no account, no API key, no paid service. The optional API-key field is
   inert and is never sent anywhere. */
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
  saveInputs();

  $('source-summary').textContent = 'Stitched from: ' + parts.map(p => p.label).join(' + ') + ' — ' + sentences.length + ' sentences found.';
  $('summary').innerHTML = summary.map(s => '<p>' + escapeHtml(s) + '</p>').join('');
  $('key-points').innerHTML = keyPoints.map(s => '<li>' + escapeHtml(s) + '</li>').join('');
  $('flashcards').innerHTML = currentCards.map((c, i) =>
    '<div class="flash" tabindex="0" role="button" aria-label="Flashcard ' + (i + 1) + '"><div class="flash-inner">' +
    '<div class="flash-face"><strong>' + escapeHtml(c.front) + '</strong></div>' +
    '<div class="flash-face flash-back">' + escapeHtml(c.back) + '</div></div></div>').join('');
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
  $('output').scrollIntoView({ behavior: 'smooth' });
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
  const p = $('rec-player'); p.src = URL.createObjectURL(f); p.hidden = false;
  $('voice-status').textContent = 'Audio attached: ' + f.name + '. Paste a transcript below, or use “Transcribe speech”, to include it in the guide.';
});

setupDrop('pdf-drop', 'pdf-input', handlePdf);
setupDrop('note-drop', 'note-input', handleNote);
$('ocr-btn').addEventListener('click', runOcr);
$('transcribe-btn').addEventListener('click', toggleTranscribe);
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
restoreInputs();
// Expose for testing in Node / headless checks
if (typeof module !== 'undefined') module.exports = { splitSentences, scoreSentences, makeFlashcards, makeQuiz, topKeywords, words, hasCJK, definitionCard, SAMPLES };
