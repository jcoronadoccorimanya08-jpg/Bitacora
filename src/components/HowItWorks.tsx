import { useEffect, useState } from 'react';
import { BADGE_PCT, TIERS } from '../lib/badges';
import { MAX_HABITS, META_STEP, URGE_MINUTES } from '../lib/config';
import { OTHER_NAME, VICTORY_PCT } from '../lib/team';
import { Icon } from './Icon';

/** Lo nuevo de esta versión (se muestra una vez después de actualizar). */
export const WHATS_NEW = {
  version: __APP_VERSION__,
  items: [
    '❄️ Racha congelada: si un día no es limpio, tu racha se congela en vez de perderse. Un día limpio la descongela; recién con 3 días seguidos sin día limpio se reinicia.',
    '🌴 Un día libre por semana: no cuenta para nada y tu racha no se pierde.',
    '🎯 Una meta de racha cada 3 días (3, 6, 9…), cada una con +3 ⭐ para Val Q.',
    '🌙 De 22:00 a 01:00, Hoy te pregunta «¿cómo vas?»: «Voy bien» o «Me cuesta» con tu plan en una línea. El SOS sigue a un toque.',
    '🗺️ En Análisis: el mapa del ciclo en cuadritos numerados y una guía corta para leerlo.',
  ],
};

const SEEN_KEY = 'bitacora.seen-version';

/** Todas las reglas, con tus números actuales. */
export function HowItWorks({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Cómo funciona">
      <button type="button" className="icon-btn overlay-close" aria-label="Cerrar" onClick={onClose}>
        <Icon name="x" />
      </button>
      <main className="help">
        <div className="eyebrow">Bitácora</div>
        <h1 className="title">Cómo funciona</h1>

        <section className="card">
          <div className="card-title">Tu día</div>
          <ul>
            <li>Cada noche marcas cada hábito: limpio o caída. Si caes, anota qué lo disparó: es información, no un fracaso.</li>
            <li>
              <b>Día limpio:</b> todos tus hábitos limpios (o un comodín).
            </li>
            <li>
              <b>Racha que perdona:</b> una caída suelta no rompe la racha, solo no suma. Dos días seguidos sin día limpio la reinician.
            </li>
            <li>
              Puedes tener hasta {MAX_HABITS} hábitos. Uno nuevo cuenta desde el día que lo agregas (desde mañana si hoy ya era un día limpio): no te quita la racha ni cambia tus
              días pasados.
            </li>
          </ul>
        </section>

        <section className="card">
          <div className="card-title">Lo que recuperas</div>
          <ul>
            <li>Cada día limpio de un hábito suma lo que le pusiste: horas que recuperaste o días (por ejemplo, de mente clara). Aquí no se cuenta dinero.</li>
            <li>Una caída no suma, pero tampoco te quita lo recuperado.</li>
          </ul>
        </section>

        <section className="card">
          <div className="card-title">Metas de racha y ⭐</div>
          <ul>
            <li>
              Tienes una meta cada {META_STEP} días de racha (3, 6, 9…), hasta el final del ciclo.
            </li>
            <li>
              Cada día limpio suma <b>1 ⭐</b> en {OTHER_NAME}, y cada meta que alcanza tu mejor racha suma <b>3 ⭐</b>. Allá eliges y reclamas tus premios y tu gran premio. Solo viaja
              el número, nunca tus hábitos.
            </li>
            <li>Los comodines que ganaste antes siguen en Hoy: cada uno salva un día malo para tu racha.</li>
          </ul>
        </section>

        <section className="card">
          <div className="card-title">Semana victoriosa</div>
          <ul>
            <li>
              Si el promedio de tu semana en Bitácora y en {OTHER_NAME} llega a <b>{VICTORY_PCT} %</b>, la semana es victoriosa.
            </li>
            <li>Las dos apps se pasan solo esos porcentajes y tus ⭐, nunca tus hábitos. Ponles el mismo inicio de ciclo.</li>
          </ul>
        </section>

        <section className="card">
          <div className="card-title">Insignias</div>
          <ul>
            <li>
              Cada bloque de 2 semanas con <b>{BADGE_PCT} % limpio</b> de promedio sube un nivel: {TIERS.join(', ')}.
            </li>
            <li>Si un bloque no sale, no pierdes lo que ya ganaste: vas por el siguiente. Las ves en Análisis.</li>
          </ul>
        </section>

        <section className="card">
          <div className="card-title">Botón SOS</div>
          <ul>
            <li>
              Cuando llegue el antojo, toca <b>«SOS»</b>: eliges qué lo disparó, ves tu plan («si pasa esto, hago esto»), tu racha y tu próxima meta, y respiras {URGE_MINUTES} minutos. El antojo
              sube, llega a su punto y baja. Al final dices cómo terminó, sin culpa: todo va a tu mapa de disparadores.
            </li>
          </ul>
        </section>

        <section className="card">
          <div className="card-title">Tus datos</div>
          <ul>
            <li>Se guardan cifrados solo en este teléfono y se abren con tu patrón o tu huella.</li>
            <li>
              <b>Haz un respaldo cada semana</b> (Ajustes → Respaldo). Si olvidas el patrón, nadie puede abrir tus datos.
            </li>
          </ul>
        </section>

        <button type="button" className="btn primary block" style={{ marginTop: 16 }} onClick={onClose}>
          Entendido
        </button>
      </main>
    </div>
  );
}

/** Aviso en Hoy: «Cómo funciona» la primera vez y «Novedades» después de cada actualización. */
export function WhatsNewBanner({ onOpen }: { onOpen: () => void }) {
  const [seen, setSeen] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SEEN_KEY);
    } catch {
      return WHATS_NEW.version;
    }
  });
  if (seen === WHATS_NEW.version) return null;
  const hide = () => {
    try {
      localStorage.setItem(SEEN_KEY, WHATS_NEW.version);
    } catch {
      /* nada */
    }
    setSeen(WHATS_NEW.version);
  };
  const first = seen === null;
  return (
    <div className="banner gold" role="region" aria-label={first ? 'Cómo funciona' : 'Novedades'}>
      <Icon name="sparkles" />
      <div className="txt">
        <b>{first ? '¿Cómo funciona Bitácora?' : 'Novedades'}</b>
        {first ? 'Todas las reglas en un minuto.' : WHATS_NEW.items.join(' ')}
      </div>
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          hide();
          onOpen();
        }}
      >
        Ver
      </button>
      <button type="button" className="icon-btn" aria-label="Cerrar aviso" onClick={hide}>
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}
