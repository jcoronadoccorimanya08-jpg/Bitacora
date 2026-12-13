import type { ISODate } from './dates';

export type Mark = 'ok' | 'fail';

/** Lo que ganas por cada día limpio de un hábito: plata (Bs), tiempo (horas) o días (por ejemplo, «mente clara»). */
export interface HabitValue {
  kind: 'bs' | 'horas' | 'dias';
  amount: number;
  /** Etiqueta para los días, por ejemplo «Mente clara». */
  label?: string;
}

export interface Habit {
  /** Identificador estable: el historial se guarda con este id aunque cambie el nombre. */
  id: string;
  name: string;
  q: string;
  ok: string;
  fail: string;
  phrase: string;
  value?: HabitValue;
  /**
   * 2.12: agregado con el ciclo en marcha, cuenta desde esta fecha. Los días de antes no cambian (no rompe tu racha).
   * Sin este campo, cuenta desde el inicio del ciclo.
   */
  since?: ISODate;
}

/** Premio de un escalón de la racha (día 7, 14, …). */
export interface Milestone {
  day: number;
  name: string;
  price: number;
}

/** Tu gran premio, el que ves todos los días arriba. */
export interface GrandPrize {
  name: string;
  price?: number;
  date?: ISODate;
  /** Semanas victoriosas (con Val Q) necesarias para reclamarlo; sin este campo, no hay condición. */
  weeks?: number;
}

export type Theme = 'system' | 'dark' | 'light' | 'black';
export type Accent = 'verde' | 'violeta' | 'lima' | 'rosa';
export type TextSize = 'normal' | 'grande';

export interface Settings {
  startDate: ISODate;
  cycleLength: number;
  habits: Habit[];
  triggers: string[];
  milestones: Milestone[];
  grand: GrandPrize | null;
  /** Bs que sumas cuando tocas «Dije no a una fiesta» (0 = botón oculto). */
  partyBonus: number;
  theme: Theme;
  /** Opcionales: los estados guardados antes no los tienen (verde y normal). */
  accent?: Accent;
  textSize?: TextSize;
  /** Código de sincronización celular ↔ tablet (solo dentro de tus datos cifrados). */
  syncCode?: string;
  autoLockMinutes: number;
  createdAt: string;
  /** Tus planes «si pasa X, hago Y», por disparador (2.10). Se escriben en el teléfono. */
  plans?: Record<string, string>;
  lastBackupAt?: string;
}

/** Ánimo del día: 1 = muy mal … 5 = muy bien. */
export type Mood = 1 | 2 | 3 | 4 | 5;

export interface DayRecord {
  states: Record<string, Mark>;
  triggers: Record<string, string[]>;
  /** Dijiste no a una fiesta ese día. */
  party?: boolean;
  /** Día salvado con un comodín: cuenta como limpio para la racha. */
  wildcard?: boolean;
  /** Ánimo del día (hasta la 2.11; desde la 2.12 el ánimo vive solo en Val Q). Se guarda para no perder nada. */
  mood?: Mood;
  /** «¿Qué pasó?» al caer, por hábito (2.10). Solo dentro de tus datos cifrados. */
  notes?: Record<string, string>;
  /** 2.13: día libre (1 por semana del ciclo): no cuenta para nada y la racha se lo salta. */
  free?: boolean;
  /** 2.13: «¿cómo vas?» en las horas de riesgo (22:00 a 01:00): la última respuesta y tu plan de una línea. */
  risk?: RiskCheck;
  updatedAt?: string;
}

/** Cómo ibas en las horas de riesgo (2.13). Solo dentro de tus datos cifrados. */
export interface RiskCheck {
  at: string;
  ok: boolean;
  /** Tu plan de una línea si te estaba costando. */
  plan?: string;
}

/** Un uso del botón SOS (2.10): cuándo, qué lo disparó y cómo terminó. */
export interface UrgeEntry {
  at: string;
  trigger?: string;
  /** true: lo pasaste; false: caíste (sin culpa: es información). */
  ok: boolean;
}

export type ChestOutcome = 'bs20' | 'bs50' | 'wildcard' | 'series';

export interface Chest {
  outcome: ChestOutcome;
  openedAt: string;
}

/** Resumen de un ciclo terminado (se guarda al empezar uno nuevo). */
export interface CycleSummary {
  start: ISODate;
  end: ISODate;
  days: number;
  cleanDays: number;
  bestStreak: number;
  savedBs: number;
  horas: number;
  badges: number;
  prizes: number;
  urges: number;
  archivedAt: string;
}

export interface AppState {
  schema: 2;
  settings: Settings;
  days: Record<ISODate, DayRecord>;
  /** Premios reclamados, por día del escalón ('7', '14', …). */
  claims: Record<string, { claimedAt: string; price: number }>;
  /** Cofres abiertos, por clave ('35', '84a', '84b', …). */
  chests: Record<string, Chest>;
  /** Antojos superados con el botón de urgencia. */
  urges: number;
  /** Cada uso del SOS, para el mapa de disparadores (2.10; los últimos 300). */
  urgeLog?: UrgeEntry[];
  /** Opcional: ciclos anteriores (los estados guardados antes no lo tienen). */
  history?: CycleSummary[];
}
