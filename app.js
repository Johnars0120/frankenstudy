/* FrankenStudy — client-side stitching.
   No data leaves the browser. PDF text uses pdf.js (CDN) when available.
   OCR and speech recognition are NOT run here: note/voice text is supplied
   by the user in the textareas, and the UI says so plainly. */
'use strict';

const $ = (id) => document.getElementById(id);
const STOP = new Set(('a,an,the,and,or,but,if,then,else,when,while,of,at,by,for,with,about,into,through,after,over,between,out,against,during,without,before,under,around,among,is,are,was,were,be,been,being,have,has,had,do,does,did,will,would,shall,should,can,could,may,might,must,this,that,these,those,i,you,he,she,it,we,they,my,your,his,her,its,our,their,me,him,us,them,what,which,who,whom,how,why,not,no,yes,from,as,to,in,on,per,via,etc,also,more,most,other,some,any,each,used,use,using,one,two,three,first,second,third').split(','));

function splitSentences(text) {
  return (text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9“"\(])/).map(s => s.trim()).filter(s => s.length > 12);
}
function words(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9\s\-']/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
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
function makeFlashcards(scored, corpus) {
  const cards = [];
  // Definition-style sentences first: "X is / are / refers to / means ..."
  const defs = scored.filter(x => /\b(is|are|refers to|means|is defined as)\b/i.test(x.sentence));
  for (const d of defs.slice(0, 3)) {
    const m = d.sentence.match(/^(.+?)\s+(is|are|refers to|means|is defined as)\s+(.+)$/i);
    if (m) cards.push({ front: 'What is ' + m[1].trim() + '?', back: d.sentence });
  }
  for (const s of scored) {
    if (cards.length >= 6) break;
    const kws = topKeywords(s.sentence, 2);
    if (!kws.length) continue;
    const front = 'Key idea: ' + kws.join(' / ');
    if (!cards.some(c => c.front === front)) cards.push({ front, back: s.sentence });
  }
  return cards.slice(0, 6);
}
function makeQuiz(scored, corpus) {
  const kws = topKeywords(corpus, 30);
  const quiz = [];
  for (const s of scored) {
    if (quiz.length >= 5) break;
    const ws = words(s.sentence);
    const cand = ws.find(w => kws.includes(w) && w.length >= 4);
    if (!cand) continue;
    const re = new RegExp('\\b' + cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    const q = s.sentence.replace(re, '_____');
    if (q === s.sentence) continue;
    const distractors = kws.filter(k => k !== cand).slice(0, 3);
    while (distractors.length < 3) distractors.push('none of these');
    const options = shuffle([cand, ...distractors.slice(0, 3)]);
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
  const cards = makeFlashcards(scored, corpus);
  currentQuiz = makeQuiz(scored, corpus);

  $('source-summary').textContent = 'Stitched from: ' + parts.map(p => p.label).join(' + ') + ' — ' + sentences.length + ' sentences found.';
  $('summary').innerHTML = summary.map(s => '<p>' + escapeHtml(s) + '</p>').join('');
  $('key-points').innerHTML = keyPoints.map(s => '<li>' + escapeHtml(s) + '</li>').join('');
  $('flashcards').innerHTML = cards.map((c, i) =>
    '<div class="flash" tabindex="0" role="button" aria-label="Flashcard ' + (i + 1) + '"><div class="flash-inner">' +
    '<div class="flash-face"><strong>' + escapeHtml(c.front) + '</strong></div>' +
    '<div class="flash-face flash-back">' + escapeHtml(c.back) + '</div></div></div>').join('');
  document.querySelectorAll('.flash').forEach(el => {
    const flip = () => el.classList.toggle('flipped');
    el.addEventListener('click', flip);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  });
  $('quiz').innerHTML = currentQuiz.map((q, i) =>
    '<div class="quiz-q" data-answer="' + escapeHtml(q.answer) + '"><p><strong>Q' + (i + 1) + '.</strong> ' + escapeHtml(q.question) + '</p>' +
    q.options.map(o => '<label><input type="radio" name="q' + i + '" value="' + escapeHtml(o) + '"> ' + escapeHtml(o) + '</label>').join('') +
    '<p class="hint">Source sentence: ' + escapeHtml(q.source) + '</p></div>').join('') ||
    '<p>No quiz could be generated from this text — add more varied sentences.</p>';
  $('quiz-score').textContent = '';
  $('sources-used').innerHTML = parts.map(p => '<li><strong>' + escapeHtml(p.label) + ':</strong> ' + p.text.split(/\s+/).length + ' words</li>').join('');
  $('output').hidden = false;
  $('stitch-status').textContent = 'Stitched! ' + summary.length + ' summary sentences, ' + keyPoints.length + ' key points, ' + cards.length + ' flashcards, ' + currentQuiz.length + ' quiz questions.';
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
    $('pdf-status').textContent = 'Extracted ' + text.trim().split(/\s+/).length + ' words from ' + pdf.numPages + ' page(s).';
  } catch (err) {
    $('pdf-status').textContent = 'Could not parse this PDF automatically: ' + err.message + ' Paste the text below instead.';
  }
}
function handleNote(file) {
  const reader = new FileReader();
  reader.onload = () => { const img = $('note-preview'); img.src = reader.result; img.hidden = false; $('note-status').textContent = 'Photo attached: ' + file.name + '. Paste the note text below so it can be used in the guide (no OCR in this build).'; };
  reader.readAsDataURL(file);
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
      $('rec-status').textContent = 'Recording saved for playback. Paste a transcript below to include it in the guide.';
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
  $('voice-status').textContent = 'Audio attached: ' + f.name + '. Paste a transcript below to include it in the guide.';
});

setupDrop('pdf-drop', 'pdf-input', handlePdf);
setupDrop('note-drop', 'note-input', handleNote);
$('stitch-btn').addEventListener('click', stitch);
$('clear-btn').addEventListener('click', () => {
  ['pdf-text', 'note-text', 'voice-text'].forEach(id => { $(id).value = ''; });
  $('output').hidden = true; $('note-preview').hidden = true; $('rec-player').hidden = true;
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
  $('quiz-score').textContent = 'Score: ' + correct + ' / ' + currentQuiz.length;
});
$('download-btn').addEventListener('click', () => {
  const md = '# FrankenStudy — Study Guide\n\n' +
    '## Summary\n' + [...document.querySelectorAll('#summary p')].map(p => '- ' + p.textContent).join('\n') + '\n\n' +
    '## Key points\n' + [...document.querySelectorAll('#key-points li')].map(li => '- ' + li.textContent).join('\n') + '\n\n' +
    '## Sources\n' + [...document.querySelectorAll('#sources-used li')].map(li => '- ' + li.textContent).join('\n') + '\n';
  const blob = new Blob([md], { type: 'text/markdown' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'frankenstudy-guide.md'; a.click();
});
// Expose for testing in Node / headless checks
if (typeof module !== 'undefined') module.exports = { splitSentences, scoreSentences, makeFlashcards, makeQuiz, topKeywords };
