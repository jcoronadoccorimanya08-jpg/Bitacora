import { describe, expect, it } from 'vitest';
import { badgeBlocks } from '../src/lib/badges';
import { keepNewFields } from '../src/lib/compat';
import { hourLaPaz, rangeDates } from '../src/lib/dates';
import { canSetFree, countedDays, dayState, habitRuns, isRiskHour, riskPending, starDays, streakStats, weekPct, type Days } from '../src/lib/engine';
import { sanitizeState } from '../src/lib/sanitize';
import { initialState } from '../src/lib/store';
import type { Habit, Settings } from '../src/lib/types';

// 2026-11-09 es lunes.
const START = '2026-11-09';
const H: Habit[] = ['a', 'b'].map((id) => ({ id, name: id, q: '¿?', ok: 'Limpio', fail: 'Caí', phrase: '' }));
const s = { startDate: START, cycleLength: 90, habits: H, triggers: [], milestones: [], partyBonus: 0, theme: 'system', autoLockMinutes: 1, createdAt: '' } as unknown as Settings;

function clean(days: Days, dates: string[]): Days {
  for (const d of dates) days[d] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
  return days;
}

describe('Bitácora 2.13: día libre 🌴', () => {
  it('uno por semana del ciclo; no corta la racha ni cuenta en los porcentajes', () => {
    const days = clean({}, ['2026-11-09', '2026-11-10', '2026-11-12']);
    expect(canSetFree(s, days, '2026-11-11')).toBe(true);
    days['2026-11-11'] = { states: {}, triggers: {}, free: true };
    expect(canSetFree(s, days, '2026-11-11')).toBe(true); // el mismo día se puede quitar
    expect(canSetFree(s, days, '2026-11-13')).toBe(false);
    expect(canSetFree(s, days, '2026-11-16')).toBe(true); // semana 2
    expect(dayState(s, days, H, '2026-11-11', '2026-11-12')).toBe('free');
    expect(streakStats(s, days, '2026-11-12')).toMatchObject({ run: 3, misses: 0, frozen: false });
    expect(countedDays(s, days, '2026-11-12')).not.toContain('2026-11-11');
    expect(weekPct(s, days, 1, '2026-11-12')).toBe(100);
    expect(habitRuns(s, days, '2026-11-12')[0]).toMatchObject({ run: 3, pct: 100 });
    expect(starDays(s, days, '2026-11-12')['2026-11-11']).toBeUndefined();
  });

  it('las insignias no lo cuentan en contra', () => {
    const days = clean({}, rangeDates(START, '2026-11-22').filter((d) => d !== '2026-11-11' && d !== '2026-11-18'));
    days['2026-11-11'] = { states: {}, triggers: {}, free: true };
    days['2026-11-18'] = { states: {}, triggers: {}, free: true };
    expect(badgeBlocks(s, days, '2026-11-23')[0]).toMatchObject({ status: 'earned', pct: 100 });
  });
});

describe('Bitácora 2.13: horas de riesgo 🌙', () => {
  it('de 22:00 a 01:00', () => {
    expect([21, 22, 23, 0, 1, 2].map(isRiskHour)).toEqual([false, true, true, true, false, false]);
    expect(hourLaPaz(new Date('2026-12-13T02:30:00Z'))).toBe(22);
  });

  it('pregunta una vez por noche, también pasada la medianoche', () => {
    const at = new Date('2026-12-13T02:10:00Z'); // 22:10 del 12 en La Paz
    const days: Days = {};
    expect(riskPending(days, '2026-12-12', at, 22)).toBe(true);
    days['2026-12-12'] = { states: {}, triggers: {}, risk: { at: at.toISOString(), ok: false, plan: 'Celular en la sala' } };
    expect(riskPending(days, '2026-12-12', new Date('2026-12-13T03:00:00Z'), 23)).toBe(false);
    // 00:30 del 13: misma noche, ya respondiste.
    expect(riskPending(days, '2026-12-13', new Date('2026-12-13T04:30:00Z'), 0)).toBe(false);
    // La noche siguiente vuelve a preguntar.
    expect(riskPending(days, '2026-12-13', new Date('2026-12-14T02:10:00Z'), 22)).toBe(true);
    expect(riskPending(days, '2026-12-13', new Date('2026-12-13T16:00:00Z'), 12)).toBe(false);
  });
});

describe('Bitácora 2.13: se guarda y se sincroniza', () => {
  it('el día libre, el «¿cómo vas?» y su plan pasan por el respaldo; una versión vieja no los borra', () => {
    const st = initialState({ startDate: START, habits: H });
    st.days['2026-11-11'] = { states: {}, triggers: {}, free: true, risk: { at: '2026-11-12T02:00:00.000Z', ok: false, plan: 'Leer 10 min' } };
    st.days['2026-11-12'] = { states: {}, triggers: {}, free: false };
    const back = sanitizeState(JSON.parse(JSON.stringify(st)))!;
    expect(back.days['2026-11-11']).toMatchObject({ free: true, risk: { ok: false, plan: 'Leer 10 min' } });
    expect(back.days['2026-11-12']!.free).toBe(false);
    const remote = structuredClone(back);
    delete remote.days['2026-11-11']!.free;
    delete remote.days['2026-11-11']!.risk;
    const fixed = keepNewFields(remote, back);
    expect(fixed.days['2026-11-11']).toMatchObject({ free: true, risk: { plan: 'Leer 10 min' } });
  });
});
