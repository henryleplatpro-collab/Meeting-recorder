// ─── DÉTECTION PLATEFORME ────────────────────────────────────────
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
const useWhisper = isIOS || isSafari;

if (isIOS) document.getElementById('iosBanner').style.display = 'block';

// ─── STATE ───────────────────────────────────────────────────────
let source = 'system';
let isRecording = false;
let timerInterval = null;
let startTime = null;
let audioCtx = null, analyser = null, animFrame = null;
let micStream = null, sysStream = null;
let mediaRecorder = null;
let audioChunks = [];
let recognition = null;
let finalTranscript = '';
let timestampedLines = [];
let recordingStartTime = null;

// ─── SOURCE ──────────────────────────────────────────────────────
function selectSource(s) {
  source = s;
  document.querySelectorAll('.tab-btn').forEach((b, i) => b.classList.toggle('active', i === (s === 'system' ? 0 : 1)));
  document.getElementById('sourceInfo').innerHTML = s === 'system'
    ? '<b>Micro + audio système</b> : capture tout (Teams, Zoom…).<br>Cochez <b>"Partager l\'audio"</b> dans la boîte de dialogue.'
    : '<b>Micro uniquement</b> : capture ta voix seule.';
}

// ─── TABS ────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.rtab').forEach((b, i) => b.classList.toggle('active', (i === 0) === (tab === 'summary')));
  document.getElementById('panelSummary').classList.toggle('active', tab === 'summary');
  document.getElementById('panelTranscript').classList.toggle('active', tab === 'transcript');
}

// ─── ENREGISTREMENT ──────────────────────────────────────────────
async function startRecording() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });

    if (source === 'system' && !isIOS) {
      try {
        sysStream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
      } catch(e) { console.warn('Partage écran annulé, micro seul.'); }
    }

    setupViz(micStream);
    recordingStartTime = Date.now();

    if (useWhisper) {
      // Mode Whisper : on enregistre l'audio pour transcrire après
      const streamToRecord = sysStream || micStream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      mediaRecorder = new MediaRecorder(streamToRecord, { mimeType });
      audioChunks = [];
      mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
      mediaRecorder.start(1000);
      document.getElementById('transcriptBox').innerHTML = '<span style="color:var(--text-muted);font-style:italic">Enregistrement en cours… La transcription sera générée à l\'arrêt.</span>';
    } else {
      // Mode Web Speech : transcription en direct
      startSpeechRecognition();
    }

    isRecording = true;
    startTime = Date.now();
    timerInterval = setInterval(updateTimer, 1000);
    setUIRecording(true);

  } catch(e) {
    alert('Impossible d\'accéder au micro : ' + e.message);
  }
}

function startSpeechRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  recognition = new SR();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'fr-FR';

  recognition.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) {
        const text = e.results[i][0].transcript.trim();
        const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
        finalTranscript += text + ' ';
        timestampedLines.push({ ts: elapsed, text });
      } else {
        interim += e.results[i][0].transcript;
      }
    }
    renderLiveTranscript(interim);
  };
  recognition.onerror = e => { if (e.error !== 'no-speech') console.error(e.error); };
  recognition.onend = () => { if (isRecording) recognition.start(); };
  recognition.start();
}

async function stopRecording() {
  isRecording = false;
  clearInterval(timerInterval);
  if (animFrame) cancelAnimationFrame(animFrame);
  if (audioCtx) { audioCtx.close(); audioCtx = null; }
  if (recognition) { recognition.onend = null; recognition.stop(); recognition = null; }

  setUIRecording(false);

  if (useWhisper && mediaRecorder) {
    mediaRecorder.stop();
    document.getElementById('transcriptBox').innerHTML = '<div class="loading"><div class="spinner"></div>Transcription Whisper en cours…</div>';
    document.getElementById('btnSummarize').disabled = true;

    await new Promise(r => mediaRecorder.onstop = r);

    const mimeType = audioChunks[0]?.type || 'audio/webm';
    const audioBlob = new Blob(audioChunks, { type: mimeType });
    await transcribeWithWhisper(audioBlob);
  } else {
    renderFullTranscript();
    document.getElementById('btnSummarize').disabled = finalTranscript.trim().length < 10;
  }

  if (micStream) micStream.getTracks().forEach(t => t.stop());
  if (sysStream) sysStream.getTracks().forEach(t => t.stop());
}

// ─── WHISPER ─────────────────────────────────────────────────────
async function transcribeWithWhisper(audioBlob) {
  try {
    const formData = new FormData();
    formData.append('file', audioBlob, 'audio.webm');

    const resp = await fetch('/api/transcribe', {
      method: 'POST',
      body: formData
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.error || 'Erreur serveur');
    }

    const data = await resp.json();
    const text = data.text || '';
    finalTranscript = text;

    // Découpe en lignes avec timestamps estimés
    const duration = Math.floor((Date.now() - recordingStartTime) / 1000);
    const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
    const step = duration / sentences.length;
    timestampedLines = sentences.map((s, i) => ({ ts: Math.floor(i * step), text: s.trim() }));

    document.getElementById('transcriptBox').textContent = text;
    renderFullTranscript();
    document.getElementById('btnSummarize').disabled = text.trim().length < 10;

  } catch(e) {
    document.getElementById('transcriptBox').innerHTML = `<div class="error-msg">Erreur Whisper : ${e.message}</div>`;
  }
}

// ─── RÉSUMÉ IA ───────────────────────────────────────────────────
async function summarize() {
  const text = finalTranscript.trim();
  if (!text) return;

  switchTab('summary');
  document.getElementById('summaryContent').innerHTML = '<div class="loading"><div class="spinner"></div>Analyse en cours…</div>';
  document.getElementById('btnSummarize').disabled = true;

  const prompt = `Tu es un assistant qui analyse des transcriptions de réunions professionnelles françaises.

Voici la transcription :
"""
${text}
"""

Réponds UNIQUEMENT en JSON valide, sans aucun texte autour :
{
  "decisions": ["décision 1", "décision 2"],
  "todos": ["action 1 — responsable si mentionné", "action 2"]
}

- "decisions" : points clés, conclusions et décisions prises.
- "todos" : actions concrètes à réaliser, avec responsable et échéance si mentionnés.
- Tableaux vides [] si aucun élément.`;

  try {
    const resp = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: prompt })
    });

    if (!resp.ok) throw new Error('Erreur serveur résumé');
    const data = await resp.json();
    renderSummary(data);

  } catch(e) {
    document.getElementById('summaryContent').innerHTML = `<div class="error-msg">Erreur : ${e.message}</div>`;
  }

  document.getElementById('btnSummarize').disabled = false;
}

// ─── RENDER ──────────────────────────────────────────────────────
function renderLiveTranscript(interim) {
  const box = document.getElementById('transcriptBox');
  box.innerHTML = escHtml(finalTranscript) + (interim ? `<span class="interim">${escHtml(interim)}</span>` : '');
  box.scrollTop = box.scrollHeight;
}

function renderFullTranscript() {
  const box = document.getElementById('fullTranscriptBox');
  if (!timestampedLines.length) return;
  box.innerHTML = timestampedLines.map(l =>
    `<div class="ts-line"><span class="ts-stamp">[${formatTS(l.ts)}]</span><span class="ts-text">${escHtml(l.text)}</span></div>`
  ).join('');
}

function renderSummary({ decisions = [], todos = [] }) {
  let html = '<div class="sum-section">';
  html += `<div class="sum-title dec">✦ Points clés & décisions <span class="badge badge-g">${decisions.length}</span></div>`;
  if (decisions.length) {
    html += `<ul class="sum-list dec">${decisions.map(d => `<li>— ${escHtml(d)}</li>`).join('')}</ul>`;
  } else {
    html += '<div class="empty-state" style="padding:6px">Aucune décision détectée</div>';
  }
  html += '</div><div class="sum-section">';
  html += `<div class="sum-title todo">☑ Actions à faire <span class="badge badge-b">${todos.length}</span></div>`;
  if (todos.length) {
    html += `<ul class="sum-list todo">${todos.map((t, i) =>
      `<li><div class="chk" id="chk${i}" onclick="toggleChk(${i})"></div><span id="tt${i}">${escHtml(t)}</span></li>`
    ).join('')}</ul>`;
  } else {
    html += '<div class="empty-state" style="padding:6px">Aucune action détectée</div>';
  }
  html += '</div>';
  document.getElementById('summaryContent').innerHTML = html;
}

function toggleChk(i) {
  const el = document.getElementById('chk' + i);
  const txt = document.getElementById('tt' + i);
  el.classList.toggle('done');
  txt.style.textDecoration = el.classList.contains('done') ? 'line-through' : '';
  txt.style.color = el.classList.contains('done') ? 'var(--text-muted)' : '';
}

// ─── VIZ ─────────────────────────────────────────────────────────
function setupViz(stream) {
  audioCtx = new AudioContext();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  audioCtx.createMediaStreamSource(stream).connect(analyser);
  drawViz();
}
function drawViz() {
  const canvas = document.getElementById('vizCanvas');
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth * window.devicePixelRatio;
  canvas.height = 48 * window.devicePixelRatio;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  const w = canvas.offsetWidth, h = 48;
  const buf = new Uint8Array(analyser.frequencyBinCount);
  const bw = w / buf.length * 1.8;
  function frame() {
    animFrame = requestAnimationFrame(frame);
    analyser.getByteFrequencyData(buf);
    ctx.clearRect(0, 0, w, h);
    buf.forEach((v, i) => {
      const bh = (v / 255) * h;
      ctx.fillStyle = `rgba(0,212,170,${0.35 + (v/255)*0.65})`;
      ctx.fillRect(i * bw * 1.5, h - bh, bw, bh);
    });
  }
  frame();
}

// ─── TIMER ───────────────────────────────────────────────────────
function updateTimer() {
  const s = Math.floor((Date.now() - startTime) / 1000);
  document.getElementById('timer').textContent =
    `${pad(Math.floor(s/3600))}:${pad(Math.floor((s%3600)/60))}:${pad(s%60)}`;
}
function pad(n) { return String(n).padStart(2, '0'); }
function formatTS(s) { return `${pad(Math.floor(s/60))}:${pad(s%60)}`; }

// ─── UI ──────────────────────────────────────────────────────────
function setUIRecording(on) {
  document.getElementById('btnStart').disabled = on;
  document.getElementById('btnStop').disabled = !on;
  document.getElementById('btnSummarize').disabled = true;
  document.getElementById('statusBadge').textContent = on ? '● Enregistrement' : 'Arrêté';
  document.getElementById('statusBadge').style.color = on ? 'var(--rec)' : '';
  document.getElementById('recDot').classList.toggle('active', on);
  document.getElementById('recLabel').textContent = on ? 'REC' : 'OFF';
}

function clearAll() {
  if (isRecording) stopRecording();
  finalTranscript = '';
  timestampedLines = [];
  audioChunks = [];
  document.getElementById('transcriptBox').innerHTML = '';
  document.getElementById('fullTranscriptBox').innerHTML = '<div class="empty-state">La transcription complète apparaîtra ici</div>';
  document.getElementById('summaryContent').innerHTML = '<div class="empty-state">Lance l\'enregistrement puis clique sur "Résumer"</div>';
  document.getElementById('timer').textContent = '00:00:00';
  document.getElementById('btnSummarize').disabled = true;
  document.getElementById('statusBadge').textContent = 'En attente';
  document.getElementById('statusBadge').style.color = '';
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
