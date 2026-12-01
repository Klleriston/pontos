// Regras de pontuação. Funções puras: nunca mutam o estado recebido.

const pad = (n) => String(n).padStart(2, '0');

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function defaultState() {
  return {
    version: 1,
    kids: [
      {
        id: 'k1', name: 'Irmão 1', goal: 100,
        tasks: [
          { id: 't1', name: 'Arrumar a cama', points: 10 },
          { id: 't2', name: 'Lição de casa', points: 30 },
          { id: 't3', name: 'Escovar os dentes', points: 10 },
          { id: 't4', name: 'Guardar os brinquedos', points: 20 },
          { id: 't5', name: 'Ajudar na louça', points: 30 },
        ],
      },
      {
        id: 'k2', name: 'Irmão 2', goal: 60,
        tasks: [
          { id: 't6', name: 'Arrumar a cama', points: 10 },
          { id: 't7', name: 'Escovar os dentes', points: 10 },
          { id: 't8', name: 'Guardar os brinquedos', points: 20 },
          { id: 't9', name: 'Ler 15 minutos', points: 20 },
        ],
      },
    ],
    days: {},
  };
}

const findKid = (state, kidId) => state.kids.find((k) => k.id === kidId);
const doneIds = (state, kidId, day) => state.days[day]?.[kidId] ?? [];

export function isDone(state, kidId, taskId, day) {
  return doneIds(state, kidId, day).includes(taskId);
}

export function toggleTask(state, kidId, taskId, day) {
  const current = doneIds(state, kidId, day);
  const next = current.includes(taskId)
    ? current.filter((id) => id !== taskId)
    : [...current, taskId];
  return {
    ...state,
    days: { ...state.days, [day]: { ...state.days[day], [kidId]: next } },
  };
}

export function kidPoints(state, kidId, day) {
  const kid = findKid(state, kidId);
  if (!kid) return 0;
  const done = doneIds(state, kidId, day);
  return kid.tasks.reduce((sum, t) => (done.includes(t.id) ? sum + t.points : sum), 0);
}

export function isUnlocked(state, kidId, day) {
  const kid = findKid(state, kidId);
  return Boolean(kid) && kidPoints(state, kidId, day) >= kid.goal;
}

// ---- Edição ----

function cleanName(name, max) {
  const n = String(name ?? '').trim().slice(0, max);
  if (!n) throw new Error('Nome não pode ficar vazio');
  return n;
}

function cleanInt(value, min, max, message) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(message);
  return n;
}

const cleanGoal = (v) => cleanInt(v, 1, 9999, 'Meta deve ser um número inteiro entre 1 e 9999');
const cleanPoints = (v) => cleanInt(v, 1, 999, 'Pontos devem ser um número inteiro entre 1 e 999');

const mapKid = (state, kidId, fn) => ({
  ...state,
  kids: state.kids.map((k) => (k.id === kidId ? fn(k) : k)),
});

export function setKid(state, kidId, { name, goal }) {
  const clean = { name: cleanName(name, 20), goal: cleanGoal(goal) };
  return mapKid(state, kidId, (k) => ({ ...k, ...clean }));
}

// Considera também ids que só restam no histórico, para que uma tarefa nova
// nunca herde marcações de uma tarefa removida.
function nextTaskNumber(state) {
  const ids = [
    ...state.kids.flatMap((k) => k.tasks.map((t) => t.id)),
    ...Object.values(state.days).flatMap((d) => Object.values(d).flat()),
  ];
  return Math.max(0, ...ids.map((id) => Number(id.slice(1)) || 0)) + 1;
}

export function addTask(state, kidIds, name, points) {
  const clean = { name: cleanName(name, 40), points: cleanPoints(points) };
  let n = nextTaskNumber(state);
  let next = state;
  for (const kidId of kidIds) {
    const task = { id: `t${n++}`, ...clean };
    next = mapKid(next, kidId, (k) => ({ ...k, tasks: [...k.tasks, task] }));
  }
  return next;
}

export function updateTask(state, kidId, taskId, { name, points }) {
  const clean = { name: cleanName(name, 40), points: cleanPoints(points) };
  return mapKid(state, kidId, (k) => ({
    ...k,
    tasks: k.tasks.map((t) => (t.id === taskId ? { ...t, ...clean } : t)),
  }));
}

export function removeTask(state, kidId, taskId) {
  return mapKid(state, kidId, (k) => ({ ...k, tasks: k.tasks.filter((t) => t.id !== taskId) }));
}

// ---- Histórico ----

function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d + n, 12));
}

export function history(state, kidId, today, n = 14) {
  const goal = findKid(state, kidId)?.goal ?? 0;
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, -i);
    return { day, points: kidPoints(state, kidId, day), goal, unlocked: isUnlocked(state, kidId, day) };
  });
}

export function streak(state, kidId, today) {
  let day = isUnlocked(state, kidId, today) ? today : addDays(today, -1);
  let count = 0;
  while (isUnlocked(state, kidId, day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

export function pruneDays(state, today, keep = 90) {
  const oldest = addDays(today, -keep);
  const days = Object.fromEntries(Object.entries(state.days).filter(([d]) => d >= oldest));
  return { ...state, days };
}

// ---- Persistência e backup ----

export const STORAGE_KEY = 'pontos:v1';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const ID = /^[a-z]\d+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isValidTask = (t) => isObj(t) && ID.test(t.id) && typeof t.name === 'string' && isInt(t.points, 1, 999);

const isValidKid = (k) => isObj(k) && ID.test(k.id) && typeof k.name === 'string'
  && isInt(k.goal, 1, 9999) && Array.isArray(k.tasks) && k.tasks.every(isValidTask);

const isValidDay = ([day, entry]) => DAY.test(day) && isObj(entry)
  && Object.entries(entry).every(([kidId, ids]) => ID.test(kidId)
    && Array.isArray(ids) && ids.every((id) => typeof id === 'string' && ID.test(id)));

function isValidState(s) {
  return isObj(s) && s.version === 1
    && Array.isArray(s.kids) && s.kids.length === 2 && s.kids.every(isValidKid)
    && isObj(s.days) && Object.entries(s.days).every(isValidDay);
}

export function loadState(storage) {
  try {
    const s = JSON.parse(storage.getItem(STORAGE_KEY));
    if (isValidState(s)) return pruneDays(s, todayKey());
  } catch { /* storage indisponível ou JSON inválido */ }
  return defaultState();
}

export function saveState(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportBackup(state) {
  return JSON.stringify(state, null, 2);
}

export function parseBackup(text) {
  let s;
  try { s = JSON.parse(text); } catch { s = null; }
  if (!isValidState(s)) throw new Error('Backup inválido');
  return s;
}
