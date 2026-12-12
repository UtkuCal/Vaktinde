import type { UserPlan } from '../engine/types';
import { validateUserPlan } from './shareLink';

export const STORAGE_KEY = 'vaktinde:plan:v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface StoredPlanEnvelope {
  version: 1;
  savedAt: string;
  plan: UserPlan;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Gizli sekme veya kısıtlı ortamda localStorage erişimi hata verebilir
  }
  return null;
}

/** Kullanıcının planını tarayıcı localStorage alanına güvenli biçimde kaydeder */
export function savePlanToStorage(plan: UserPlan, storage?: StorageLike): boolean {
  const target = storage ?? getDefaultStorage();
  if (!target) return false;

  const validated = validateUserPlan(plan);
  if (!validated) return false;

  const envelope: StoredPlanEnvelope = {
    version: 1,
    savedAt: new Date().toISOString(),
    plan: validated,
  };

  try {
    target.setItem(STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    // Depolama kotası dolmuş veya yazma engellenmiş olabilir
    return false;
  }
}

/** localStorage içinden kayıtlı ve geçerli planı okur; bozuksa null döner */
export function loadPlanFromStorage(storage?: StorageLike): UserPlan | null {
  const target = storage ?? getDefaultStorage();
  if (!target) return null;

  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'version' in parsed &&
      (parsed as { version: unknown }).version === 1 &&
      'plan' in parsed
    ) {
      return validateUserPlan((parsed as { plan: unknown }).plan);
    }

    // Geriye dönük uyumluluk: doğrudan UserPlan saklanmışsa yine doğrula
    return validateUserPlan(parsed);
  } catch {
    return null;
  }
}

/** Kayıtlı yerel planı temizler */
export function clearPlanFromStorage(storage?: StorageLike): boolean {
  const target = storage ?? getDefaultStorage();
  if (!target) return false;

  try {
    target.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
