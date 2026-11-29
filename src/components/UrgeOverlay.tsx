import { useEffect, useMemo, useState } from 'react';
import { MOVE_IDEAS, URGE_MINUTES } from '../lib/config';
import { type ISODate } from '../lib/dates';
import { streakStats } from '../lib/engine';
import { haptic } from '../lib/feedback';
import { actions } from '../lib/store';
import { grandStatus, nextPrize, steps, withClaims } from '../lib/rewards';
import { teamFor } from '../lib/team';
import type { AppState } from '../lib/types';
import { Icon } from './Icon';

const BREATH_MS = 10_000;
const INHALE_MS = 4_000;

/**
 * SOS (2.10): cuando llega el antojo. 1) Qué lo disparó (un toque). 2) Tu plan «si pasa X, hago Y».
 * 3) La ola de 10 minutos: respiras, ves lo que estás construyendo y tres ideas para moverte.
 * 4) ¿Cómo terminó? Lo pasé o caí, sin culpa: todo queda en tu mapa de disparadores.
 */
export function UrgeOverlay({ state, today, onClose, onDone }: { state: AppState; today: ISODate; onClose: () => void; onDone: (trigger: string | undefined, ok: boolean) => void }) {
  const s = state.settings;
  const total = URGE_MINUTES * 60_000;
  const [step, setStep] = useState<'trigger' | 'wave'>(s.triggers.length ? 'trigger' : 'wave');
  const [trigger, setTrigger] = useState<string | undefined>(undefined);
  const [planDraft, setPlanDraft] = useState('');
  const [t0, setT0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  const withPhrase = useMemo(() => s.habits.filter((h) => h.phrase.trim()), [s.habits]);
  const [pick, setPick] = useState(withPhrase[0]?.id ?? '');
  const st = streakStats(s, state.days, today);
  const g = grandStatus(s, state, today, teamFor(s, state.days, today).victories);
  const prize = nextPrize(withClaims(steps(s, st.best), state));

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const elapsed = now - t0;
  const left = Math.max(0, total - elapsed);
  const finished = left === 0;
  const inhale = elapsed % BREATH_MS < INHALE_MS;
  const mm = Math.floor(left / 60_000);
  const ss = Math.floor((left % 60_000) / 1000);

  useEffect(() => {
    if (finished) haptic([30, 80, 30]);
  }, [finished]);

  const phrase = withPhrase.find((h) => h.id === pick)?.phrase ?? 'El antojo sube, llega a su punto y baja. Solo déjalo pasar.';

  const plan = trigger ? s.plans?.[trigger] : undefined;

  if (step === 'trigger') {
    return (
      <div className="urge" role="dialog" aria-modal="true" aria-label="SOS">
        <div className="urge-inner">
          <div className="urge-top">
            <span className="eyebrow">SOS</span>
            <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}>
              <Icon name="x" />
            </button>
          </div>
          <h2 className="urge-q">¿Qué lo disparó?</h2>
          <div className="tchips" role="group" aria-label="Qué lo disparó">
            {s.triggers.map((t) => (
              <button key={t} type="button" className="tchip" aria-pressed={trigger === t} onClick={() => setTrigger(trigger === t ? undefined : t)}>
                {t}
              </button>
            ))}
          </div>
          {trigger &&
            (plan ? (
              <div className="urge-plan">
                <span className="goal-eyebrow">Tu plan</span>
                <b>
                  Si {trigger.toLowerCase()}, {plan}
                </b>
              </div>
            ) : (
              <label className="lbl-field urge-plan">
                <span>Tu plan para la próxima: si {trigger.toLowerCase()}, ¿qué haces?</span>
                <input className="field" value={planDraft} maxLength={200} placeholder="Por ejemplo: salgo a caminar y le escribo a alguien" onChange={(e) => setPlanDraft(e.target.value)} />
              </label>
            ))}
          <div className="urge-actions">
            <button
              type="button"
              className="btn primary block"
              onClick={() => {
                if (trigger && !plan && planDraft.trim()) actions.setPlan(trigger, planDraft);
                setT0(Date.now());
                setNow(Date.now());
                setStep('wave');
              }}
            >
              Seguir: {URGE_MINUTES} minutos
            </button>
            <button type="button" className="btn ghost block" onClick={() => setStep('wave')}>
              Saltar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="urge" role="dialog" aria-modal="true" aria-label="SOS">
      <div className="urge-inner">
        <div className="urge-top">
          <span className="eyebrow">SOS{trigger ? ` · ${trigger}` : ''}</span>
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        {plan && (
          <div className="urge-plan">
            <span className="goal-eyebrow">Tu plan</span>
            <b>{plan}</b>
          </div>
        )}

        {s.grand && g.kind !== 'none' && g.kind !== 'claimed' ? (
          <div className="urge-prize">
            <span className="goal-eyebrow">Estás construyendo esto</span>
            <b>{s.grand.name}</b>
            <span>
              {g.kind === 'available'
                ? '¡Ya lo puedes reclamar!'
                : g.daysLeft > 0
                  ? `Faltan ${g.daysLeft} ${g.daysLeft === 1 ? 'día' : 'días'}${g.required ? ` · ${g.victories} de ${g.required} semanas victoriosas` : ''}`
                  : `${g.victories} de ${g.required} semanas victoriosas`}
            </span>
          </div>
        ) : prize ? (
          <div className="urge-prize">
            <span className="goal-eyebrow">Tu próximo premio</span>
            <b>{prize.prize.name}</b>
            <span>Día {prize.day} de racha · te faltan {Math.max(0, prize.day - st.run)}</span>
          </div>
        ) : null}

        <div className="breath" aria-live="polite">
          <div>
            <b>{finished ? '¡Pasó!' : `${mm}:${String(ss).padStart(2, '0')}`}</b>
            <span>{finished ? 'El antojo bajó' : inhale ? 'Inhala…' : 'Exhala despacio…'}</span>
          </div>
        </div>

        <p className="urge-phrase">«{phrase}»</p>
        {withPhrase.length > 1 && (
          <div className="urge-habits" role="group" aria-label="Tu frase">
            {withPhrase.map((h) => (
              <button key={h.id} type="button" className="tchip" aria-pressed={pick === h.id} onClick={() => setPick(h.id)}>
                {h.name}
              </button>
            ))}
          </div>
        )}

        <p className="urge-save">
          Llevas <b>{st.run}</b> {st.run === 1 ? 'día' : 'días'} de racha. No la regales: en {URGE_MINUTES} minutos esto
          pasa.
        </p>

        <ul className="urge-ideas" aria-label="Para moverte mientras pasa">
          {MOVE_IDEAS.slice(0, 3).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>

        <p className="urge-q small">¿Cómo terminó?</p>
        <div className="urge-actions">
          <button type="button" className="btn primary block" onClick={() => onDone(trigger, true)}>
            <Icon name="check" size={18} /> Lo pasé
          </button>
          <button type="button" className="btn block" onClick={() => onDone(trigger, false)}>
            Caí (sin culpa: es información)
          </button>
          <button type="button" className="btn ghost block" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
