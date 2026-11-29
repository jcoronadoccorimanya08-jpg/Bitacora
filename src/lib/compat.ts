/**
 * Versiones viejas en tu otro dispositivo. Si la tablet todavía tiene la 2.9, al sincronizar manda tus datos sin
 * lo nuevo de la 2.10 (lo que escribiste al caer, tus planes y el registro del SOS). Antes de usar lo que llega,
 * se recupera eso de lo que ya había aquí: nada se pierde. Por eso la 2.10 nunca borra esos campos.
 */
import type { AppState, DayRecord } from './types';

export function keepNewFields(remote: AppState, local: AppState | null | undefined): AppState {
  if (!local) return remote;
  let touched = false;
  const days: Record<string, DayRecord> = { ...remote.days };
  for (const [d, rec] of Object.entries(remote.days)) {
    const mine = local.days[d];
    if (!rec.notes && mine?.notes) {
      days[d] = { ...rec, notes: mine.notes };
      touched = true;
    }
  }
  const settings = { ...remote.settings };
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
