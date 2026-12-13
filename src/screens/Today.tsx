import { useEffect, useState } from 'react';
import { celebrate } from '../components/Confetti';
import { Icon } from '../components/Icon';
import { HowItWorks, WhatsNewBanner } from '../components/HowItWorks';
import { InstallCard } from '../components/InstallCard';
import { WidgetHint } from '../components/WidgetHint';
import { UrgeOverlay } from '../components/UrgeOverlay';
import { SectionTitle } from '../components/ui';
import { APP_NAME, FREEZE_DAYS, META_STEP, STEP } from '../lib/config';
import { addDays, diffDays, formatLong, hourLaPaz, localDateOf, weekday, type ISODate } from '../lib/dates';
import {
  canSetFree,
  cyclePhase,
  isFreeDay,
  riskPending,
  dayNumber,
  habitActive,
  habitRuns,
  habitsOn,
  hasFail,
  isClean,
  isEditable,
  lastPlayableDay,
  markOf,
  milestones,
  nextMilestone,
  okCount,
  streakStats,
} from '../lib/engine';
import { haptic, toast } from '../lib/feedback';
import { takeUrgeRequest } from '../lib/launch';
import { badgeBlocks, BADGE_PCT, earnedTiers } from '../lib/badges';
import { wildcards } from '../lib/rewards';
import { actions, biometricSupport, enableBiometric, getState, lock } from '../lib/store';
import type { HabitRun } from '../lib/engine';
import type { AppState, Mark, Settings } from '../lib/types';

interface Props {
  state: AppState;
  today: ISODate;
  hasBio: boolean;
  selected: ISODate;
  onSelect: (d: ISODate) => void;
  onGo: (tab: 'analisis') => void;
  onBackup: () => void;
}

const BIO_PROMO_KEY = 'bitacora.bio-promo';

export function TodayScreen({ state, today, hasBio, selected, onSelect, onGo, onBackup }: Props) {
  const s = state.settings;
  const phase = cyclePhase(s, today);
  const st = streakStats(s, state.days, today);
  const runs = habitRuns(s, state.days, today);
  const playable = lastPlayableDay(s, today);
  const editable = isEditable(s, selected, today);
  const next = nextMilestone(st.run, s.cycleLength);
  const prevStep = next ? next - META_STEP : s.cycleLength;
  const pct = next ? Math.round(((st.run - prevStep) / META_STEP) * 100) : 100;
  const yesterday = addDays(today, -1);
  const rec = state.days[selected];
  const clean = isClean(state.days, selected, s.habits);
  const wild = wildcards(state);
  const free = isFreeDay(state.days, selected);
  const canFree = canSetFree(s, state.days, selected);
  const [urge, setUrge] = useState(false);
  // 2.13: la hora, para las horas de riesgo (se revisa cada minuto).
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const risk = phase === 'active' && selected === today && !isFreeDay(state.days, today) && riskPending(state.days, today, now, hourLaPaz(now));
  // Si la app se abrió desde el botón «SOS» del widget, abre la urgencia.
  useEffect(() => {
    if (takeUrgeRequest()) setUrge(true);
  }, []);
  const [help, setHelp] = useState(false);

  const onMark = (habitId: string, value: Mark) => {
    if (!editable) return;
    const before = getState();
    if (!before) return;
    const was = streakStats(s, before.days, today);
    const wasClean = isClean(before.days, selected, s.habits);
    const prevMark = markOf(before.days, selected, habitId);
    const tiersBefore = earnedTiers(badgeBlocks(s, before.days, today)).length;
    actions.mark(selected, habitId, value);
    haptic(10);
    const after = getState();
    if (!after || prevMark === value) return;
    const now = streakStats(s, after.days, today);
    const tiers = earnedTiers(badgeBlocks(s, after.days, today));
    if (tiers.length > tiersBefore) {
      celebrate('week');
      haptic([20, 60, 20, 60, 40]);
      toast(`¡Insignia ${tiers[tiers.length - 1]}! ${BADGE_PCT} % limpio en 2 semanas.`, 'reward');
    } else if (now.best > was.best && milestones(s.cycleLength).includes(now.best)) {
      celebrate('week');
      haptic([20, 60, 20, 60, 40]);
      toast(`¡Meta de ${now.best} días de racha! Suma 3 ⭐ en Val Q.`, 'reward');
    } else if (!wasClean && isClean(after.days, selected, s.habits)) {
      celebrate('day');
      haptic([15, 40, 15]);
      toast('¡Día limpio!', 'success');
    } else if (value === 'fail') {
      toast('Anotado. ¿Qué lo disparó?');
    }
  };

  let pill: { text: string; cls: string } | null = null;
  if (selected === today && phase === 'active') {
    if (st.run > 0 && st.run % META_STEP === 0 && isClean(state.days, today, s.habits)) {
      pill = { text: `¡${st.run} días de racha! Lo estás logrando.`, cls: 'win' };
    } else if (st.misses > 0 && !st.frozen && !isClean(state.days, today, s.habits) && st.misses < FREEZE_DAYS) {
      pill = hasFail(state.days, yesterday, s.habits)
        ? { text: 'Ayer hubo una caída. Hoy es un día nuevo.', cls: '' }
        : hasFail(state.days, today, s.habits)
          ? { text: 'Hoy hubo una caída. Mañana es un día nuevo.', cls: '' }
          : { text: 'Ayer quedó sin marcar. Si fue limpio, márcalo con la flecha ‹.', cls: 'info' };
    }
  }
  const left = FREEZE_DAYS - st.misses;
  const frozenCard = selected === today && phase === 'active' && st.frozen && !free && !isClean(state.days, today, s.habits);
  if (frozenCard) {
    pill = null;
  }

  const sunday = weekday(today) === 0 && phase === 'active';
  const dayLabel = selected === today ? 'Hoy' : selected === yesterday ? 'Ayer' : `Hace ${diffDays(selected, today)} días`;
  const hot = st.run >= STEP;

  return (
    <>
      <header className="screen-head">
        <div className="screen-head-text">
          <div className="eyebrow">{APP_NAME}</div>
          <h1 className="title">
            {phase === 'before' ? 'Tu ciclo está por empezar' : phase === 'finished' ? 'Ciclo completado' : `Día ${dayNumber(s.startDate, today)} de ${s.cycleLength}`}
          </h1>
          <p className="subtitle">Un día limpio a la vez.</p>
        </div>
        <div className="head-actions">
          {phase !== 'before' && (
            <div className={`streak-pill ${hot && !st.frozen ? 'hot' : ''} ${st.frozen ? 'frozen' : ''}`} title={st.frozen ? 'Tu racha está congelada' : 'Tu racha'}>
              {st.frozen ? (
                <span className="ice" role="img" aria-label="Racha congelada">
                  ❄️
                </span>
              ) : (
                <Icon name="flame" size={20} />
              )}
              <b>{st.run}</b>
              <span>{st.run === 1 ? 'día' : 'días'}</span>
            </div>
          )}
          <button type="button" className="icon-btn" aria-label="Bloquear ahora" onClick={lock}>
            <Icon name="lock" />
          </button>
        </div>
      </header>

      {phase !== 'before' && (
        <div className="cycle-bar" aria-hidden="true">
          <i style={{ width: `${(Math.min(s.cycleLength, dayNumber(s.startDate, today)) / s.cycleLength) * 100}%` }} />
        </div>
      )}

      <button type="button" className="urge-btn" onClick={() => setUrge(true)}>
        <Icon name="lifebuoy" size={22} /> SOS · ¿antojo?
      </button>

      {!hasBio && <BioPromo />}
      <InstallCard appName="Bitácora" dismissible />
      <WidgetHint />
      <WhatsNewBanner onOpen={() => setHelp(true)} />

      {phase === 'before' ? (
        <BeforeStart s={s} today={today} />
      ) : (
        <>
          {needsBackup(state, today) && (
            <div className="banner">
              <Icon name="shield" />
              <div className="txt">
                <b>Respalda tu bitácora</b>
                El archivo queda cifrado con tu patrón. Guárdalo en Drive.
              </div>
              <button type="button" className="btn sm" onClick={onBackup}>
                Respaldar
              </button>
            </div>
          )}
          {sunday && (
            <div className="banner gold">
              <Icon name="calendar" />
              <div className="txt">
                <b>Es domingo</b>
                Revisa cómo te fue esta semana y saca tu reporte.
              </div>
              <button type="button" className="btn sm" onClick={() => onGo('analisis')}>
                Ver
              </button>
            </div>
          )}

          {risk && <RiskCard date={today} plans={s.plans} onSos={() => setUrge(true)} />}

          {frozenCard && (
            <section className="card frozen-card" aria-label="Racha congelada">
              <div className="card-title">❄️ ¿Retomas tu racha?</div>
              <p>
                Tu racha de {st.run} {st.run === 1 ? 'día' : 'días'} está congelada, no perdida. Un día limpio hoy y se descongela.{' '}
                {left === 1 ? 'Si hoy tampoco, se reinicia.' : `Se reinicia recién con ${FREEZE_DAYS} días seguidos sin día limpio.`}
              </p>
            </section>
          )}

          <nav className="daynav" aria-label="Día que estás marcando">
            <button type="button" className="arrow" aria-label="Día anterior" disabled={selected <= s.startDate} onClick={() => onSelect(addDays(selected, -1))}>
              <Icon name="chevronLeft" />
            </button>
            <div className="label">
              <strong>{phase === 'finished' && selected === playable ? 'Último día' : dayLabel}</strong>
              <span>
                {formatLong(selected)} · día {dayNumber(s.startDate, selected)}
              </span>
            </div>
            <button type="button" className="arrow" aria-label="Día siguiente" disabled={selected >= playable} onClick={() => onSelect(addDays(selected, 1))}>
              <Icon name="chevronRight" />
            </button>
          </nav>
          {selected !== playable && (
            <button type="button" className="back-today" onClick={() => onSelect(playable)}>
              Volver a hoy
            </button>
          )}

          <section className="card streak-card" aria-label="Racha" style={{ marginTop: 12 }}>
            <div className="streak">
              <span className="big">{st.run}</span>
              <span className="unit">{st.run === 1 ? 'día de racha' : 'días de racha'}</span>
            </div>
            <div className="progress" aria-hidden="true">
              <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
            </div>
            <div className="meta-row">
              <span>Mejor racha: {st.best}</span>
              <span>{next ? `Meta: ${next} días · faltan ${next - st.run}` : 'Llegaste a la meta del ciclo'}</span>
            </div>
            {pill && <div className={`pill ${pill.cls}`}>{pill.text}</div>}
            {editable && !clean && wild.available > 0 && (
              <button
                type="button"
                className="btn gold block sm"
                style={{ marginTop: 12 }}
                onClick={() => {
                  actions.useWildcard(selected);
                  celebrate('day');
                  toast('Comodín usado: este día cuenta como limpio para tu racha.', 'reward');
                }}
              >
                <Icon name="sparkles" size={17} /> Usar un comodín (tienes {wild.available})
              </button>
            )}
            {editable && rec?.wildcard && (
              <button type="button" className="link-btn" onClick={() => actions.removeWildcard(selected)}>
                Quitar el comodín de este día
              </button>
            )}
          </section>

          {editable && (free || canFree) && (
            <button
              type="button"
              className={`btn block sm ${free ? '' : 'ghost'}`}
              style={{ marginTop: 12 }}
              aria-pressed={free}
              onClick={() => {
                actions.setFree(selected, !free);
                haptic(10);
                if (!free) toast('🌴 Día libre: hoy no cuenta y tu racha no se pierde.', 'success');
              }}
            >
              🌴 {free ? 'Quitar el día libre' : 'Hoy es mi día libre (1 por semana)'}
            </button>
          )}

          {free ? (
            <section className="card free-card" aria-label="Día libre" style={{ marginTop: 12 }}>
              <div className="card-title">🌴 Día libre</div>
              <p>Este día no cuenta para nada: ni suma ni resta, y tu racha se lo salta. El SOS sigue aquí si lo necesitas.</p>
            </section>
          ) : (
          <>
          <SectionTitle aside={`${okCount(state.days, selected, s.habits)}/${habitsOn(s.habits, selected).length} limpios`}>Tu día</SectionTitle>
          {s.habits.map((h, i) => {
            // 2.12: un hábito que agregaste después no aparece en los días de antes (no contaba).
            if (!habitActive(h, selected)) return null;
            const m = markOf(state.days, selected, h.id);
            const chosen = rec?.triggers?.[h.id] ?? [];
            const r = runs[i];
            return (
              <article key={h.id} className={`vcard ${m ?? ''}`} aria-label={h.name}>
                <div className="vcard-head">
                  <h3>{h.name}</h3>
                </div>
                {r && <HabitStats run={r} index={i} />}
                <p className="q">{h.q}</p>
                <div className="choices">
                  <button type="button" className="choice-btn ok" aria-pressed={m === 'ok'} disabled={!editable} onClick={() => onMark(h.id, 'ok')}>
                    {m === 'ok' && <Icon name="check" size={18} />}
                    {h.ok}
                  </button>
                  <button type="button" className="choice-btn fail" aria-pressed={m === 'fail'} disabled={!editable} onClick={() => onMark(h.id, 'fail')}>
                    {h.fail}
                  </button>
                </div>
                {m === 'fail' && s.triggers.length > 0 && (
                  <div className="trig">
                    <p>¿Qué lo disparó?</p>
                    <div className="tchips">
                      {s.triggers.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className="tchip"
                          aria-pressed={chosen.includes(t)}
                          disabled={!editable}
                          onClick={() => {
                            actions.toggleTrigger(selected, h.id, t);
                            haptic(8);
                          }}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <NoteField key={`${selected}-${h.id}`} value={rec?.notes?.[h.id] ?? ''} disabled={!editable} onSave={(t) => actions.setNote(selected, h.id, t)} />
                  </div>
                )}
                {m === 'fail' && s.triggers.length === 0 && (
                  <div className="trig">
                    <NoteField key={`${selected}-${h.id}`} value={rec?.notes?.[h.id] ?? ''} disabled={!editable} onSave={(t) => actions.setNote(selected, h.id, t)} />
                  </div>
                )}
                {h.phrase && <p className="phrase">«{h.phrase}»</p>}
              </article>
            );
          })}
          </>
          )}

          <p className="fine">Marca cada noche antes de las 23:00. Una caída es información, no un fracaso: anota qué la disparó.</p>
        </>
      )}

      {help && <HowItWorks onClose={() => setHelp(false)} />}
      {urge && (
        <UrgeOverlay
          state={state}
          today={today}
          onClose={() => setUrge(false)}
          onDone={(trigger, ok) => {
            actions.urgeDone(trigger, ok);
            setUrge(false);
            if (ok) {
              celebrate('day');
              haptic([15, 40, 15]);
              toast('Lo pasaste. Eso también es racha.', 'reward');
            } else {
              toast('Anotado, sin culpa. Marca tu caída en la lista: así ves qué se repite.', 'neutral');
            }
          }}
        />
      )}
    </>
  );
}

function needsBackup(state: AppState, today: ISODate): boolean {
  const marked = Object.keys(state.days).length;
  if (marked < 5) return false;
  const last = state.settings.lastBackupAt;
  if (!last) return true;
  return diffDays(localDateOf(last), today) >= 7;
}

function BioPromo() {
  const [support, setSupport] = useState<'yes' | 'maybe' | 'no' | null>(null);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(BIO_PROMO_KEY) === 'hide';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    void biometricSupport().then(setSupport);
  }, []);
  if (hidden || !support || support === 'no') return null;
  const hide = () => {
    try {
      localStorage.setItem(BIO_PROMO_KEY, 'hide');
    } catch {
      /* nada */
    }
    setHidden(true);
  };
  return (
    <div className="banner install" role="region" aria-label="Activar huella">
      <Icon name="fingerprint" />
      <div className="txt">
        <b>Entra con tu huella</b>
        Más rápido que el patrón, y tus datos siguen cifrados.
      </div>
      <button
        type="button"
        className="btn primary sm"
        onClick={async () => {
          try {
            await enableBiometric();
            toast('Huella activada.', 'success');
          } catch (e) {
            const m = e instanceof Error ? e.message : '';
            if (m === 'NOPRF') {
              toast('Tu teléfono no permite usar la huella aquí. Sigue con tu patrón.', 'error');
              hide();
            } else toast('No se activó la huella.', 'error');
          }
        }}
      >
        Activar
      </button>
      <button type="button" className="icon-btn" aria-label="Ahora no" onClick={hide}>
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}

function BeforeStart({ s, today }: { s: Settings; today: ISODate }) {
  const left = diffDays(today, s.startDate);
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <div className="card-title">Empieza el {formatLong(s.startDate)}</div>
      <p>{left === 1 ? 'Falta 1 día.' : `Faltan ${left} días.`} Revisa tus hábitos y tus planes en Ajustes.</p>
      <button
        type="button"
        className="btn primary block"
        style={{ marginTop: 14 }}
        onClick={() => {
          actions.setStartDate(today);
          toast('Tu ciclo empieza hoy.', 'success');
        }}
      >
        <Icon name="calendar" size={18} /> Prefiero empezar hoy
      </button>
    </section>
  );
}

/** El color de cada hábito: el mismo que lo identifica (sin nombre) en el widget de Rachas. */
export function habitColor(index: number): string {
  return `var(--h${(index % 10) + 1})`;
}

/** Racha y % de un hábito: días seguidos sin caer en él y qué tan seguido lo cumples en el ciclo. */
function HabitStats({ run, index }: { run: HabitRun; index: number }) {
  const days = run.run === 1 ? '1 día seguido' : `${run.run} días seguidos`;
  const label = run.run > 0 ? days : run.today === 'fail' ? 'Mañana vuelve a empezar' : 'Empieza hoy';
  return (
    <p className="hstats">
      <i className="hdot" style={{ background: habitColor(index) }} aria-hidden="true" />
      {run.run > 0 && <Icon name="flame" size={14} />}
      <b>{label}</b>
      {run.counted > 0 && <span>· {run.pct} % limpio</span>}
      {run.best > run.run && <span>· mejor {run.best}</span>}
    </p>
  );
}

/**
 * 2.13: las horas de riesgo (22:00 a 01:00). «¿Cómo vas?» con un toque: «Voy bien» o «Me cuesta». Si te cuesta,
 * escribes tu plan en una línea (o eliges uno de tus planes) y el SOS queda a un toque.
 */
function RiskCard({ date, plans, onSos }: { date: ISODate; plans?: Record<string, string>; onSos: () => void }) {
  const [hard, setHard] = useState(false);
  const [plan, setPlan] = useState('');
  const mine = Object.values(plans ?? {}).filter(Boolean).slice(0, 3);
  return (
    <section className="card risk-card" aria-label="Horas de riesgo" style={{ marginTop: 12 }}>
      <div className="card-title">🌙 Horas de riesgo · ¿cómo vas?</div>
      {!hard ? (
        <div className="choices">
          <button
            type="button"
            className="choice-btn ok"
            onClick={() => {
              actions.riskCheck(date, true);
              haptic([15, 40, 15]);
              toast('Bien ahí. Celular lejos y a dormir.', 'success');
            }}
          >
            Voy bien
          </button>
          <button type="button" className="choice-btn fail" onClick={() => setHard(true)}>
            Me cuesta
          </button>
        </div>
      ) : (
        <>
          <p>Está bien que cueste. ¿Qué vas a hacer ahora? Una línea basta.</p>
          {mine.length > 0 && (
            <div className="tchips">
              {mine.map((p) => (
                <button key={p} type="button" className="tchip" aria-pressed={plan === p} onClick={() => setPlan(p)}>
                  {p}
                </button>
              ))}
            </div>
          )}
          <input
            className="field"
            value={plan}
            maxLength={140}
            aria-label="Tu plan de una línea"
            placeholder="Por ejemplo: dejo el celular en la sala y leo 10 min"
            onChange={(e) => setPlan(e.target.value)}
          />
          <div className="btn-row" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                actions.riskCheck(date, false, plan);
                toast('Anotado. Haz tu plan ahora mismo.', 'neutral');
              }}
            >
              Guardar mi plan
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                actions.riskCheck(date, false, plan);
                onSos();
              }}
            >
              <Icon name="lifebuoy" size={18} /> SOS
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** «¿Qué pasó?» al caer: se guarda al salir del campo (cifrado, como todo lo tuyo). */
function NoteField({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (t: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <label className="lbl-field note-field">
      <span>¿Qué pasó? (opcional)</span>
      <textarea
        className="field"
        rows={2}
        maxLength={500}
        value={v}
        disabled={disabled}
        placeholder="Por ejemplo: me quedé en el celular hasta tarde y…"
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v.trim() !== value.trim() && onSave(v)}
      />
    </label>
  );
}
