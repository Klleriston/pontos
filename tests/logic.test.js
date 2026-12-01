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
