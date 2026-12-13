/**
 * Reglas de la racha. Solo funciones puras; las pruebas están en tests/engine.test.ts.
 *
 * - Un día es LIMPIO cuando todos los hábitos están en "ok".
 * - Una caída suelta (un día no limpio) NO rompe la racha: solo no suma. 2.13, racha congelada: la racha se congela
 *   y recién con 3 días seguidos sin día limpio (`FREEZE_DAYS`) se reinicia a 0. Un día limpio la descongela.
 * - 2.13: un día libre por semana del ciclo (`DayRecord.free`): no cuenta para nada y la racha se lo salta.
 * - 2.13: metas de racha cada 3 días (`META_STEP`: 3, 6, 9…).
 * - Hoy, mientras no esté completo y no tenga caídas, todavía no cuenta.
 * - Un día pasado sin marcar cuenta como no limpio.
 * - 2.12: un hábito agregado con el ciclo en marcha cuenta desde su `since`: los días de antes no cambian.
 * - Escalones de la racha (3, 7, 14… días): desde la 2.12 ya no hay premios (viven en Val Q), pero cada escalón que
 *   alcanza tu mejor racha sigue dando +3 ⭐ para Val Q.
 */
import { FIRST_STEP, FREEZE_DAYS, META_STEP, RISK_FROM, RISK_TO, STEP } from './config';
import { addDays, diffDays, maxDate, minDate, rangeDates, weekday, type ISODate } from './dates';
import type { DayRecord, Habit, Mark, Settings } from './types';

export type Days = Record<ISODate, DayRecord>;
type Cycle = Pick<Settings, 'startDate' | 'cycleLength'>;

export type CyclePhase = 'before' | 'active' | 'finished';
export type DayState = 'clean' | 'fail' | 'partial' | 'empty' | 'future' | 'outside' | 'free';

export function cycleEnd(s: Cycle): ISODate {
  return addDays(s.startDate, s.cycleLength - 1);
}

export function dayNumber(start: ISODate, date: ISODate): number {
  return diffDays(start, date) + 1;
}

export function cyclePhase(s: Cycle, today: ISODate): CyclePhase {
  if (today < s.startDate) return 'before';
  if (today > cycleEnd(s)) return 'finished';
  return 'active';
}

export function lastPlayableDay(s: Cycle, today: ISODate): ISODate {
  return minDate(today, cycleEnd(s));
}

export function isEditable(s: Cycle, date: ISODate, today: ISODate): boolean {
  return date >= s.startDate && date <= lastPlayableDay(s, today);
}

/** ¿Es tu día libre? (2.13) */
export function isFreeDay(days: Days, date: ISODate): boolean {
  return days[date]?.free === true;
}

/** ¿Puedes tomar ese día libre? Uno por semana del ciclo (bloques de 7 desde el inicio). */
export function canSetFree(s: Cycle, days: Days, date: ISODate): boolean {
  if (date < s.startDate || date > cycleEnd(s)) return false;
  const start = addDays(s.startDate, Math.floor(diffDays(s.startDate, date) / 7) * 7);
  return !rangeDates(start, addDays(start, 6)).some((d) => d !== date && isFreeDay(days, d));
}

/** ¿Estás en las horas de riesgo (22:00 a 01:00)? */
export function isRiskHour(hour: number): boolean {
  return RISK_FROM > RISK_TO ? hour >= RISK_FROM || hour < RISK_TO : hour >= RISK_FROM && hour < RISK_TO;
}

/**
 * ¿Toca preguntar «¿cómo vas?»? En las horas de riesgo, si esta noche todavía no respondiste (una respuesta de las
 * últimas 4 horas, guardada hoy o ayer, ya vale: pasada la medianoche sigue siendo la misma noche).
 */
export function riskPending(days: Days, today: ISODate, now: Date, hour: number): boolean {
  if (!isRiskHour(hour)) return false;
  const since = now.getTime() - 4 * 3_600_000;
  return ![today, addDays(today, -1)].some((d) => {
    const at = days[d]?.risk?.at;
    return at ? new Date(at).getTime() >= since : false;
  });
}

export function markOf(days: Days, date: ISODate, habitId: string): Mark | undefined {
  return days[date]?.states?.[habitId];
}

/** ¿Ese día ya cuenta el hábito? (2.12: uno agregado con el ciclo en marcha, desde su `since`). */
export function habitActive(h: Habit, date: ISODate): boolean {
  return !h.since || date >= h.since;
}

/** Los hábitos que cuentan ese día. */
export function habitsOn(habits: Habit[], date: ISODate): Habit[] {
  return habits.some((h) => h.since) ? habits.filter((h) => habitActive(h, date)) : habits;
}

export function okCount(days: Days, date: ISODate, habits: Habit[]): number {
  return habitsOn(habits, date).filter((h) => markOf(days, date, h.id) === 'ok').length;
}

export function hasFail(days: Days, date: ISODate, habits: Habit[]): boolean {
  return habitsOn(habits, date).some((h) => markOf(days, date, h.id) === 'fail');
}

export function isClean(days: Days, date: ISODate, habits: Habit[]): boolean {
  const on = habitsOn(habits, date);
  return Boolean(days[date]?.wildcard) || (on.length > 0 && okCount(days, date, on) === on.length);
}

/** Porcentaje de hábitos limpios de un día (un día salvado con comodín vale 100). */
export function dayPct(days: Days, date: ISODate, habits: Habit[]): number {
  if (days[date]?.wildcard) return 100;
  const on = habitsOn(habits, date);
  return on.length ? (okCount(days, date, on) / on.length) * 100 : 0;
}

/**
 * Desde cuándo cuenta un hábito que agregas hoy (2.12): hoy, o mañana si hoy ya está limpio (para no quitártelo).
 * Antes del ciclo (o el día 1 sin marcar) cuenta desde el inicio. Con el ciclo terminado no toca sus días:
 * cuenta desde hoy, y al empezar un ciclo nuevo cuenta desde el primer día.
 */
export function sinceForNew(s: Settings, days: Days, today: ISODate): ISODate | undefined {
  const phase = cyclePhase(s, today);
  if (phase === 'before') return undefined;
  if (phase === 'finished') return today;
  const clean = isClean(days, today, s.habits);
  if (today <= s.startDate && !clean) return undefined;
  return clean ? addDays(today, 1) : today;
}

export function dayState(s: Cycle, days: Days, habits: Habit[], date: ISODate, today: ISODate): DayState {
  if (date < s.startDate || date > cycleEnd(s)) return 'outside';
  if (date > today) return 'future';
  if (isFreeDay(days, date)) return 'free';
  if (isClean(days, date, habits)) return 'clean';
  if (hasFail(days, date, habits)) return 'fail';
  return okCount(days, date, habits) > 0 ? 'partial' : 'empty';
}

export interface StreakStats {
  /** Racha actual (días limpios que cuentan). */
  run: number;
  best: number;
  /** Días seguidos sin día limpio al final (0, 1 o 2; con 3 la racha se reinicia). */
  misses: number;
  /** ❄️ Racha congelada (2.13): tienes racha, pero los últimos días no fueron limpios. Un día limpio la descongela. */
  frozen: boolean;
}

export function streakStats(s: Settings, days: Days, today: ISODate): StreakStats {
  const ref = lastPlayableDay(s, today);
  let run = 0;
  let best = 0;
  let misses = 0;
  if (ref < s.startDate) return { run, best, misses, frozen: false };
  for (const d of rangeDates(s.startDate, ref)) {
    if (isFreeDay(days, d)) continue; // 2.13: el día libre no cuenta
    const H = habitsOn(s.habits, d).length;
    const n = okCount(days, d, s.habits);
    const saved = Boolean(days[d]?.wildcard);
    if (d === today && !saved && n < H && !hasFail(days, d, s.habits)) continue; // hoy todavía se puede completar
    if (saved || (H > 0 && n === H)) {
      run++;
      misses = 0;
    } else {
      misses++;
      if (misses >= FREEZE_DAYS) run = 0;
    }
    if (run > best) best = run;
  }
  return { run, best, misses, frozen: run > 0 && misses > 0 };
}

/**
 * Para Val Q 3.13 (solo números en este teléfono): las ⭐ de cada día. 1 por día limpio (con comodín no) y +3 el día
 * en que tu mejor racha llega a un escalón. Sigue las mismas reglas que `streakStats`.
 */
export function starDays(s: Settings, days: Days, today: ISODate): Record<ISODate, number> {
  const out: Record<ISODate, number> = {};
  const ref = lastPlayableDay(s, today);
  if (ref < s.startDate) return out;
  const steps = milestones(s.cycleLength);
  let run = 0;
  let best = 0;
  let misses = 0;
  for (const d of rangeDates(s.startDate, ref)) {
    if (isFreeDay(days, d)) continue;
    const H = habitsOn(s.habits, d).length;
    const n = okCount(days, d, s.habits);
    const saved = Boolean(days[d]?.wildcard);
    if (d === today && !saved && n < H && !hasFail(days, d, s.habits)) continue; // hoy todavía se puede completar
    let stars = 0;
    if (saved || (H > 0 && n === H)) {
      run++;
      misses = 0;
      if (!saved) stars += 1;
    } else {
      misses++;
      if (misses >= FREEZE_DAYS) run = 0;
    }
    if (run > best) {
      for (const m of steps) if (best < m && run >= m) stars += 3;
      best = run;
    }
    if (stars) out[d] = stars;
  }
  return out;
}

/** Metas de racha del ciclo (2.13): cada 3 días (3, 6, 9, …) hasta cycleLength. */
export function milestones(cycleLength: number): number[] {
  const out: number[] = [];
  for (let m = META_STEP; m <= cycleLength; m += META_STEP) out.push(m);
  return out;
}

/** Los escalones de antes de la 2.13 (3, 7, 14, …): solo para los premios y cofres viejos, guardados y ocultos. */
export function legacyMilestones(cycleLength: number): number[] {
  const out: number[] = FIRST_STEP < STEP && FIRST_STEP <= cycleLength ? [FIRST_STEP] : [];
  for (let m = STEP; m <= cycleLength; m += STEP) out.push(m);
  return out;
}

export function nextMilestone(run: number, cycleLength: number): number | null {
  return milestones(cycleLength).find((m) => m > run) ?? null;
}

/** Un premio k (día 7·k) se gana cuando la mejor racha llega a 7·k. */
export function isEarned(k: number, best: number): boolean {
  return best >= STEP * k;
}

/** Filas de premios visibles: al menos 4, y siempre dos más que lo alcanzado. */
export function rewardRows(best: number, cycleLength: number): number {
  return Math.min(legacyMilestones(cycleLength).length, Math.max(4, Math.floor(best / STEP) + 2));
}

/** Días que cuentan para porcentajes: los pasados, y hoy solo si ya tiene algo marcado. */
export function countedDays(s: Settings, days: Days, today: ISODate): ISODate[] {
  const ref = lastPlayableDay(s, today);
  if (ref < s.startDate) return [];
  const list = rangeDates(s.startDate, ref);
  if (ref === today && !s.habits.some((h) => markOf(days, today, h.id))) list.pop();
  return list.filter((d) => !isFreeDay(days, d));
}

export interface HabitStat {
  habit: Habit;
  ok: number;
  fail: number;
  counted: number;
  pct: number;
}

export function habitStats(s: Settings, days: Days, dates: ISODate[]): HabitStat[] {
  return s.habits.map((habit) => {
    const mine = dates.filter((d) => habitActive(habit, d));
    const ok = mine.filter((d) => markOf(days, d, habit.id) === 'ok').length;
    const fail = mine.filter((d) => markOf(days, d, habit.id) === 'fail').length;
    return { habit, ok, fail, counted: mine.length, pct: mine.length ? Math.round((ok / mine.length) * 100) : 0 };
  });
}

/** ¿El hábito estuvo bien ese día? Un comodín salva el día entero. */
export function habitOk(days: Days, date: ISODate, habitId: string): boolean {
  return Boolean(days[date]?.wildcard) || markOf(days, date, habitId) === 'ok';
}

export interface HabitRun {
  habit: Habit;
  /** Días seguidos en «ok» hasta hoy (hoy sin marcar todavía no corta: cuenta desde ayer). */
  run: number;
  /** La racha más larga de este hábito en el ciclo. */
  best: number;
  /** % de días en «ok» de los que ya cuentan para este hábito (los pasados y hoy si ya lo marcaste). */
  pct: number;
  /** Días que cuentan para el %. */
  counted: number;
  /** Cómo va hoy: «ok», «fail» o sin marcar. */
  today: Mark | undefined;
}

/**
 * Racha y % de cada hábito. A diferencia de la racha del día limpio, aquí una caída reinicia la racha de ese
 * hábito (son tus días seguidos sin caer en él); los demás hábitos siguen sumando. Un día pasado sin marcar no cuenta como «ok».
 */
export function habitRuns(s: Settings, days: Days, today: ISODate): HabitRun[] {
  const ref = lastPlayableDay(s, today);
  const played = ref >= s.startDate ? rangeDates(s.startDate, ref) : [];
  return s.habits.map((habit) => {
    let cur = 0;
    let best = 0;
    let ok = 0;
    let counted = 0;
    for (const d of played) {
      if (!habitActive(habit, d)) continue; // 2.12: todavía no lo tenías
      if (isFreeDay(days, d)) continue; // 2.13: el día libre no corta ni suma
      const pending = d === today && markOf(days, d, habit.id) === undefined && !days[d]?.wildcard;
      if (pending) continue; // hoy todavía se puede marcar
      counted++;
      if (habitOk(days, d, habit.id)) {
        ok++;
        cur++;
        if (cur > best) best = cur;
      } else {
        cur = 0;
      }
    }
    return {
      habit,
      run: cur,
      best,
      pct: counted ? Math.round((ok / counted) * 100) : 0,
      counted,
      today: ref === today ? markOf(days, today, habit.id) : undefined,
    };
  });
}

/** Disparadores ordenados por frecuencia en un rango de fechas. */
export function triggerCounts(days: Days, dates: ISODate[]): [string, number][] {
  const count: Record<string, number> = {};
  for (const d of dates) {
    const t = days[d]?.triggers ?? {};
    for (const list of Object.values(t)) for (const x of list) count[x] = (count[x] ?? 0) + 1;
  }
  return Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** El SOS por disparador: cuántas veces lo pasaste y cuántas caíste (2.10). */
export function urgeByTrigger(log: readonly { trigger?: string; ok: boolean }[] | undefined): Record<string, { ok: number; fell: number }> {
  const out: Record<string, { ok: number; fell: number }> = {};
  for (const e of log ?? []) {
    const k = e.trigger ?? '';
    const x = (out[k] ??= { ok: 0, fell: 0 });
    if (e.ok) x.ok++;
    else x.fell++;
  }
  return out;
}

/** Caídas por día de la semana, de lunes a domingo. */
export function fallsByWeekday(s: Settings, days: Days, dates: ISODate[]): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dates) {
    const n = s.habits.filter((h) => markOf(days, d, h.id) === 'fail').length;
    const idx = (weekday(d) + 6) % 7; // lunes = 0
    out[idx] = (out[idx] ?? 0) + n;
  }
  return out;
}

export function lastDays(s: Cycle, today: ISODate, n: number): ISODate[] {
  const ref = lastPlayableDay(s, today);
  if (ref < s.startDate) return [];
  return rangeDates(maxDate(s.startDate, addDays(ref, -(n - 1))), ref);
}

export function cleanDaysIn(days: Days, dates: ISODate[], habits: Habit[]): number {
  return dates.filter((d) => isClean(days, d, habits)).length;
}

export interface Savings {
  /** Bs que dejaste de gastar (por hábito con valor en Bs) más los «Dije no a una fiesta». */
  bs: number;
  horas: number;
  /** Días limpios de los hábitos que se cuentan en días (por ejemplo, «Mente clara»). */
  dias: { habit: Habit; days: number; label: string }[];
  parties: number;
  byHabit: { habit: Habit; kind: 'bs' | 'horas' | 'dias'; total: number }[];
}

/** Ahorro y contadores: cada día limpio suma el valor de cada hábito. Una caída no suma, pero no resta. */
export function savings(s: Settings, days: Days, today: ISODate): Savings {
  const ref = lastPlayableDay(s, today);
  const dates = ref < s.startDate ? [] : rangeDates(s.startDate, ref);
  const byHabit = s.habits
    .filter((h) => h.value)
    .map((h) => {
      const okDays = dates.filter((d) => markOf(days, d, h.id) === 'ok').length;
      return { habit: h, kind: h.value!.kind, total: Math.round(okDays * h.value!.amount * 100) / 100 };
    });
  const parties = dates.filter((d) => days[d]?.party).length;
  return {
    bs: Math.round(byHabit.filter((x) => x.kind === 'bs').reduce((a, b) => a + b.total, 0) + parties * s.partyBonus),
    horas: Math.round(byHabit.filter((x) => x.kind === 'horas').reduce((a, b) => a + b.total, 0) * 10) / 10,
    dias: byHabit.filter((x) => x.kind === 'dias').map((x) => ({ habit: x.habit, days: x.total, label: x.habit.value?.label || x.habit.name })),
    parties,
    byHabit,
  };
}

/** Serie diaria para la montaña: porcentaje limpio de cada día y promedio de 7 días. */
export function dailySeries(s: Settings, days: Days, today: ISODate): { date: ISODate; pct: number; avg7: number; won: boolean }[] {
  const ref = lastPlayableDay(s, today);
  if (ref < s.startDate) return [];
  const dates = rangeDates(s.startDate, ref);
  if (ref === today && !s.habits.some((h) => markOf(days, today, h.id)) && !days[today]?.wildcard) dates.pop();
  const pcts = dates.map((d) => dayPct(days, d, s.habits));
  return dates.map((date, i) => {
    const slice = pcts.slice(Math.max(0, i - 6), i + 1);
    return { date, pct: pcts[i]!, avg7: slice.reduce((a, b) => a + b, 0) / slice.length, won: isClean(days, date, s.habits) };
  });
}

/** Porcentaje promedio de una semana del ciclo (bloques de 7 días desde el inicio). */
export function weekPct(s: Settings, days: Days, weekIndex: number, today: ISODate): number | null {
  const start = addDays(s.startDate, (weekIndex - 1) * 7);
  if (today < start) return null;
  const end = minDate(addDays(start, 6), lastPlayableDay(s, today));
  // 2.13: el día libre no cuenta (si la semana solo tuvo el día libre, no hay porcentaje).
  const dates = rangeDates(start, end).filter((d) => !isFreeDay(days, d));
  if (!dates.length) return null;
  return dates.reduce((sum, d) => sum + dayPct(days, d, s.habits), 0) / dates.length;
}

/** Semanas de 7 días desde el inicio del ciclo (la última puede ser más corta). */
export function cycleWeeks(s: Cycle): { index: number; start: ISODate; end: ISODate }[] {
  const out: { index: number; start: ISODate; end: ISODate }[] = [];
  for (let i = 0; i * 7 < s.cycleLength; i++) {
    const start = addDays(s.startDate, i * 7);
    out.push({ index: i + 1, start, end: minDate(addDays(start, 6), cycleEnd(s)) });
  }
  return out;
}

/** Porcentaje de cada semana que ya empezó, por fecha de inicio (lo que se comparte para la semana victoriosa). */
export function weeklyPcts(s: Settings, days: Days, today: ISODate): Record<ISODate, number> {
  const out: Record<ISODate, number> = {};
  for (const w of cycleWeeks(s)) {
    const p = weekPct(s, days, w.index, today);
    if (p !== null) out[w.start] = Math.round(p * 10) / 10;
  }
  return out;
}
