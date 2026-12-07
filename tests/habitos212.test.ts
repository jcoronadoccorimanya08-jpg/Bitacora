import { describe, expect, it } from 'vitest';
import { keepNewFields } from '../src/lib/compat';
import { MAX_HABITS, OLD_MAX_HABITS } from '../src/lib/config';
import { rangeDates } from '../src/lib/dates';
import { dayPct, habitActive, habitRuns, habitStats, habitsOn, isClean, sinceForNew, starDays, streakStats } from '../src/lib/engine';
import { buildReport } from '../src/lib/report';
import { sanitizeState } from '../src/lib/sanitize';
import { initialState } from '../src/lib/store';
import type { AppState, Habit } from '../src/lib/types';
import { buildWidgetPayload } from '../src/lib/widget';

const START = '2026-11-09'; // lunes
const habit = (id: string): Habit => ({ id, name: `Hábito ${id}`, q: '¿?', ok: 'Limpio', fail: 'Caí', phrase: '' });

/** Ciclo con dos hábitos y cinco días limpios (9 al 13); hoy es el 14 y no tiene nada marcado. */
function base(): AppState {
  const st = initialState({ startDate: START, habits: [habit('a'), habit('b')] });
  for (const d of rangeDates('2026-11-09', '2026-11-13')) st.days[d] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
  return st;
}

/** Agrega un hábito como lo hace la app (con su «desde» si corresponde). */
function add(st: AppState, id: string, today: string): AppState {
  const since = sinceForNew(st.settings, st.days, today);
  const h: Habit = { ...habit(id), ...(since ? { since } : {}) };
  return { ...st, settings: { ...st.settings, habits: [...st.settings.habits, h] } };
}

describe('Bitácora 2.12: hasta 10 hábitos', () => {
  it('el máximo sube de 6 a 10', () => {
    expect(OLD_MAX_HABITS).toBe(6);
    expect(MAX_HABITS).toBe(10);
  });
});

describe('Bitácora 2.12: un hábito nuevo cuenta desde el día que lo agregas', () => {
  it('a mitad del ciclo no te quita la racha ni cambia tus días pasados', () => {
    const before = base();
    const today = '2026-11-14';
    const after = add(before, 'c', today);
    expect(after.settings.habits[2]!.since).toBe(today);

    expect(streakStats(after.settings, after.days, today)).toEqual(streakStats(before.settings, before.days, today));
    expect(starDays(after.settings, after.days, today)).toEqual(starDays(before.settings, before.days, today));
    for (const d of rangeDates('2026-11-09', '2026-11-13')) {
      expect(isClean(after.days, d, after.settings.habits)).toBe(true);
      expect(dayPct(after.days, d, after.settings.habits)).toBe(100);
    }
  });

  it('desde ese día el hábito nuevo sí cuenta para el día limpio', () => {
    const st = add(base(), 'c', '2026-11-14');
    st.days['2026-11-14'] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    expect(isClean(st.days, '2026-11-14', st.settings.habits)).toBe(false);
    expect(dayPct(st.days, '2026-11-14', st.settings.habits)).toBeCloseTo((2 / 3) * 100);
    st.days['2026-11-14'] = { states: { a: 'ok', b: 'ok', c: 'ok' }, triggers: {} };
    expect(isClean(st.days, '2026-11-14', st.settings.habits)).toBe(true);
    expect(streakStats(st.settings, st.days, '2026-11-14').run).toBe(6);
  });

  it('si hoy ya era un día limpio, cuenta desde mañana (no te quita el día)', () => {
    const st = base();
    st.days['2026-11-14'] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    const after = add(st, 'c', '2026-11-14');
    expect(after.settings.habits[2]!.since).toBe('2026-11-15');
    expect(isClean(after.days, '2026-11-14', after.settings.habits)).toBe(true);
    expect(streakStats(after.settings, after.days, '2026-11-14').run).toBe(6);
    // Un comodín también cuenta como día limpio.
    const wild = base();
    wild.days['2026-11-14'] = { states: {}, triggers: {}, wildcard: true };
    expect(sinceForNew(wild.settings, wild.days, '2026-11-14')).toBe('2026-11-15');
  });

  it('antes del ciclo, o el día 1 sin marcar, cuenta desde el inicio', () => {
    const st = initialState({ startDate: START, habits: [habit('a')] });
    expect(sinceForNew(st.settings, st.days, '2026-11-01')).toBeUndefined();
    expect(sinceForNew(st.settings, st.days, START)).toBeUndefined();
  });

  it('con el ciclo terminado no toca sus días', () => {
    const st = base();
    const later = '2027-02-10'; // el ciclo de 90 días terminó el 6 de febrero
    expect(sinceForNew(st.settings, st.days, later)).toBe(later);
    const after = add(st, 'c', later);
    expect(streakStats(after.settings, after.days, later)).toEqual(streakStats(st.settings, st.days, later));
    expect(isClean(after.days, '2026-11-10', after.settings.habits)).toBe(true);
  });

  it('su racha y su % empiezan el día que lo agregaste', () => {
    const st = add(base(), 'c', '2026-11-14');
    st.days['2026-11-14'] = { states: { a: 'ok', b: 'ok', c: 'ok' }, triggers: {} };
    st.days['2026-11-15'] = { states: { a: 'ok', b: 'ok', c: 'ok' }, triggers: {} };
    const runs = habitRuns(st.settings, st.days, '2026-11-16');
    expect(runs.map((r) => [r.habit.id, r.run, r.counted, r.pct])).toEqual([
      ['a', 7, 7, 100],
      ['b', 7, 7, 100],
      ['c', 2, 2, 100],
    ]);
    const stats = habitStats(st.settings, st.days, rangeDates('2026-11-09', '2026-11-15'));
    expect(stats.map((h) => [h.habit.id, h.ok, h.counted])).toEqual([
      ['a', 7, 7],
      ['b', 7, 7],
      ['c', 2, 2],
    ]);
  });

  it('habitsOn y habitActive', () => {
    const habits = [habit('a'), { ...habit('b'), since: '2026-11-14' }];
    expect(habitActive(habits[1]!, '2026-11-13')).toBe(false);
    expect(habitActive(habits[1]!, '2026-11-14')).toBe(true);
    expect(habitsOn(habits, '2026-11-13').map((h) => h.id)).toEqual(['a']);
    expect(habitsOn(habits, '2026-11-20').map((h) => h.id)).toEqual(['a', 'b']);
  });

  it('el widget no espera al hábito que todavía no cuenta', () => {
    const st = base();
    st.days['2026-11-14'] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    const after = add(st, 'c', '2026-11-14');
    const p = buildWidgetPayload(after, '2026-11-14', { test: true });
    expect(p.todayDone).toBe(true);
    expect(p.todayWon).toBe(true);
    expect(p.streak).toBe(6);
    expect(p.habits).toHaveLength(3);
    expect(JSON.stringify(p)).not.toContain('Hábito');
  });

  it('el reporte cuenta cada hábito desde que lo tienes', () => {
    const st = add(base(), 'c', '2026-11-14');
    const text = buildReport(st, '2026-11-14');
    expect(text).toContain('- Hábito a: 5/6 ok · 0 caídas');
    expect(text).toContain('- Hábito c: 0/1 ok · 0 caídas');
    expect(text).toContain('13/11 ✓✓–');
    // Si cuenta desde mañana, lo dice.
    const clean = base();
    clean.days['2026-11-14'] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    expect(buildReport(add(clean, 'c', '2026-11-14'), '2026-11-14')).toContain('- Hábito c: cuenta desde 2026-11-15');
  });
});

describe('Bitácora 2.12: guardar y sincronizar', () => {
  it('sanitize guarda una fecha «desde» válida y descarta una inválida', () => {
    const st = base();
    st.settings.habits = [{ ...habit('a'), since: '2026-11-14' }, { ...habit('b'), since: 'mañana' as never }];
    const back = sanitizeState(JSON.parse(JSON.stringify(st)))!;
    expect(back.settings.habits[0]!.since).toBe('2026-11-14');
    expect(back.settings.habits[1]!.since).toBeUndefined();
  });

  it('una versión vieja (máximo 6) no te borra los hábitos 7 a 10 ni su «desde»', () => {
    const local = base();
    local.settings.habits = Array.from({ length: 8 }, (_, i) => (i < 6 ? habit(`h${i}`) : { ...habit(`h${i}`), since: '2026-11-14' }));
    // La tablet con la 2.11 recortó a 6 hábitos y no conoce «since».
    const remote = JSON.parse(JSON.stringify(local)) as AppState;
    remote.settings.habits = remote.settings.habits.slice(0, OLD_MAX_HABITS);
    const fixed = keepNewFields(remote, local);
    expect(fixed.settings.habits.map((h) => h.id)).toEqual(local.settings.habits.map((h) => h.id));
    expect(fixed.settings.habits[7]!.since).toBe('2026-11-14');

    // Si la otra versión perdió el «desde» de un hábito que sí conoce, se recupera.
    const lost = JSON.parse(JSON.stringify(local)) as AppState;
    delete lost.settings.habits[6]!.since;
    expect(keepNewFields(lost, local).settings.habits[6]!.since).toBe('2026-11-14');

    // Sin cambios, devuelve lo mismo.
    expect(keepNewFields(local, local)).toBe(local);
  });

  it('si la otra versión tiene menos de 6 hábitos (los cambiaste allá), se respeta', () => {
    const local = base();
    const remote = JSON.parse(JSON.stringify(local)) as AppState;
    remote.settings.habits = [habit('a')];
    expect(keepNewFields(remote, local).settings.habits.map((h) => h.id)).toEqual(['a']);
  });
});

describe('Bitácora 2.12: sin premios en el widget', () => {
  it('nextKind va siempre en null y no viaja ningún nombre de premio', () => {
    const st = initialState({ startDate: START, habits: [habit('a')], milestones: [{ day: 7, name: 'Premio secreto', price: 9 }], grand: { name: 'Viaje secreto', price: 1 } });
    for (const d of rangeDates('2026-11-09', '2026-11-11')) st.days[d] = { states: { a: 'ok' }, triggers: {} };
    const p = buildWidgetPayload(st, '2026-11-11');
    expect(p.nextKind).toBeNull();
    expect(p.nextStep).toBe(4);
    const text = JSON.stringify(p);
    expect(text).not.toContain('secreto');
  });
});

