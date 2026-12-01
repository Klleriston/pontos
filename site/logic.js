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
