import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  todayKey, defaultState, isDone, toggleTask, kidPoints, isUnlocked,
} from '../site/logic.js';

const DAY = '2026-01-05';
const taskOf = (s, kidId, i) => s.kids.find((k) => k.id === kidId).tasks[i];

test('todayKey usa data local', () => {
  assert.equal(todayKey(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
  assert.equal(todayKey(new Date(2026, 11, 31, 0, 5)), '2026-12-31');
});

test('defaultState tem 2 irmãos com listas próprias', () => {
  const s = defaultState();
  assert.equal(s.version, 1);
  assert.equal(s.kids.length, 2);
  assert.notEqual(s.kids[0].tasks.length, s.kids[1].tasks.length);
  assert.deepEqual(s.days, {});
  const ids = s.kids.flatMap((k) => k.tasks.map((t) => t.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('toggleTask marca e desmarca', () => {
  const s0 = defaultState();
  const t = taskOf(s0, 'k1', 0);
  const s1 = toggleTask(s0, 'k1', t.id, DAY);
  assert.equal(isDone(s1, 'k1', t.id, DAY), true);
  assert.equal(kidPoints(s1, 'k1', DAY), t.points);
  const s2 = toggleTask(s1, 'k1', t.id, DAY);
  assert.equal(isDone(s2, 'k1', t.id, DAY), false);
  assert.equal(kidPoints(s2, 'k1', DAY), 0);
});

test('toggleTask não muta o estado original', () => {
  const s0 = defaultState();
  toggleTask(s0, 'k1', taskOf(s0, 'k1', 0).id, DAY);
  assert.deepEqual(s0.days, {});
});

test('pontos por dia são independentes', () => {
  const s0 = defaultState();
  const s1 = toggleTask(s0, 'k1', taskOf(s0, 'k1', 0).id, DAY);
  assert.equal(kidPoints(s1, 'k1', '2026-01-06'), 0);
});

test('pontos por irmão são independentes', () => {
  const s0 = defaultState();
  const s1 = toggleTask(s0, 'k1', taskOf(s0, 'k1', 0).id, DAY);
  assert.equal(kidPoints(s1, 'k2', DAY), 0);
});

test('isUnlocked compara com a meta', () => {
  let s = defaultState();
  const k2 = s.kids.find((k) => k.id === 'k2');
  assert.equal(k2.goal, 60);
  // k2: cama 10, dentes 10, brinquedos 20, ler 20 → 3 primeiras = 40, todas = 60
  for (const t of k2.tasks.slice(0, 3)) s = toggleTask(s, 'k2', t.id, DAY);
  assert.equal(kidPoints(s, 'k2', DAY), 40);
  assert.equal(isUnlocked(s, 'k2', DAY), false);
  s = toggleTask(s, 'k2', k2.tasks[3].id, DAY);
  assert.equal(kidPoints(s, 'k2', DAY), 60);
  assert.equal(isUnlocked(s, 'k2', DAY), true);
});

// ---- Task 2 ----
import {
  setKid, addTask, updateTask, removeTask, history, streak, pruneDays,
  STORAGE_KEY, loadState, saveState, exportBackup, parseBackup,
} from '../site/logic.js';

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
};

const unlockDay = (s, kidId, day) => {
  for (const t of s.kids.find((k) => k.id === kidId).tasks) s = toggleTask(s, kidId, t.id, day);
  return s;
};

test('setKid valida meta e nome', () => {
  const s = defaultState();
  for (const goal of [0, -5, 'abc', 2.5, 10000]) {
    assert.throws(() => setKid(s, 'k1', { name: 'Ana', goal }), /Meta deve ser um número inteiro entre 1 e 9999/);
  }
  assert.throws(() => setKid(s, 'k1', { name: '   ', goal: 50 }), /Nome não pode ficar vazio/);
  const s2 = setKid(s, 'k1', { name: '  Ana ', goal: '80' });
  assert.equal(s2.kids[0].name, 'Ana');
  assert.equal(s2.kids[0].goal, 80);
  assert.deepEqual(s2.kids[1], s.kids[1]);
  assert.equal(s.kids[0].name, 'Irmão 1');
});

test('addTask para os dois irmãos gera ids únicos', () => {
  const s = defaultState();
  const s2 = addTask(s, ['k1', 'k2'], 'Banho', 15);
  const n1 = s2.kids[0].tasks.at(-1);
  const n2 = s2.kids[1].tasks.at(-1);
  assert.equal(n1.name, 'Banho');
  assert.equal(n2.points, 15);
  const ids = s2.kids.flatMap((k) => k.tasks.map((t) => t.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(s.kids[0].tasks.length, 5);
});

test('addTask valida pontos e nome', () => {
  const s = defaultState();
  for (const p of [0, -1, 1000, 'x', 1.5]) {
    assert.throws(() => addTask(s, ['k1'], 'Banho', p), /Pontos devem ser um número inteiro entre 1 e 999/);
  }
  assert.throws(() => addTask(s, ['k1'], '', 10), /Nome não pode ficar vazio/);
  assert.equal(s.kids[0].tasks.length, 5);
});

test('updateTask altera nome e pontos com validação', () => {
  const s = defaultState();
  const s2 = updateTask(s, 'k1', 't1', { name: 'Cama', points: 12 });
  assert.deepEqual(s2.kids[0].tasks[0], { id: 't1', name: 'Cama', points: 12 });
  assert.throws(() => updateTask(s, 'k1', 't1', { name: 'Cama', points: 0 }), /Pontos/);
});

test('removeTask de tarefa marcada hoje zera seus pontos sem erro', () => {
  let s = toggleTask(defaultState(), 'k1', 't1', DAY);
  s = removeTask(s, 'k1', 't1');
  assert.equal(kidPoints(s, 'k1', DAY), 0);
  assert.equal(s.kids[0].tasks.some((t) => t.id === 't1'), false);
  assert.doesNotThrow(() => history(s, 'k1', DAY));
});

test('history retorna 14 dias do mais recente para trás', () => {
  const s = toggleTask(defaultState(), 'k1', 't1', '2026-02-28');
  const h = history(s, 'k1', '2026-03-01');
  assert.equal(h.length, 14);
  assert.deepEqual(h[0], { day: '2026-03-01', points: 0, goal: 100, unlocked: false });
  assert.equal(h[1].day, '2026-02-28');
  assert.equal(h[1].points, 10);
  assert.equal(h[13].day, '2026-02-16');
});

test('streak conta dias liberados consecutivos', () => {
  let s = defaultState();
  for (const d of ['2026-03-01', '2026-03-02', '2026-03-03']) s = unlockDay(s, 'k2', d);
  assert.equal(streak(s, 'k2', '2026-03-04'), 3);
  s = unlockDay(s, 'k2', '2026-03-04');
  assert.equal(streak(s, 'k2', '2026-03-04'), 4);
  let gap = defaultState();
  for (const d of ['2026-03-01', '2026-03-03']) gap = unlockDay(gap, 'k2', d);
  assert.equal(streak(gap, 'k2', '2026-03-04'), 1);
});

test('pruneDays mantém no máximo 90 dias', () => {
  let s = toggleTask(defaultState(), 'k1', 't1', '2025-12-01'); // 90 dias antes de 2026-03-01
  s = toggleTask(s, 'k1', 't1', '2025-11-30'); // 91 dias antes
  const p = pruneDays(s, '2026-03-01');
  assert.ok('2025-12-01' in p.days);
  assert.ok(!('2025-11-30' in p.days));
});

test('loadState cai no padrão com storage vazio, corrompido ou com erro', () => {
  assert.deepEqual(loadState(fakeStorage()), defaultState());
  assert.deepEqual(loadState(fakeStorage({ [STORAGE_KEY]: '{lixo' })), defaultState());
  assert.deepEqual(loadState(fakeStorage({ [STORAGE_KEY]: '{"version":1}' })), defaultState());
  const broken = { getItem: () => { throw new Error('SecurityError'); } };
  assert.deepEqual(loadState(broken), defaultState());
});

test('saveState + loadState fazem ida e volta', () => {
  const st = fakeStorage();
  const s = toggleTask(defaultState(), 'k1', 't1', todayKey());
  assert.equal(saveState(st, s), true);
  assert.deepEqual(loadState(st), s);
});

test('saveState não lança quando o storage falha', () => {
  const broken = { setItem: () => { throw new Error('QuotaExceeded'); } };
  assert.equal(saveState(broken, defaultState()), false);
});

test('backup exporta e importa; rejeita conteúdo inválido', () => {
  const s = toggleTask(defaultState(), 'k1', 't1', DAY);
  assert.deepEqual(parseBackup(exportBackup(s)), s);
  assert.throws(() => parseBackup('{}'), /Backup inválido/);
  assert.throws(() => parseBackup('x'), /Backup inválido/);
  const bad = JSON.parse(exportBackup(s));
  bad.kids[0].tasks[0].points = 'dez';
  assert.throws(() => parseBackup(JSON.stringify(bad)), /Backup inválido/);
});

// ---- Correções da revisão final ----

test('tarefa nova não reutiliza id de tarefa removida que estava marcada', () => {
  let s = toggleTask(defaultState(), 'k2', 't9', DAY);
  s = removeTask(s, 'k2', 't9');
  s = addTask(s, ['k2'], 'Nova', 50);
  const nova = s.kids[1].tasks.at(-1);
  assert.notEqual(nova.id, 't9');
  assert.equal(isDone(s, 'k2', nova.id, DAY), false);
  assert.equal(kidPoints(s, 'k2', DAY), 0);
});

test('backup com dias malformados é rejeitado', () => {
  const base = JSON.parse(exportBackup(defaultState()));
  const variants = [
    { ...base, days: { '2026-12-01': { k1: 5 } } },
    { ...base, days: { '2026-12-01': { k1: 't1' } } },
    { ...base, days: { '2026-12-01': { k1: [1] } } },
    { ...base, days: { '2026-12-01': 'x' } },
    { ...base, days: { 'ontem': { k1: ['t1'] } } },
  ];
  for (const v of variants) assert.throws(() => parseBackup(JSON.stringify(v)), /Backup inválido/);
});

test('backup com meta ou pontos fora do intervalo é rejeitado', () => {
  const zeroGoal = JSON.parse(exportBackup(defaultState()));
  zeroGoal.kids[0].goal = 0;
  assert.throws(() => parseBackup(JSON.stringify(zeroGoal)), /Backup inválido/);
  const negPoints = JSON.parse(exportBackup(defaultState()));
  negPoints.kids[0].tasks[0].points = -5;
  assert.throws(() => parseBackup(JSON.stringify(negPoints)), /Backup inválido/);
});

test('backup com ids fora do formato é rejeitado', () => {
  const badKid = JSON.parse(exportBackup(defaultState()));
  badKid.kids[0].id = 'k1" onfocus="alert(1)" autofocus x="';
  assert.throws(() => parseBackup(JSON.stringify(badKid)), /Backup inválido/);
  const badTask = JSON.parse(exportBackup(defaultState()));
  badTask.kids[0].tasks[0].id = '<img>';
  assert.throws(() => parseBackup(JSON.stringify(badTask)), /Backup inválido/);
});

test('loadState com dias malformados cai no padrão', () => {
  const bad = { ...defaultState(), days: { '2026-12-01': { k1: 5 } } };
  const st = { getItem: () => JSON.stringify(bad) };
  assert.deepEqual(loadState(st), defaultState());
});
