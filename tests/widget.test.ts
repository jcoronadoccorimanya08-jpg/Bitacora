import { describe, expect, it } from 'vitest';
import { rangeDates } from '../src/lib/dates';
import { initialState } from '../src/lib/store';
import type { Habit } from '../src/lib/types';
import { buildWidgetPayload } from '../src/lib/widget';

const START = '2026-11-09';
const H: Habit[] = [
  { id: 'a', name: 'Hábito privado', q: '', ok: '', fail: '', phrase: 'Frase privada' },
  { id: 'b', name: 'Otro', q: '', ok: '', fail: '', phrase: '' },
];

describe('resumen para el widget (discreto)', () => {
  it('antes del inicio no hay días', () => {
    const st = initialState({ startDate: START, habits: H, grand: { name: 'Premio privado', price: 100 } });
    expect(buildWidgetPayload(st, '2026-11-08')).toMatchObject({ v: 1, app: 'bitacora', dayNumber: 0, streak: 0, days: [] });
  });

  it('solo números: racha, % limpio por día y nada de nombres', () => {
    const st = initialState({ startDate: START, habits: H, grand: { name: 'Premio privado', price: 100 } });
    for (const d of rangeDates('2026-11-09', '2026-11-11')) st.days[d] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    st.days['2026-11-12'] = { states: { a: 'ok', b: 'fail' }, triggers: { b: ['Estrés'] } };
    const p = buildWidgetPayload(st, '2026-11-12');
    expect(p.streak).toBe(3);
    expect(p.days.map((x) => [x.p, x.w])).toEqual([
      [100, true],
      [100, true],
      [100, true],
      [50, false],
    ]);
    expect(p.todayPct).toBe(50);
    const text = JSON.stringify(p);
    for (const word of ['privado', 'privada', 'Otro', 'Estrés']) expect(text).not.toContain(word);
  });
});

describe('widget v2 (discreto)', () => {
  it('ahorro, próxima meta (sin premios desde la 2.12) y color', () => {
    const habits: Habit[] = [{ ...H[0]!, value: { kind: 'bs', amount: 10 } }, { ...H[1]!, value: { kind: 'horas', amount: 1 } }];
    const st = initialState({ startDate: START, habits, milestones: [{ day: 7, name: 'Premio privado', price: 50 }] });
    for (const d of rangeDates('2026-11-09', '2026-11-11')) st.days[d] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    const p = buildWidgetPayload(st, '2026-11-11');
    // Sin dinero: el widget ya no recibe Bs.
    // 2.10: tampoco se muestra lo «recuperado».
    expect(p).toMatchObject({ savedBs: 0, horas: 0, nextStep: 4, nextKind: null, accent: 'verde' });
    expect(JSON.stringify(p)).not.toContain('privado');
  });
});

describe('widget v3 (discreto): cambia de día solo', () => {
  it('manda mañana y pasado mañana, la semana, si ya marcaste y el escalón', () => {
    const st = initialState({ startDate: START, habits: H, grand: { name: 'Premio privado', price: 100 } });
    for (const d of rangeDates('2026-11-09', '2026-11-11')) st.days[d] = { states: { a: 'ok', b: 'ok' }, triggers: {} };
    const p = buildWidgetPayload(st, '2026-11-11');
    expect(p).toMatchObject({ start: START, streak: 3, todayWon: true, todayDone: true, step: 7, badges: 0 });
    expect(p.week).toEqual({ n: 1, start: START, len: 7, won: 3 });
    expect(p.ahead.map((f) => f.today)).toEqual(['2026-11-12', '2026-11-13']);
    // Mañana sin marcar todavía no cuenta; pasado mañana hay un día sin marcar, pero una caída suelta no rompe la racha.
    expect(p.ahead[0]).toMatchObject({ streak: 3, todayDone: false, todayPct: 0 });
    expect(p.ahead[1]).toMatchObject({ streak: 3, dayNumber: 5 });
    expect(p.ahead[1]!.days.at(-2)).toEqual({ d: '2026-11-12', p: 0, w: false });
    const text = JSON.stringify(p);
    for (const word of ['privado', 'Otro']) expect(text).not.toContain(word);
    st.days['2026-11-12'] = { states: { a: 'ok' }, triggers: {} };
    expect(buildWidgetPayload(st, '2026-11-12').todayDone).toBe(false);
  });

  it('modo prueba: marcado y sin días adelantados', () => {
    const st = initialState({ startDate: START, habits: H });
    const p = buildWidgetPayload(st, '2026-11-20', { test: true });
    expect(p.test).toBe(true);
    expect(p.ahead).toEqual([]);
  });

  it('solo acepta el canal de Chrome en nombre de la app Rachas', async () => {
    const { isRachasOrigin } = await import('../src/lib/widget');
    const self = 'https://jcoronadoccorimanya08-jpg.github.io';
    expect(isRachasOrigin('android-app://jcoronadoccorimanya08-jpg.github.io/io.github.jcoronadoccorimanya08.rachas', self)).toBe(true);
    expect(isRachasOrigin('android-app://io.github.jcoronadoccorimanya08.rachas', self)).toBe(true);
    // Chrome actual: el origen solo guarda el sitio.
    expect(isRachasOrigin('android-app://jcoronadoccorimanya08-jpg.github.io', self)).toBe(true);
    expect(isRachasOrigin('android-app://otro-sitio.example', self)).toBe(false);
    expect(isRachasOrigin('android-app://io.github.jcoronadoccorimanya08.rachas.otra', self)).toBe(false);
    expect(isRachasOrigin('https://otro-sitio.example', self)).toBe(false);
  });
});

describe('aviso de widget sin actualizar', () => {
  it('solo en Android como app, si pasado un rato no llegó el canal', async () => {
    const { widgetHint } = await import('../src/lib/widget');
    const base = { android: true, standalone: true, waited: true, status: 'off' as const, referrer: '' };
    expect(widgetHint(base)).toBe('outside');
    expect(widgetHint({ ...base, referrer: 'android-app://org.chromium.webapk.a1b2/' })).toBe('outside');
    expect(widgetHint({ ...base, referrer: 'android-app://io.github.jcoronadoccorimanya08.rachas/' })).toBe('failed');
    expect(widgetHint({ ...base, status: 'saved' })).toBeNull();
    expect(widgetHint({ ...base, status: 'connecting' })).toBeNull();
    expect(widgetHint({ ...base, waited: false })).toBeNull();
    expect(widgetHint({ ...base, standalone: false })).toBeNull();
    expect(widgetHint({ ...base, android: false })).toBeNull();
  });
});

describe('canal de Rachas', () => {
  it('solo el primer mensaje de Chrome: sin ventana de origen y con un puerto', async () => {
    const { isRachasChannel } = await import('../src/lib/widget');
    const self = 'https://jcoronadoccorimanya08-jpg.github.io';
    const port = {};
    const ok = { origin: 'android-app://jcoronadoccorimanya08-jpg.github.io', source: null, ports: [port] };
    expect(isRachasChannel(ok, self)).toBe(true);
    // Desde otra ventana (por ejemplo, una página que abrió esta), nunca.
    expect(isRachasChannel({ ...ok, source: {} }, self)).toBe(false);
    expect(isRachasChannel({ ...ok, ports: [] }, self)).toBe(false);
    expect(isRachasChannel({ ...ok, ports: [port, port] }, self)).toBe(false);
    expect(isRachasChannel({ ...ok, origin: 'android-app://otro-sitio.example' }, self)).toBe(false);
    expect(isRachasChannel({ ...ok, origin: 'null' }, self)).toBe(false);
  });
});

describe('widget: cada hábito sin nombre', () => {
  it('racha, % y cómo va hoy, en el orden de la app y solo números', () => {
    const st = initialState({ startDate: START, habits: H, grand: { name: 'Premio privado', price: 100 } });
    st.days['2026-11-09'] = { states: { a: 'ok', b: 'fail' }, triggers: { b: ['Estrés'] } };
    st.days['2026-11-10'] = { states: { a: 'ok' }, triggers: {} };
    const p = buildWidgetPayload(st, '2026-11-10');
    expect(p.habits).toEqual([
      { s: 2, p: 100, t: 1 },
      { s: 0, p: 0, t: 0 },
    ]);
    // Mañana, sin marcar: la racha de A sigue (cuenta hasta hoy).
    expect(p.ahead[0]!.habits).toEqual([
      { s: 2, p: 100, t: 0 },
      { s: 0, p: 0, t: 0 },
    ]);
    const text = JSON.stringify(p.habits);
    for (const word of ['privado', 'Hábito', 'Otro', 'Estrés']) expect(text).not.toContain(word);
  });
});
