import { describe, expect, it } from 'vitest';
import { keepNewFields } from '../src/lib/compat';
import { urgeByTrigger } from '../src/lib/engine';
import { sanitizeState } from '../src/lib/sanitize';
import type { AppState } from '../src/lib/types';

function st(): AppState {
  return {
    schema: 2,
    settings: {
      startDate: '2026-11-08',
      cycleLength: 90,
      habits: [{ id: 'a', name: 'Hábito A', q: '¿?', ok: 'Limpio', fail: 'Caí', phrase: '' }],
      triggers: ['Fiesta', 'Estrés'],
      milestones: [],
      grand: null,
      partyBonus: 0,
      theme: 'system',
      autoLockMinutes: 1,
      createdAt: '2026-11-08T00:00:00Z',
      plans: { Fiesta: 'digo que estoy entrenando y me voy a las 23:00' },
    },
    days: { '2026-11-27': { states: { a: 'fail' }, triggers: { a: ['Fiesta'] }, notes: { a: 'me quedé hasta tarde' } } },
    claims: {},
    chests: {},
    urges: 2,
    urgeLog: [
      { at: '2026-11-27T22:10:00.000Z', trigger: 'Fiesta', ok: true },
      { at: '2026-11-28T23:10:00.000Z', trigger: 'Fiesta', ok: false },
      { at: '2026-11-29T01:00:00.000Z', ok: true },
    ],
  } as AppState;
}

describe('SOS, planes y «¿Qué pasó?» (2.10)', () => {
  it('cuenta el SOS por disparador', () => {
    expect(urgeByTrigger(st().urgeLog)).toEqual({ Fiesta: { ok: 1, fell: 1 }, '': { ok: 1, fell: 0 } });
    expect(urgeByTrigger(undefined)).toEqual({});
  });

  it('se guardan los planes, lo que pasó y el registro del SOS', () => {
    const back = sanitizeState(JSON.parse(JSON.stringify(st())))!;
    expect(back.settings.plans).toEqual(st().settings.plans);
    expect(back.days['2026-11-27']!.notes).toEqual({ a: 'me quedé hasta tarde' });
    expect(back.urgeLog).toEqual(st().urgeLog);
  });

  it('si llega desde la 2.9 (que no los conoce), se recuperan de lo que había aquí', () => {
    const local = st();
    const old = JSON.parse(JSON.stringify(local)) as AppState;
    delete old.settings.plans;
    delete old.days['2026-11-27']!.notes;
    delete old.urgeLog;
    const fixed = keepNewFields(old, local);
    expect(fixed.settings.plans).toEqual(local.settings.plans);
    expect(fixed.days['2026-11-27']!.notes).toEqual(local.days['2026-11-27']!.notes);
    expect(fixed.urgeLog).toEqual(local.urgeLog);
    expect(keepNewFields(local, local)).toBe(local);
  });
});
