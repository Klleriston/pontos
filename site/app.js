import {
  todayKey, loadState, saveState, toggleTask, isDone, kidPoints, isUnlocked,
} from './logic.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const storage = (() => { try { return window.localStorage; } catch { return null; } })();
let state = loadState(storage);
let tab = 'hoje';
let renderedDay = todayKey();

function commit(next) {
  state = next;
  $('#warn').hidden = saveState(storage, state);
  render();
}

// ---- Som 8-bit ----

const MUTE_KEY = 'pontos:mute';
let muted = false;
try { muted = storage.getItem(MUTE_KEY) === '1'; } catch { /* sem storage */ }
let audio;

function beep(notes, dur = 0.09) {
  if (muted) return;
  try {
    audio ??= new AudioContext();
    notes.forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const t = audio.currentTime + i * dur;
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur);
    });
  } catch { /* navegador sem Web Audio */ }
}

const sfx = {
  check: () => beep([880], 0.06),
  uncheck: () => beep([330], 0.06),
  levelUp: () => beep([523, 659, 784, 1047, 1319], 0.11),
};

function renderMute() {
  $('#mute').textContent = muted ? '🔇' : '🔊';
  $('#mute').setAttribute('aria-label', muted ? 'Som desligado' : 'Som ligado');
}

// ---- Hoje ----

function playerCard(kid, index, day) {
  const pts = kidPoints(state, kid.id, day);
  const go = isUnlocked(state, kid.id, day);
  const filled = Math.floor(Math.min(1, pts / kid.goal) * 10);
  const bar = Array.from({ length: 10 }, (_, i) => `<span class="${i < filled ? 'on' : ''}"></span>`).join('');
  const tasks = kid.tasks.map((t) => {
    const done = isDone(state, kid.id, t.id, day);
    return `<li><button type="button" class="task" data-kid="${kid.id}" data-task="${t.id}" aria-pressed="${done}">
      <span class="box" aria-hidden="true">${done ? '✓' : ''}</span>
      <span class="name">${esc(t.name)}</span>
      <span class="pts">+${t.points}</span>
    </button></li>`;
  }).join('');
  const missing = kid.goal - pts;
  return `<article class="player ${go ? 'is-go' : ''}">
    <p class="player-tag">Player ${index + 1}</p>
    <div class="player-head">
      <h2 class="player-name">${esc(kid.name)}</h2>
      <span class="score">${pts}/${kid.goal}</span>
    </div>
    <div class="xp" role="progressbar" aria-valuemin="0" aria-valuemax="${kid.goal}" aria-valuenow="${pts}" aria-label="Pontos de ${esc(kid.name)}">${bar}</div>
    <p class="status">${go ? '▶ Play! Computador liberado' : `🔒 Faltam ${missing} pts`}</p>
    ${kid.tasks.length ? `<ul class="tasks">${tasks}</ul>` : '<p class="empty">Nenhuma tarefa ainda. Crie em Ajustes.</p>'}
  </article>`;
}

function renderHoje(day) {
  $('#hoje').innerHTML = state.kids.map((k, i) => playerCard(k, i, day)).join('');
}

function showLevelUp(name) {
  $('#levelup-name').textContent = name;
  $('#levelup').hidden = false;
  sfx.levelUp();
  clearTimeout(showLevelUp.timer);
  showLevelUp.timer = setTimeout(() => { $('#levelup').hidden = true; }, 2500);
}

// ---- Render geral ----

const renderers = { hoje: renderHoje };

function render() {
  const day = todayKey();
  renderedDay = day;
  $('#date').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  for (const btn of document.querySelectorAll('.tabs button')) {
    const active = btn.dataset.tab === tab;
    if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    $(`#${btn.dataset.tab}`).hidden = !active;
  }
  renderers[tab]?.(day);
  renderMute();
}

// ---- Eventos ----

$('#hoje').addEventListener('click', (e) => {
  const btn = e.target.closest('.task');
  if (!btn) return;
  const { kid, task } = btn.dataset;
  const day = todayKey();
  const wasGo = isUnlocked(state, kid, day);
  const next = toggleTask(state, kid, task, day);
  commit(next);
  if (!wasGo && isUnlocked(next, kid, day)) {
    showLevelUp(next.kids.find((k) => k.id === kid).name);
  } else {
    (isDone(next, kid, task, day) ? sfx.check : sfx.uncheck)();
  }
});

$('.tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (!btn) return;
  tab = btn.dataset.tab;
  render();
});

$('#mute').addEventListener('click', () => {
  muted = !muted;
  try { storage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* sem storage */ }
  renderMute();
});

$('#levelup').addEventListener('click', () => { $('#levelup').hidden = true; });

// Virada do dia com a página aberta
const refreshIfNewDay = () => { if (todayKey() !== renderedDay) render(); };
document.addEventListener('visibilitychange', refreshIfNewDay);
setInterval(refreshIfNewDay, 60_000);

render();
