import type { ChestOutcome, Habit, Milestone } from './types';

export const APP_NAME = 'Bitácora';
export const CYCLE_LENGTH = 90;
/** Cada cuántos días de racha hay un escalón. */
export const STEP = 7;
/** El primer escalón llega antes (2.10): con rachas cortas, un logro cerca engancha más. Después, cada 7. */
export const FIRST_STEP = 3;
/** 2.13 (pedido de la persona): una meta de racha cada 3 días (3, 6, 9…). Las semanas siguen siendo de 7 (`STEP`). */
export const META_STEP = 3;
/** 2.13, racha congelada: con este número de días seguidos sin día limpio recién se reinicia (antes, 2). */
export const FREEZE_DAYS = 3;
/** 2.13: horas de riesgo (22:00 a 01:00). En esa franja Hoy pregunta «¿cómo vas?». */
export const RISK_FROM = 22;
export const RISK_TO = 1;
/** Ideas para moverte mientras pasa el antojo (genéricas: lo tuyo va en tus planes). */
export const MOVE_IDEAS = ['Toma un vaso de agua fría 💧', 'Sal a caminar 5 minutos 🚶', 'Escríbele a alguien 💬', 'Haz 10 sentadillas 🏋️'];
/** Hasta 10 hábitos (2.12; antes 6). */
export const MAX_HABITS = 10;
/** El máximo de las versiones hasta la 2.11: una de ellas en la tablet corta los demás al sincronizar (ver compat.ts). */
export const OLD_MAX_HABITS = 6;
export const MAX_TRIGGERS = 14;
export const AUTOLOCK_OPTIONS = [0, 1, 5] as const;
/** Minutos del temporizador de urgencia: el antojo pasa. */
export const URGE_MINUTES = 10;

export const DEFAULT_TRIGGERS = [
  'Noche con el celular',
  'Estrés',
  'Aburrimiento',
  'Cansancio',
  'Soledad',
  'Fiesta o reunión',
  'Amigos',
  'Ansiedad',
];

export type HabitTemplate = Omit<Habit, 'id'>;

export const NEW_HABIT: HabitTemplate = { name: '', q: '¿Día limpio?', ok: 'Limpio', fail: 'Caí', phrase: '' };

/** Sugerencias genéricas. Lo personal se carga desde un archivo o texto propio, nunca desde el código. */
export const HABIT_SUGGESTIONS: HabitTemplate[] = [
  { name: 'Procrastinación', q: '¿Empecé mi tarea principal sin posponerla?', ok: 'Cumplí', fail: 'Postergué', phrase: 'Dos minutos. Solo empiezo.' },
  { name: 'Cigarro', q: '¿Día sin fumar?', ok: 'Limpio', fail: 'Caí', phrase: 'No fumo.' },
  { name: 'Alcohol', q: '¿Día sin alcohol?', ok: 'Limpio', fail: 'Caí', phrase: 'Ya lo decidí antes de llegar.' },
  { name: 'Comer con pantallas', q: '¿Comí sin series ni videos?', ok: 'Sin pantalla', fail: 'Con pantalla', phrase: 'La serie es premio, no acompañante.', value: { kind: 'horas', amount: 1 } },
  { name: 'Redes sociales', q: '¿Usé redes solo en mi horario?', ok: 'Cumplí', fail: 'Me pasé', phrase: 'Primero lo importante.', value: { kind: 'horas', amount: 1 } },
  { name: 'Comida chatarra', q: '¿Día sin comida chatarra?', ok: 'Limpio', fail: 'Caí', phrase: 'Como para rendir.' },
  { name: 'Azúcar', q: '¿Día sin azúcar añadida?', ok: 'Limpio', fail: 'Caí', phrase: 'El antojo pasa en diez minutos.' },
  { name: 'Comer mucha sal', q: '¿Comí sin sal extra ni comida muy salada?', ok: 'Cumplí', fail: 'Me pasé', phrase: 'Mi presión vale más que el sabor.' },
  { name: 'Videojuegos', q: '¿Jugué solo en mi horario?', ok: 'Cumplí', fail: 'Me pasé', phrase: 'Juego cuando terminé, no para no empezar.', value: { kind: 'horas', amount: 1 } },
];

/** Escalones con premio por defecto (se cambian en la app o con tu archivo de configuración). */
export const DEFAULT_MILESTONES: Milestone[] = [
  { day: 7, name: 'Tu comida favorita', price: 100 },
  { day: 14, name: 'Una salida rica', price: 120 },
  { day: 28, name: 'Un viaje corto', price: 200 },
  { day: 56, name: 'Algo grande para ti', price: 400 },
];

export const CHEST_LABEL: Record<ChestOutcome, string> = {
  // Cofres viejos (de cuando había dinero): se muestran como sorpresa.
  bs20: 'Una sorpresa',
  bs50: 'Una sorpresa',
  wildcard: 'Un comodín',
  series: 'Una noche de series (sin comer frente a la pantalla)',
};
