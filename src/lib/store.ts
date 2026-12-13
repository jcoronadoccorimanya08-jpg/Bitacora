/**
 * Estado de Bitácora + bloqueo con patrón y huella.
 * Mientras la app está abierta, la llave de los datos vive solo en memoria. Cada cambio se cifra y se guarda al instante.
 */
import { useSyncExternalStore } from 'react';
import { biometricSupport, prfWithBiometric, registerBiometric } from './biometric';
import { APP_NAME, CYCLE_LENGTH, DEFAULT_MILESTONES, DEFAULT_TRIGGERS, MAX_HABITS, NEW_HABIT, type HabitTemplate } from './config';
import {
  KDF_ITERATIONS,
  decryptBytes,
  decryptJSON,
  deriveKey,
  encryptBytes,
  encryptJSON,
  fromB64,
  importDataKey,
  keyFromPrf,
  newDataKey,
  randomBytes,
  toB64,
} from './crypto';
import { todayISO, type ISODate } from './dates';
import { sinceForNew } from './engine';
import { summarizeCycle } from './history';
import { sanitizeState, slugId } from './sanitize';
import type { Accent, AppState, DayRecord, GrandPrize, Habit, HabitValue, Mark, Milestone, Settings, TextSize } from './types';
import { deleteVault, readVault, removeLegacyVault, requestPersistence, writeVault, type LockRecord, type VaultRecord } from './vault';

export type Phase = 'loading' | 'setup' | 'locked' | 'unlocked';

interface Snapshot {
  phase: Phase;
  state: AppState | null;
  hasBio: boolean;
  /** Modo prueba: una copia en memoria con fecha simulada. Nunca se guarda. */
  test: { date: ISODate } | null;
}

let snap: Snapshot = { phase: 'loading', state: null, hasBio: false, test: null };
/** Tus datos reales mientras estás en modo prueba (lo que se ve es una copia). */
let real: AppState | null = null;

/** El estado que se guarda: el real, aunque estés en modo prueba. */
function realState(): AppState | null {
  return snap.test ? real : snap.state;
}
let dkRaw: Uint8Array<ArrayBuffer> | null = null;
let dataKey: CryptoKey | null = null;
let lockRec: LockRecord | null = null;
let writing: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const errorListeners = new Set<(m: string) => void>();

function emit() {
  for (const l of listeners) l();
}
function set(next: Partial<Snapshot>) {
  snap = { ...snap, ...next };
  emit();
}

export function useStore(): Snapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snap,
    () => snap,
  );
}

export function getState(): AppState | null {
  return snap.state;
}

export function onSaveError(cb: (m: string) => void): () => void {
  errorListeners.add(cb);
  return () => errorListeners.delete(cb);
}

function persist(): Promise<void> {
  writing = writing.then(async () => {
    const st = realState();
    if (!dataKey || !st || !lockRec) return;
    try {
      await writeVault({ v: 2, savedAt: Date.now(), lock: lockRec, data: await encryptJSON(dataKey, st) });
    } catch {
      for (const l of errorListeners) l('No se pudo guardar. Revisa el espacio del teléfono.');
    }
  });
  return writing;
}

export function flush(): Promise<void> {
  return writing;
}

const commitListeners = new Set<(s: AppState, remote: boolean) => void>();
let applyingRemote = false;

/** Avisa cada vez que se guarda algo de verdad (no en modo prueba). remote: vino de la nube. */
export function onCommit(cb: (s: AppState, remote: boolean) => void): () => void {
  commitListeners.add(cb);
  return () => commitListeners.delete(cb);
}

function commit(next: AppState) {
  set({ state: next });
  if (!snap.test) {
    void persist();
    for (const l of commitListeners) l(next, applyingRemote);
  }
}

/** Lo que llegó de tu otro dispositivo: se guarda aquí sin volver a subirlo. */
export function applyRemoteState(next: AppState) {
  if (snap.phase !== 'unlocked' || snap.test) return;
  applyingRemote = true;
  try {
    commit(next);
  } finally {
    applyingRemote = false;
  }
}

/** El estado real (null si está bloqueada o en modo prueba). */
export function realStateForSync(): AppState | null {
  return snap.phase === 'unlocked' && !snap.test ? snap.state : null;
}

/** Guarda (o quita) tu código de sincronización dentro de tus datos cifrados. */
export function setSyncCode(code: string | undefined) {
  if (!snap.state || snap.test) return;
  const settings = { ...snap.state.settings };
  if (code) settings.syncCode = code;
  else delete settings.syncCode;
  commit({ ...snap.state, settings });
}

// ---------- Modo prueba ----------

/** Entra al modo prueba con una copia de tus datos y la fecha dada. Lo que marques no se guarda. */
export function enterTest(date: ISODate) {
  if (snap.phase !== 'unlocked' || !snap.state || snap.test) return;
  real = snap.state;
  set({ state: structuredClone(real), test: { date } });
}

export function setTestDate(date: ISODate) {
  if (snap.test) set({ test: { date } });
}

/** Sale del modo prueba: vuelven tus datos reales, intactos. */
export function exitTest() {
  if (!snap.test) return;
  const back = real;
  real = null;
  set({ state: back, test: null });
}

// ---------- Bóveda ----------

export async function initStore(): Promise<void> {
  removeLegacyVault();
  const v = await readVault();
  lockRec = v?.lock ?? null;
  set({ phase: v ? 'locked' : 'setup', state: null, hasBio: Boolean(v?.lock.bio) });
}

async function patternLock(pattern: string, raw: Uint8Array<ArrayBuffer>) {
  const salt = randomBytes(16);
  const kek = await deriveKey(pattern, salt, KDF_ITERATIONS);
  return { iter: KDF_ITERATIONS, salt: toB64(salt), wrapped: await encryptBytes(kek, raw) };
}

async function openWith(raw: Uint8Array<ArrayBuffer>, record: Pick<VaultRecord, 'data'>): Promise<AppState | null> {
  const key = await importDataKey(raw);
  const state = sanitizeState(await decryptJSON(key, record.data));
  if (!state) return null;
  dkRaw = raw;
  dataKey = key;
  return state;
}

async function unwrapWithPattern(lock: LockRecord, pattern: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    return await decryptBytes(await deriveKey(pattern, fromB64(lock.pattern.salt), lock.pattern.iter), lock.pattern.wrapped);
  } catch {
    return null;
  }
}

export async function createVault(pattern: string, state: AppState): Promise<void> {
  const raw = newDataKey();
  dkRaw = raw;
  dataKey = await importDataKey(raw);
  lockRec = { pattern: await patternLock(pattern, raw) };
  set({ phase: 'unlocked', state, hasBio: false });
  await persist();
  void requestPersistence();
}

export async function unlockWithPattern(pattern: string): Promise<boolean> {
  const v = await readVault();
  if (!v) {
    set({ phase: 'setup' });
    return false;
  }
  const raw = await unwrapWithPattern(v.lock, pattern);
  if (!raw) return false;
  const state = await openWith(raw, v);
  if (!state) return false;
  lockRec = v.lock;
  set({ phase: 'unlocked', state, hasBio: Boolean(v.lock.bio) });
  return true;
}

export async function unlockWithBiometric(): Promise<'ok' | 'fail' | 'unavailable'> {
  const v = await readVault();
  const bio = v?.lock.bio;
  if (!v || !bio) return 'unavailable';
  try {
    const prf = await prfWithBiometric(bio.credId, bio.prfSalt);
    const state = await openWith(await decryptBytes(await keyFromPrf(prf), bio.wrapped), v);
    if (!state) return 'fail';
    lockRec = v.lock;
    set({ phase: 'unlocked', state, hasBio: true });
    return 'ok';
  } catch {
    return 'fail';
  }
}

export async function verifyPattern(pattern: string): Promise<boolean> {
  const v = await readVault();
  return Boolean(v && (await unwrapWithPattern(v.lock, pattern)));
}

export async function changePattern(pattern: string): Promise<void> {
  if (!dkRaw || !lockRec) return;
  await writing;
  lockRec = { ...lockRec, pattern: await patternLock(pattern, dkRaw) };
  await persist();
}

export { biometricSupport };

export async function enableBiometric(): Promise<void> {
  if (!dkRaw || !lockRec) throw new Error('LOCKED');
  const reg = await registerBiometric(APP_NAME);
  const wrapped = await encryptBytes(await keyFromPrf(reg.prfOutput), dkRaw);
  lockRec = { ...lockRec, bio: { credId: reg.credId, prfSalt: reg.prfSalt, wrapped } };
  set({ hasBio: true });
  await persist();
}

export async function disableBiometric(): Promise<void> {
  if (!lockRec) return;
  const { bio: _bio, ...rest } = lockRec;
  void _bio;
  lockRec = rest;
  set({ hasBio: false });
  await persist();
}

export function lock() {
  if (snap.phase !== 'unlocked') return;
  dkRaw = null;
  dataKey = null;
  real = null;
  set({ phase: 'locked', state: null, test: null });
}

export async function wipeAll(): Promise<void> {
  await writing;
  dkRaw = null;
  dataKey = null;
  lockRec = null;
  await deleteVault();
  real = null;
  set({ phase: 'setup', state: null, hasBio: false, test: null });
}

// ---------- Respaldo ----------

export async function currentBackup(): Promise<Omit<VaultRecord, 'savedAt'> | null> {
  const st = realState();
  if (!dataKey || !lockRec || !st) return null;
  await writing;
  return { v: 2, lock: { pattern: lockRec.pattern }, data: await encryptJSON(dataKey, st) };
}

export async function openBackup(record: Pick<VaultRecord, 'lock' | 'data'>, pattern: string): Promise<AppState | null> {
  const raw = await unwrapWithPattern(record.lock, pattern);
  if (!raw) return null;
  try {
    return sanitizeState(await decryptJSON(await importDataKey(raw), record.data));
  } catch {
    return null;
  }
}

export function replaceState(next: AppState) {
  // Recuperar un respaldo no apaga la sincronización: tu código se queda (y lo recuperado se sube).
  const code = snap.state?.settings.syncCode;
  const settings = { ...next.settings };
  if (code) settings.syncCode = code;
  else delete settings.syncCode;
  commit({ ...next, settings });
}

// ---------- Estado inicial ----------

export interface InitialOptions {
  startDate: ISODate;
  habits: Habit[];
  triggers?: string[];
  milestones?: Milestone[];
  grand?: GrandPrize | null;
  partyBonus?: number;
}

export function initialState(o: InitialOptions): AppState {
  const settings: Settings = {
    startDate: o.startDate,
    cycleLength: CYCLE_LENGTH,
    habits: o.habits,
    triggers: o.triggers?.length ? o.triggers : [...DEFAULT_TRIGGERS],
    milestones: o.milestones?.length ? o.milestones : structuredClone(DEFAULT_MILESTONES),
    grand: o.grand ?? null,
    partyBonus: o.partyBonus ?? 0,
    theme: 'system',
    autoLockMinutes: 1,
    createdAt: new Date().toISOString(),
  };
  return { schema: 2, settings, days: {}, claims: {}, chests: {}, urges: 0 };
}

// ---------- Acciones ----------

function update(fn: (s: AppState) => AppState) {
  if (!snap.state) return;
  commit(fn(snap.state));
}
/** Hoy (en modo prueba, la fecha simulada). */
function nowDay(): ISODate {
  return snap.test?.date ?? todayISO();
}
function updateSettings(fn: (s: Settings) => Settings) {
  update((st) => ({ ...st, settings: fn(st.settings) }));
}
/** Guarda el resumen del ciclo que termina en el historial. */
function archive(st: AppState): AppState {
  const sum = summarizeCycle(st, todayISO());
  return sum ? { ...st, history: [...(st.history ?? []), sum] } : st;
}

function dayOf(st: AppState, date: ISODate): DayRecord {
  return st.days[date] ?? { states: {}, triggers: {} };
}

export const actions = {
  mark(date: ISODate, habitId: string, value: Mark) {
    update((st) => {
      const prev = dayOf(st, date);
      const states = { ...prev.states };
      const triggers = { ...prev.triggers };
      if (states[habitId] === value) {
        delete states[habitId];
        delete triggers[habitId];
      } else {
        states[habitId] = value;
        if (value === 'ok') delete triggers[habitId];
      }
      return { ...st, days: { ...st.days, [date]: { ...prev, states, triggers, updatedAt: new Date().toISOString() } } };
    });
  },

  toggleTrigger(date: ISODate, habitId: string, trigger: string) {
    update((st) => {
      const prev = dayOf(st, date);
      const list = prev.triggers[habitId] ?? [];
      const next = list.includes(trigger) ? list.filter((t) => t !== trigger) : [...list, trigger];
      const triggers = { ...prev.triggers, [habitId]: next };
      if (!next.length) delete triggers[habitId];
      return { ...st, days: { ...st.days, [date]: { ...prev, triggers, updatedAt: new Date().toISOString() } } };
    });
  },

  toggleParty(date: ISODate) {
    update((st) => {
      const prev = dayOf(st, date);
      const next = { ...prev, updatedAt: new Date().toISOString() };
      if (prev.party) delete next.party;
      else next.party = true;
      return { ...st, days: { ...st.days, [date]: next } };
    });
  },

  useWildcard(date: ISODate) {
    update((st) => ({ ...st, days: { ...st.days, [date]: { ...dayOf(st, date), wildcard: true, updatedAt: new Date().toISOString() } } }));
  },

  removeWildcard(date: ISODate) {
    update((st) => {
      const prev = st.days[date];
      if (!prev) return st;
      const { wildcard: _w, ...rest } = prev;
      void _w;
      return { ...st, days: { ...st.days, [date]: rest } };
    });
  },

  /** 2.13: día libre (1 por semana del ciclo). Al quitarlo queda en false para que la sincronización no lo reviva. */
  setFree(date: ISODate, on: boolean) {
    update((st) => ({ ...st, days: { ...st.days, [date]: { ...dayOf(st, date), free: on, updatedAt: new Date().toISOString() } } }));
  },

  /** 2.13: «¿cómo vas?» en las horas de riesgo. «Me cuesta» guarda tu plan de una línea (si escribiste uno). */
  riskCheck(date: ISODate, ok: boolean, plan?: string) {
    update((st) => {
      const p = plan?.trim().slice(0, 140);
      const risk = { at: new Date().toISOString(), ok, ...(p ? { plan: p } : {}) };
      return { ...st, days: { ...st.days, [date]: { ...dayOf(st, date), risk, updatedAt: new Date().toISOString() } } };
    });
  },

  /** SOS: lo pasaste (suma un antojo vencido) o caíste (sin culpa). Queda en el mapa de disparadores. */
  urgeDone(trigger?: string, ok = true) {
    update((st) => ({
      ...st,
      urges: st.urges + (ok ? 1 : 0),
      urgeLog: [...(st.urgeLog ?? []), { at: new Date().toISOString(), ok, ...(trigger ? { trigger } : {}) }].slice(-300),
    }));
  },

  /** «¿Qué pasó?» al caer (vacío lo quita). */
  setNote(date: ISODate, habitId: string, text: string) {
    update((st) => {
      const prev = dayOf(st, date);
      const notes = { ...(prev.notes ?? {}) };
      const t = text.trim().slice(0, 500);
      if (t) notes[habitId] = t;
      else delete notes[habitId];
      return { ...st, days: { ...st.days, [date]: { ...prev, notes, updatedAt: new Date().toISOString() } } };
    });
  },

  /** Tu plan «si pasa X, hago Y» para un disparador (vacío lo quita). */
  setPlan(trigger: string, text: string) {
    updateSettings((s) => {
      const plans = { ...(s.plans ?? {}) };
      const t = text.trim().slice(0, 200);
      if (t) plans[trigger] = t;
      else delete plans[trigger];
      return { ...s, plans };
    });
  },

  setStartDate(startDate: ISODate) {
    updateSettings((s) => ({ ...s, startDate }));
  },

  restartCycle(startDate: ISODate) {
    // En un ciclo nuevo todos tus hábitos cuentan desde el primer día.
    const habits = (list: Habit[]) =>
      list.map((h) => {
        const { since: _since, ...rest } = h;
        void _since;
        return rest;
      });
    update((st) => ({ ...archive(st), settings: { ...st.settings, startDate, habits: habits(st.settings.habits) }, claims: {}, chests: {} }));
  },

  setTheme(theme: Settings['theme']) {
    updateSettings((s) => ({ ...s, theme }));
  },

  setAccent(accent: Accent) {
    updateSettings((s) => {
      const next = { ...s };
      if (accent === 'verde') delete next.accent;
      else next.accent = accent;
      return next;
    });
  },

  setTextSize(size: TextSize) {
    updateSettings((s) => {
      const next = { ...s };
      if (size === 'normal') delete next.textSize;
      else next.textSize = size;
      return next;
    });
  },

  setAutoLock(minutes: number) {
    updateSettings((s) => ({ ...s, autoLockMinutes: minutes }));
  },

  setPartyBonus(bs: number) {
    updateSettings((s) => ({ ...s, partyBonus: Math.max(0, Math.round(bs)) }));
  },

  updateHabit(id: string, patch: Partial<Omit<Habit, 'id' | 'value'>>) {
    updateSettings((s) => ({ ...s, habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) }));
  },

  setHabitValue(id: string, value: HabitValue | null) {
    updateSettings((s) => ({
      ...s,
      habits: s.habits.map((h) => {
        if (h.id !== id) return h;
        const next = { ...h };
        if (value) next.value = value;
        else delete next.value;
        return next;
      }),
    }));
  },

  /**
   * Agrega un hábito (hasta MAX_HABITS). Con el ciclo en marcha cuenta desde hoy (o desde mañana si hoy ya está
   * limpio): tus días pasados y tu racha no cambian (2.12).
   */
  addHabit(name: string) {
    const clean = name.trim().slice(0, 60);
    if (!clean) return;
    update((st) => {
      const s = st.settings;
      if (s.habits.length >= MAX_HABITS) return st;
      const since = sinceForNew(s, st.days, nowDay());
      const h: Habit = { ...NEW_HABIT, id: slugId(clean, new Set(s.habits.map((x) => x.id))), name: clean, ...(since ? { since } : {}) };
      return { ...st, settings: { ...s, habits: [...s.habits, h] } };
    });
  },

  /** Agrega una sugerencia con su pregunta, botones y frase (un toque en Ajustes). Cuenta desde hoy, como addHabit. */
  addHabitTemplate(t: HabitTemplate) {
    update((st) => {
      const s = st.settings;
      if (s.habits.length >= MAX_HABITS || s.habits.some((h) => h.name.toLowerCase() === t.name.toLowerCase())) return st;
      const since = sinceForNew(s, st.days, nowDay());
      const h: Habit = { ...structuredClone(t), id: slugId(t.name, new Set(s.habits.map((x) => x.id))), ...(since ? { since } : {}) };
      return { ...st, settings: { ...s, habits: [...s.habits, h] } };
    });
  },

  moveHabit(id: string, dir: -1 | 1) {
    updateSettings((s) => {
      const i = s.habits.findIndex((h) => h.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= s.habits.length) return s;
      const habits = [...s.habits];
      [habits[i], habits[j]] = [habits[j]!, habits[i]!];
      return { ...s, habits };
    });
  },

  addTrigger(t: string) {
    const clean = t.trim().slice(0, 40);
    if (!clean) return;
    updateSettings((s) => (s.triggers.includes(clean) ? s : { ...s, triggers: [...s.triggers, clean] }));
  },

  removeTrigger(t: string) {
    updateSettings((s) => ({ ...s, triggers: s.triggers.filter((x) => x !== t) }));
  },

  /** Aplica un archivo de configuración: hábitos, disparadores y premios. El historial se conserva. */
  applyConfig(c: { habits: Habit[]; triggers: string[]; milestones: Milestone[]; grand: GrandPrize | null; partyBonus: number }) {
    if (!c.habits.length) return;
    updateSettings((s) => ({
      ...s,
      habits: c.habits.slice(0, MAX_HABITS),
      triggers: c.triggers,
      milestones: c.milestones.length ? c.milestones : s.milestones,
      grand: c.grand ?? s.grand,
      partyBonus: c.partyBonus || s.partyBonus,
    }));
  },

  markBackup() {
    updateSettings((s) => ({ ...s, lastBackupAt: new Date().toISOString() }));
  },
};
