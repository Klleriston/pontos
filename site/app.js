import {
  todayKey, loadState, saveState, toggleTask, isDone, kidPoints, isUnlocked,
  history, streak, setKid, addTask, updateTask, removeTask, exportBackup, parseBackup,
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

// ---- Histórico ----

const shortDate = (day) => day.slice(8, 10) + '/' + day.slice(5, 7);

function renderHistorico(day) {
  $('#historico').innerHTML = `<div class="players">${state.kids.map((kid) => {
    const rows = history(state, kid.id, day).map((h) => `<li class="${h.unlocked ? 'is-go' : ''}">
      <span class="h-day">${h.day === day ? 'Hoje' : shortDate(h.day)}</span>
      <span class="h-mark" aria-label="${h.unlocked ? 'liberado' : 'não liberado'}">${h.unlocked ? '▶' : '·'}</span>
      <span class="h-pts">${h.points}/${h.goal}</span>
    </li>`).join('');
    const n = streak(state, kid.id, day);
    return `<article class="player">
      <h2 class="player-name">${esc(kid.name)}</h2>
      <p class="streak">🔥 Sequência: ${n} ${n === 1 ? 'dia' : 'dias'}</p>
      <ul class="hist">${rows}</ul>
    </article>`;
  }).join('')}</div>`;
}

// ---- Ajustes ----

function renderAjustes() {
  const kids = state.kids.map((kid, i) => `<article class="player">
    <p class="player-tag">Player ${i + 1}</p>
    <form novalidate class="form-row" data-form="kid" data-kid="${kid.id}">
      <label>Nome <input name="name" value="${esc(kid.name)}" maxlength="20" required></label>
      <label>Meta diária <input name="goal" type="number" inputmode="numeric" min="1" max="9999" step="1" value="${kid.goal}" required></label>
      <button class="btn" type="submit">Salvar</button>
      <p class="msg" aria-live="polite"></p>
    </form>
    <h3 class="sub">Tarefas</h3>
    ${kid.tasks.length ? '' : '<p class="empty">Nenhuma tarefa. Adicione abaixo.</p>'}
    ${kid.tasks.map((t) => `<form novalidate class="form-row task-row" data-form="task" data-kid="${kid.id}" data-task="${t.id}">
      <input name="name" value="${esc(t.name)}" maxlength="40" aria-label="Nome da tarefa" required>
      <input name="points" type="number" inputmode="numeric" min="1" max="999" step="1" value="${t.points}" aria-label="Pontos" required>
      <button class="btn" type="submit">Salvar</button>
      <button class="btn btn-ghost" type="button" data-action="remove">Remover</button>
      <p class="msg" aria-live="polite"></p>
    </form>`).join('')}
  </article>`).join('');

  $('#ajustes').innerHTML = `<div class="players">${kids}</div>
  <div class="players settings-extra">
    <article class="player">
      <h2 class="player-name">Nova tarefa</h2>
      <form novalidate class="form-row" data-form="new-task">
        <label>Nome <input name="name" maxlength="40" required></label>
        <label>Pontos <input name="points" type="number" inputmode="numeric" min="1" max="999" step="1" value="10" required></label>
        <label>Para <select name="who">
          ${state.kids.map((k) => `<option value="${k.id}">${esc(k.name)}</option>`).join('')}
          <option value="both">Os dois</option>
        </select></label>
        <button class="btn" type="submit">Adicionar</button>
        <p class="msg" aria-live="polite"></p>
      </form>
    </article>
    <article class="player">
      <h2 class="player-name">Backup</h2>
      <p>Os pontos ficam salvos só neste navegador. Exporte um backup de vez em quando.</p>
      <div class="form-row">
        <button class="btn" type="button" data-action="export">Exportar backup</button>
        <label class="btn btn-ghost file-btn">Importar backup<input type="file" accept=".json,application/json" data-action="import" hidden></label>
        <p class="msg" id="backup-msg" aria-live="polite"></p>
      </div>
    </article>
  </div>`;
}

function flash(selector, text, ok = true) {
  const el = document.querySelector(selector);
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-error', !ok);
}

const formSel = (f) => `form[data-form="${f.dataset.form}"]`
  + (f.dataset.kid ? `[data-kid="${f.dataset.kid}"]` : '')
  + (f.dataset.task ? `[data-task="${f.dataset.task}"]` : '') + ' .msg';

// ---- Render geral ----

const renderers = { hoje: renderHoje, historico: renderHistorico, ajustes: renderAjustes };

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

$('#ajustes').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f));
  const sel = formSel(f);
  try {
    if (f.dataset.form === 'kid') {
      commit(setKid(state, f.dataset.kid, data));
      flash(sel, 'Salvo');
    } else if (f.dataset.form === 'task') {
      commit(updateTask(state, f.dataset.kid, f.dataset.task, data));
      flash(sel, 'Salvo');
    } else if (f.dataset.form === 'new-task') {
      const ids = data.who === 'both' ? state.kids.map((k) => k.id) : [data.who];
      commit(addTask(state, ids, data.name, data.points));
      flash(sel, 'Tarefa adicionada');
    }
  } catch (err) {
    flash(sel, err.message, false);
  }
});

$('#ajustes').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (btn?.dataset.action === 'remove') {
    const f = btn.closest('form');
    const kid = state.kids.find((k) => k.id === f.dataset.kid);
    const task = kid.tasks.find((t) => t.id === f.dataset.task);
    if (confirm(`Remover "${task.name}" de ${kid.name}?`)) commit(removeTask(state, kid.id, task.id));
  } else if (btn?.dataset.action === 'export') {
    const url = URL.createObjectURL(new Blob([exportBackup(state)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `pontos-backup-${todayKey()}.json` });
    a.click();
    URL.revokeObjectURL(url);
    flash('#backup-msg', 'Backup exportado');
  }
});

$('#ajustes').addEventListener('change', async (e) => {
  if (e.target.dataset.action !== 'import') return;
  const file = e.target.files[0];
  if (!file) return;
  try {
    const next = parseBackup(await file.text());
    if (!confirm('Substituir os dados atuais pelo backup?')) return;
    commit(next);
    flash('#backup-msg', 'Backup importado');
  } catch (err) {
    flash('#backup-msg', err.message, false);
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
