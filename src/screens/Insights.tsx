import { useLayoutEffect, useRef } from 'react';
import { BadgesCard } from '../components/Badges';
import { Mountain } from '../components/Mountain';
import { ReportCard } from '../components/ReportCard';
import { ScreenHeader, SectionTitle } from '../components/ui';
import { addDays, formatLong, formatRange, maxDate, minDate, rangeDates, type ISODate } from '../lib/dates';
import {
  cleanDaysIn,
  countedDays,
  cycleEnd,
  cycleWeeks,
  dailySeries,
  dayNumber,
  dayState,
  type DayState,
  fallsByWeekday,
  habitActive,
  habitStats,
  lastDays,
  markOf,
  urgeByTrigger,
  streakStats,
  triggerCounts,
} from '../lib/engine';
import { badgeBlocks, BADGE_PCT } from '../lib/badges';
import { buildReport, formatHours } from '../lib/report';
import { OTHER_NAME, VICTORY_PCT, teamFor } from '../lib/team';
import type { AppState } from '../lib/types';

const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function InsightsScreen({ state, today, onOpenDay }: { state: AppState; today: ISODate; onOpenDay: (d: ISODate) => void }) {
  const s = state.settings;
  const st = streakStats(s, state.days, today);
  const counted = countedDays(s, state.days, today);
  const cleanTotal = cleanDaysIn(state.days, counted, s.habits);
  const week = lastDays(s, today, 7);
  const weekStats = habitStats(s, state.days, week);
  const weekTriggers = triggerCounts(state.days, week).slice(0, 3);
  const allTriggers = triggerCounts(state.days, counted);
  const maxTrig = allTriggers[0]?.[1] ?? 1;
  const byDay = fallsByWeekday(s, state.days, counted);
  const maxDay = Math.max(1, ...byDay);
  const worstDay = byDay.some((n) => n > 0) ? ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][byDay.indexOf(Math.max(...byDay))] : null;
  const series = dailySeries(s, state.days, today);
  const sos = urgeByTrigger(state.urgeLog);
  const urgeTotal = (state.urgeLog ?? []).length;
  const urgeOk = (state.urgeLog ?? []).filter((e) => e.ok).length;
  // Los disparadores con caídas y los que solo aparecieron en el SOS.
  const mapRows: [string, number][] = [...allTriggers, ...Object.keys(sos).filter((t) => t && !allTriggers.some(([x]) => x === t)).map((t): [string, number] => [t, 0])];
  const team = teamFor(s, state.days, today);
  const report = buildReport(state, today, team.victories);

  return (
    <>
      <ScreenHeader eyebrow="Análisis" title="Cómo vas" subtitle={`${formatRange(s.startDate, cycleEnd(s))} · ${counted.length} días registrados`} />

      <div className="tiles">
        <div className="tile">
          <b className="num display">{st.run}</b>
          <span>racha actual</span>
        </div>
        <div className="tile">
          <b className="num display">{st.best}</b>
          <span>mejor racha</span>
        </div>
        <div className="tile">
          <b className="num display">{cleanTotal}</b>
          <span>días limpios</span>
        </div>
        <div className="tile">
          <b className="num display">
            {counted.length ? Math.round((cleanTotal / counted.length) * 100) : 0}
            <small>%</small>
          </b>
          <span>de tus días</span>
        </div>
      </div>

      <details className="card guide-card">
        <summary>📖 Cómo leer tu análisis (1 minuto)</summary>
        <ul>
          <li>
            <b>Los 4 números:</b> tu racha de ahora, la mejor del ciclo, cuántos días fueron limpios y qué parte de tus días es eso.
          </li>
          <li>
            <b>El mapa del ciclo:</b> cada cuadradito numerado es un día (el número es el día del ciclo). Verde = limpio, rojo = hubo
            caída, gris = sin marcar, 🌴 = día libre. Cada fila es una semana. Toca uno para corregirlo.
          </li>
          <li>
            <b>La montaña:</b> la línea suave es tu promedio de 7 días. Si sube, vas mejorando aunque caigas un día.
          </li>
          <li>
            <b>El mapa de disparadores y las caídas por día:</b> te dicen <i>cuándo</i> y <i>por qué</i> caes. Ahí va tu plan «si
            pasa X, hago Y».
          </li>
          <li>
            <b>La racha:</b> si un día no es limpio se congela ❄️; un día limpio la descongela. Recién con 3 días seguidos sin día
            limpio se reinicia. Tienes una meta cada 3 días.
          </li>
        </ul>
      </details>

      <SectionTitle aside="toca un día para corregirlo">Mapa del ciclo</SectionTitle>
      <section className="card">
        <CycleMap state={state} today={today} onOpenDay={onOpenDay} />
      </section>

      <SectionTitle aside="toca para ver un día">Tu montaña</SectionTitle>
      <section className="card">
        {series.length ? (
          <Mountain data={series} goal={100} onPick={onOpenDay} />
        ) : (
          <p style={{ marginTop: 0 }}>Aparece cuando marques tu primer día.</p>
        )}
      </section>

      <SectionTitle aside={team.other && team.aligned ? `${team.victories} ${team.victories === 1 ? 'victoriosa' : 'victoriosas'}` : 'promedio de cada semana'}>Tus semanas</SectionTitle>
      <section className="card" aria-label="Tus semanas">
        <div className="weeks-chart" role="img" aria-label="Porcentaje limpio de cada semana">
          {team.list.map((w) => {
            const p = w.own;
            const cls = p === null ? '' : w.victory ? 'victory' : p >= VICTORY_PCT ? 'won' : 'active';
            return (
              <div key={w.index} className={`col ${cls}`} title={w.avg !== null ? `Con ${OTHER_NAME}: ${Math.round(w.avg)} %` : undefined}>
                <b>{p === null ? '' : Math.round(p)}</b>
                <div className="track">
                  <i style={{ height: `${p === null ? 0 : Math.max(3, p)}%` }} />
                </div>
                <span>{w.index}</span>
              </div>
            );
          })}
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          Dorado: semana victoriosa (tu promedio con {OTHER_NAME} llega a {VICTORY_PCT} %). Verde: tu semana sola llegó a {VICTORY_PCT} %.
          {!team.other ? ` Abre ${OTHER_NAME} en este teléfono para sumar sus semanas.` : !team.aligned ? ` ${OTHER_NAME} tiene otro inicio de ciclo: pon la misma fecha en las dos apps.` : ''}
        </p>
      </section>


      <SectionTitle aside={week.length ? formatRange(week[0]!, week[week.length - 1]!) : undefined}>Resumen de la semana</SectionTitle>
      <section className="card">
        {week.length === 0 ? (
          <p style={{ marginTop: 0 }}>Aparece cuando empiece tu ciclo.</p>
        ) : (
          <>
            <div className="card-title">
              {cleanDaysIn(state.days, week, s.habits)} de {week.length} días limpios
            </div>
            <div style={{ marginTop: 12 }}>
              {weekStats.map((h) => (
                <div key={h.habit.id} className="hstat">
                  <div className="hstat-head">
                    <b>{h.habit.name}</b>
                    <span>
                      {h.counted ? `${h.ok}/${h.counted}` : `cuenta desde el ${formatLong(h.habit.since ?? today)}`}
                      {h.fail ? ` · ${h.fail} ${h.fail === 1 ? 'caída' : 'caídas'}` : ''}
                    </span>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${h.counted ? Math.round((h.ok / h.counted) * 100) : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p>
              {weekTriggers.length
                ? `Lo que más te disparó: ${weekTriggers.map(([t, n]) => `${t} (${n})`).join(', ')}.`
                : 'Sin caídas con disparador esta semana.'}
            </p>
          </>
        )}
      </section>

      <BadgesCard blocks={badgeBlocks(s, state.days, today)} rule={`Cada insignia se gana con ${BADGE_PCT} % limpio en 2 semanas.`} />

      <SectionTitle>Reporte de la semana</SectionTitle>
      <ReportCard state={state} today={today} report={report} victories={team.victories} />

      <SectionTitle aside="toca un cuadro para corregir">Historial</SectionTitle>
      <section className="card">
        <History state={state} today={today} onOpenDay={onOpenDay} />
      </section>

      <SectionTitle aside={urgeTotal ? `SOS: ${urgeOk} de ${urgeTotal} pasados` : undefined}>Tu mapa de disparadores</SectionTitle>
      <section className="card">
        {allTriggers.length === 0 && !urgeTotal ? (
          <p style={{ marginTop: 0 }}>Cuando marques una caída o uses el SOS, anota qué lo disparó. Aquí verás qué se repite y tu plan para cada uno.</p>
        ) : (
          mapRows.map(([t, n]) => (
            <div key={t} className="hstat">
              <div className="hstat-head">
                <b>{t}</b>
                <span>
                  {n ? `${n} ${n === 1 ? 'caída' : 'caídas'}` : ''}
                  {sos[t]?.ok ? `${n ? ' · ' : ''}SOS ${sos[t]!.ok} ✓` : ''}
                </span>
              </div>
              <div className="bar">
                <i style={{ width: `${Math.round((n / maxTrig) * 100)}%`, background: 'var(--fail)' }} />
              </div>
              <p className="fine plan-line">{s.plans?.[t] ? `Tu plan: si ${t.toLowerCase()}, ${s.plans[t]}` : 'Sin plan todavía: escríbelo en Ajustes → Tus planes.'}</p>
            </div>
          ))
        )}
      </section>

      <SectionTitle aside={worstDay ? `más caídas: ${worstDay}` : undefined}>Caídas por día</SectionTitle>
      <section className="card">
        <div className="wd-chart" role="img" aria-label="Caídas por día de la semana">
          {byDay.map((n, i) => (
            <div key={i} className="col">
              <b>{n}</b>
              <div className="track">
                <i style={{ height: `${(n / maxDay) * 100}%` }} />
              </div>
              <span>{DIAS[i]}</span>
            </div>
          ))}
        </div>
      </section>

      {state.history && state.history.length > 0 && (
        <>
          <SectionTitle aside={`${state.history.length}`}>Ciclos anteriores</SectionTitle>
          <div className="group" aria-label="Ciclos anteriores">
            {[...state.history].reverse().map((c) => (
              <div key={c.archivedAt + c.start} className="item">
                <div className="txt">
                  <b>{formatRange(c.start, c.end)}</b>
                  <span>
                    {c.cleanDays} de {c.days} días limpios · mejor racha {c.bestStreak}{c.horas > 0 ? ` · ${formatHours(c.horas)}` : ''} · {c.badges}{' '}
                    {c.badges === 1 ? 'insignia' : 'insignias'} · {c.prizes} {c.prizes === 1 ? 'premio' : 'premios'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

const STATE_LABEL: Record<DayState, string> = {
  clean: 'limpio',
  fail: 'hubo una caída',
  partial: 'a medias',
  empty: 'sin marcar',
  future: 'por venir',
  outside: '',
  free: 'día libre',
};

/** 2.13: el ciclo en cuadritos numerados, una fila por semana (como en Val Q). */
function CycleMap({ state, today, onOpenDay }: { state: AppState; today: ISODate; onOpenDay: (d: ISODate) => void }) {
  const s = state.settings;
  return (
    <>
      <div className="cyclemap" role="grid" aria-label="Días del ciclo por semana">
        {cycleWeeks(s).map((w) => (
          <div key={w.index} role="row" className="cm-row">
            <span className="cm-wk" role="rowheader">
              S{w.index}
            </span>
            {rangeDates(w.start, w.end).map((d) => {
              const st = dayState(s, state.days, s.habits, d, today);
              const n = dayNumber(s.startDate, d);
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  className={`cm-cell ${st} ${d === today ? 'today' : ''}`}
                  disabled={st === 'future'}
                  aria-label={`Día ${n}, ${formatLong(d)}: ${STATE_LABEL[st]}`}
                  onClick={() => onOpenDay(d)}
                >
                  {st === 'free' ? '🌴' : n}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="legend-row" aria-hidden="true">
        <span>
          <i style={{ background: 'var(--accent)' }} />
          Limpio
        </span>
        <span>
          <i style={{ background: 'var(--fail)' }} />
          Caída
        </span>
        <span>
          <i style={{ background: 'var(--line)' }} />
          Sin marcar
        </span>
        <span>🌴 Día libre</span>
      </div>
    </>
  );
}

function History({ state, today, onOpenDay }: { state: AppState; today: ISODate; onOpenDay: (d: ISODate) => void }) {
  const s = state.settings;
  const ref = useRef<HTMLDivElement>(null);
  const end = minDate(cycleEnd(s), maxDate(addDays(s.startDate, 27), addDays(today, 6)));
  const days = rangeDates(s.startDate, end);

  // Deja visible el día de hoy (y un par de días más), no el final del ciclo.
  useLayoutEffect(() => {
    const el = ref.current;
    const cell = el?.querySelector<HTMLElement>('[data-today]');
    if (el && cell) el.scrollLeft = Math.max(0, cell.offsetLeft + cell.offsetWidth * 3 - el.clientWidth);
  }, []);

  return (
    <>
      <div className="strip-wrap" ref={ref}>
        <div className="strip">
          <span className="lbl" aria-hidden="true" />
          <div className="cells" aria-hidden="true">
            {days.map((d) => {
              const n = dayNumber(s.startDate, d);
              return (
                <span key={d} className="hnum">
                  {n % 7 === 0 || n === 1 ? n : ''}
                </span>
              );
            })}
          </div>
          {s.habits.map((h) => (
            <div key={h.id} style={{ display: 'contents' }}>
              <span className="lbl">{h.name}</span>
              <div className="cells">
                {days.map((d) => {
                  const fut = d > today;
                  // 2.12: antes del día que lo agregaste, ese hábito no cuenta.
                  const off = !fut && !habitActive(h, d);
                  const saved = Boolean(state.days[d]?.wildcard);
                  const m = markOf(state.days, d, h.id) ?? (saved ? 'ok' : undefined);
                  const n = dayNumber(s.startDate, d);
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`hcell ${fut ? 'future' : off ? 'off' : m ?? ''} ${n % 7 === 0 ? 'mark' : ''}`}
                      data-today={d === today ? '' : undefined}
                      disabled={fut}
                      aria-label={`${h.name}, ${formatLong(d)}: ${fut ? 'por venir' : off ? 'todavía no lo tenías' : m === 'ok' ? (saved ? 'salvado con comodín' : 'limpio') : m === 'fail' ? 'caída' : 'sin marcar'}`}
                      onClick={() => onOpenDay(d)}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="legend-row" aria-hidden="true">
        <span>
          <i style={{ background: 'var(--accent)' }} />
          Limpio
        </span>
        <span>
          <i style={{ background: 'var(--fail)' }} />
          Caída
        </span>
        <span>
          <i style={{ background: 'var(--line)' }} />
          Sin marcar
        </span>
        <span>
          <i style={{ background: 'var(--future)' }} />
          Por venir
        </span>
        {s.habits.some((h) => h.since) && (
          <span>
            <i className="off" />
            Antes de agregarlo
          </span>
        )}
      </div>
    </>
  );
}
