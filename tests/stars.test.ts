import { describe, expect, it } from 'vitest';
import { rangeDates } from '../src/lib/dates';
import { starDays, type Days } from '../src/lib/engine';
import type { Habit, Settings } from '../src/lib/types';

const START = '2026-11-09';
const H: Habit[] = ['a', 'b'].map((id) => ({ id, name: id, q: '¿?', ok: 'Limpio', fail: 'Caí', phrase: '' }));
const s: Settings = { startDate: START, cycleLength: 90, habits: H, triggers: [], milestones: [], partyBonus: 0, theme: 'system', autoLockMinutes: 1, createdAt: '' } as unknown as Settings;

function clean(days: Days, dates: string[]): Days {
  for (const d of dates) days[d] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
  return days;
}

describe('⭐ para Val Q (solo números)', () => {
  it('1 por día limpio y +3 el día que llegas a una meta (2.13: cada 3 días)', () => {
    const days = clean({}, rangeDates('2026-11-09', '2026-11-15'));
    expect(starDays(s, days, '2026-11-15')).toEqual({
      '2026-11-09': 1,
      '2026-11-10': 1,
      '2026-11-11': 4,
      '2026-11-12': 1,
      '2026-11-13': 1,
      '2026-11-14': 4,
      '2026-11-15': 1,
    });
  });

  it('con comodín no hay ⭐, pero la racha sigue; un escalón cuenta una sola vez', () => {
    const days = clean({}, ['2026-11-09', '2026-11-10']);
    days['2026-11-11'] = { states: {}, triggers: {}, wildcard: true };
    // Se cae tres días seguidos (2.13): la racha vuelve a 0 y llegar otra vez a 3 no da otro escalón.
    days['2026-11-12'] = { states: { a: 'fail', b: 'ok' }, triggers: {} };
    days['2026-11-13'] = { states: { a: 'fail', b: 'ok' }, triggers: {} };
    days['2026-11-14'] = { states: { a: 'fail', b: 'ok' }, triggers: {} };
    clean(days, ['2026-11-15', '2026-11-16', '2026-11-17']);
    expect(starDays(s, days, '2026-11-17')).toEqual({
      '2026-11-09': 1,
      '2026-11-10': 1,
      '2026-11-11': 3,
      '2026-11-15': 1,
      '2026-11-16': 1,
      '2026-11-17': 1,
    });
  });

  it('hoy sin terminar todavía no suma', () => {
    const days = clean({}, ['2026-11-09']);
    days['2026-11-10'] = { states: { a: 'ok' }, triggers: {} };
    expect(starDays(s, days, '2026-11-10')).toEqual({ '2026-11-09': 1 });
  });
});
