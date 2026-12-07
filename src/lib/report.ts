import { formatNumeric, type ISODate } from './dates';
import {
  cleanDaysIn,
  cycleEnd,
  cyclePhase,
  dayNumber,
  fallsByWeekday,
  habitActive,
  habitStats,
  lastDays,
  markOf,
  nextMilestone,
  savings,
  streakStats,
  triggerCounts,
} from './engine';
import { badgeBlocks, earnedTiers } from './badges';
import type { AppState } from './types';

const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/** «4 h · 6 días de mente clara» (sin dinero; solo lo que tenga valor). */
export function savingsLine(state: AppState, today: ISODate): string {
  const sv = savings(state.settings, state.days, today);
  const parts: string[] = [];
  if (sv.horas > 0 || state.settings.habits.some((h) => h.value?.kind === 'horas')) parts.push(`${formatHours(sv.horas)} recuperadas`);
  for (const d of sv.dias) parts.push(`${d.days} ${d.days === 1 ? 'día' : 'días'} de ${d.label.toLowerCase()}`);
  return parts.join(' · ');
}

export function formatHours(h: number): string {
  return `${String(h).replace('.', ',')}\u00a0h`;
}

/** Resumen en texto para pegarlo en Claude. Contiene datos sensibles: se comparte solo si el usuario quiere. */
/** `victories`: semanas victoriosas con Val Q (las calcula la pantalla con lo que hay en el teléfono). */
export function buildReport(state: AppState, today: ISODate, victories = 0): string {
  const s = state.settings;
  const st = streakStats(s, state.days, today);
  const phase = cyclePhase(s, today);
  const day = phase === 'before' ? 0 : Math.min(s.cycleLength, dayNumber(s.startDate, today));
  const week = lastDays(s, today, 7);
  const sv = savings(s, state.days, today);
  const lines: string[] = [];

  lines.push(`REPORTE · Bitácora · día ${day}/${s.cycleLength} · ${today}`);
  const next = nextMilestone(st.run, s.cycleLength);
  lines.push(`Racha: ${st.run} días · mejor ${st.best}${next ? ` · próxima meta: ${next} días` : ''}`);
  if (st.misses === 1) lines.push('Ayer no fue un día limpio: hoy decide si la racha sigue.');
  const recovered = [savingsLine(state, today), sv.parties ? `${sv.parties} ${sv.parties === 1 ? 'fiesta rechazada' : 'fiestas rechazadas'}` : ''].filter(Boolean).join(' · ');
  if (recovered) lines.push(`Recuperado: ${recovered}`);
  if (state.urges) lines.push(`Antojos superados con el botón de urgencia: ${state.urges}`);
  const tiers = earnedTiers(badgeBlocks(s, state.days, today));
  lines.push(`Insignias: ${tiers.length ? tiers.join(', ') : 'todavía ninguna'}`);

  if (week.length) {
    lines.push(`Últimos ${week.length} días: ${cleanDaysIn(state.days, week, s.habits)} días limpios`);
    // 2.12: un hábito nuevo cuenta solo desde el día que lo agregaste.
    for (const h of habitStats(s, state.days, week))
      lines.push(h.counted ? `- ${h.habit.name}: ${h.ok}/${h.counted} ok · ${h.fail} caídas` : `- ${h.habit.name}: cuenta desde ${h.habit.since ?? 'mañana'}`);
    const trig = triggerCounts(state.days, week).slice(0, 4);
    lines.push(`Disparadores (7 días): ${trig.length ? trig.map(([t, n]) => `${t} (${n})`).join(', ') : 'ninguno'}`);
    const byDay = fallsByWeekday(s, state.days, week);
    if (byDay.some((n) => n > 0)) lines.push(`Caídas por día: ${byDay.map((n, i) => `${DIAS[i]} ${n}`).join(', ')}`);
    lines.push(
      `Detalle: ${week
        .map((d) => `${formatNumeric(d)} ${state.days[d]?.wildcard ? '★' : s.habits.map((h) => (!habitActive(h, d) ? '–' : markOf(state.days, d, h.id) === 'ok' ? '✓' : markOf(state.days, d, h.id) === 'fail' ? '✗' : '·')).join('')}`)
        .join(' | ')}`,
    );
  }

  if (victories) lines.push(`Semanas victoriosas con Val Q: ${victories}`);
  if (phase === 'finished') lines.push(`Ciclo terminado el ${cycleEnd(s)}.`);
  return lines.join('\n');
}
