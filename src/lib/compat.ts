/**
 * Versiones viejas en tu otro dispositivo. Si la tablet todavía tiene la 2.9, al sincronizar manda tus datos sin
 * lo nuevo de la 2.10 (lo que escribiste al caer, tus planes y el registro del SOS). Antes de usar lo que llega,
 * se recupera eso de lo que ya había aquí: nada se pierde. Por eso la 2.10 nunca borra esos campos.
 *
 * Desde la 2.12 también: desde cuándo cuenta cada hábito (`since`) y los hábitos 7 a 10, que una versión de hasta
 * la 2.11 (máximo 6) corta al sincronizar. Los hábitos nunca se borran en la app, así que uno que falta es eso.
 */
import { MAX_HABITS, OLD_MAX_HABITS } from './config';
import type { AppState, DayRecord, Habit } from './types';

export function keepNewFields(remote: AppState, local: AppState | null | undefined): AppState {
  if (!local) return remote;
  let touched = false;
  const days: Record<string, DayRecord> = { ...remote.days };
  for (const [d, rec] of Object.entries(remote.days)) {
    const mine = local.days[d];
    if (!rec.notes && mine?.notes) {
      days[d] = { ...days[d]!, notes: mine.notes };
      touched = true;
    }
    // 2.13: el día libre y el «¿cómo vas?» de las horas de riesgo.
    if (rec.free === undefined && mine?.free !== undefined) {
      days[d] = { ...days[d]!, free: mine.free };
      touched = true;
    }
    if (!rec.risk && mine?.risk) {
      days[d] = { ...days[d]!, risk: mine.risk };
      touched = true;
    }
  }
  const settings = { ...remote.settings };
  // 2.12: los hábitos 7 a 10 y su `since`.
  const mineById = new Map(local.settings.habits.map((h) => [h.id, h]));
  let habits: Habit[] = remote.settings.habits.map((h) => {
    const since = mineById.get(h.id)?.since;
    return !h.since && since ? { ...h, since } : h;
  });
  if (remote.settings.habits.length === OLD_MAX_HABITS && local.settings.habits.length > OLD_MAX_HABITS) {
    const ids = new Set(habits.map((h) => h.id));
    habits = [...habits, ...local.settings.habits.filter((h) => !ids.has(h.id))].slice(0, MAX_HABITS);
  }
  if (habits.length !== remote.settings.habits.length || habits.some((h, i) => h !== remote.settings.habits[i])) {
    settings.habits = habits;
    touched = true;
  }
  if (!settings.plans && local.settings.plans) {
    settings.plans = local.settings.plans;
    touched = true;
  }
  let urgeLog = remote.urgeLog;
  if (!urgeLog && local.urgeLog) {
    urgeLog = local.urgeLog;
    touched = true;
  }
  return touched ? { ...remote, settings, days, ...(urgeLog ? { urgeLog } : {}) } : remote;
}
