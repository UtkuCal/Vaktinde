import type {
  CustomSeparation,
  MealRule,
  Medication,
  MedicationCategory,
  MedicationTag,
  Routine,
  TimePreference,
  UserPlan,
} from '../engine/types';

export const SHARE_HASH_PREFIX = '#plan=';
const PAYLOAD_VERSION = 1;

interface EncodedPlanPayload {
  v: number;
  r: Routine;
  m: Medication[];
}

const VALID_CATEGORIES = new Set<MedicationCategory>([
  'vitamin_mineral',
  'tiroid_sabah',
  'mide_sindirim',
  'antibiyotik',
  'agri_alerji',
  'kronik',
  'ozel',
]);

const VALID_MEAL_RULES = new Set<MealRule>(['empty', 'before_meal', 'with_food', 'any']);

const VALID_WINDOWS = new Set<TimePreference>([
  'before_breakfast',
  'morning',
  'midday',
  'evening',
  'bedtime',
  'any',
]);

const VALID_TAGS = new Set<MedicationTag>([
  'iron',
  'calcium',
  'magnesium',
  'zinc',
  'vitamin_c',
  'vitamin_d',
  'omega3',
  'thyroid',
  'bisphosphonate',
  'ppi',
  'antacid',
  'antibiotic',
  'antibiotic_chelation',
  'probiotic',
  'nsaid',
  'statin',
  'blood_thinner',
  'caffeine_sensitive',
  'sedating',
  'stimulating',
  'custom',
]);

const TIME_STRING_REGEX = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidTimeString(value: unknown): value is string {
  return typeof value === 'string' && TIME_STRING_REGEX.test(value.trim());
}

function isValidNullableTime(value: unknown): value is string | null {
  return value === null || isValidTimeString(value);
}

function sanitizeCustomSeparations(raw: unknown): CustomSeparation[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) return undefined;

  const valid: CustomSeparation[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.targetMedicationId !== 'string' || !item.targetMedicationId.trim()) continue;
    if (typeof item.minHours !== 'number' || !Number.isFinite(item.minHours) || item.minHours <= 0) {
      continue;
    }
    valid.push({
      targetMedicationId: item.targetMedicationId,
      minHours: item.minHours,
      reason: typeof item.reason === 'string' ? item.reason : undefined,
    });
  }

  return valid.length > 0 ? valid : undefined;
}

/** Dışarıdan (URL hash veya localStorage) gelen UserPlan verisini çalışma zamanında doğrular */
export function validateUserPlan(data: unknown): UserPlan | null {
  if (!isRecord(data)) return null;
  if (!isRecord(data.routine) || !Array.isArray(data.medications)) return null;

  const rawRoutine = data.routine;
  if (!isValidTimeString(rawRoutine.wakeTime) || !isValidTimeString(rawRoutine.sleepTime)) {
    return null;
  }
  if (!isRecord(rawRoutine.meals)) return null;
  if (
    !isValidNullableTime(rawRoutine.meals.breakfast) ||
    !isValidNullableTime(rawRoutine.meals.lunch) ||
    !isValidNullableTime(rawRoutine.meals.dinner)
  ) {
    return null;
  }
  if (!Array.isArray(rawRoutine.caffeineTimes)) return null;

  const caffeineTimes: string[] = [];
  for (const t of rawRoutine.caffeineTimes) {
    if (!isValidTimeString(t)) return null;
    caffeineTimes.push(t.trim());
  }

  const routine: Routine = {
    wakeTime: rawRoutine.wakeTime.trim(),
    sleepTime: rawRoutine.sleepTime.trim(),
    meals: {
      breakfast: rawRoutine.meals.breakfast ? rawRoutine.meals.breakfast.trim() : null,
      lunch: rawRoutine.meals.lunch ? rawRoutine.meals.lunch.trim() : null,
      dinner: rawRoutine.meals.dinner ? rawRoutine.meals.dinner.trim() : null,
    },
    caffeineTimes,
  };

  const medications: Medication[] = [];
  for (const rawMed of data.medications) {
    if (!isRecord(rawMed)) return null;
    if (typeof rawMed.id !== 'string' || !rawMed.id.trim()) return null;
    if (typeof rawMed.name !== 'string' || !rawMed.name.trim()) return null;
    if (typeof rawMed.category !== 'string' || !VALID_CATEGORIES.has(rawMed.category as MedicationCategory)) {
      return null;
    }
    if (
      rawMed.dosesPerDay !== 1 &&
      rawMed.dosesPerDay !== 2 &&
      rawMed.dosesPerDay !== 3 &&
      rawMed.dosesPerDay !== 4
    ) {
      return null;
    }
    if (typeof rawMed.mealRule !== 'string' || !VALID_MEAL_RULES.has(rawMed.mealRule as MealRule)) {
      return null;
    }
    if (
      typeof rawMed.preferredWindow !== 'string' ||
      !VALID_WINDOWS.has(rawMed.preferredWindow as TimePreference)
    ) {
      return null;
    }
    if (
      typeof rawMed.avoidCaffeineHours !== 'number' ||
      !Number.isFinite(rawMed.avoidCaffeineHours) ||
      rawMed.avoidCaffeineHours < 0
    ) {
      return null;
    }
    if (!Array.isArray(rawMed.tags)) return null;

    const tags = rawMed.tags.filter(
      (tag): tag is MedicationTag =>
        typeof tag === 'string' && VALID_TAGS.has(tag as MedicationTag),
    );

    const minIntervalHours =
      typeof rawMed.minIntervalHours === 'number' &&
      Number.isFinite(rawMed.minIntervalHours) &&
      rawMed.minIntervalHours > 0
        ? rawMed.minIntervalHours
        : undefined;

    medications.push({
      id: rawMed.id,
      name: rawMed.name.trim(),
      dosage: typeof rawMed.dosage === 'string' ? rawMed.dosage : undefined,
      catalogId: typeof rawMed.catalogId === 'string' ? rawMed.catalogId : undefined,
      category: rawMed.category as MedicationCategory,
      dosesPerDay: rawMed.dosesPerDay,
      minIntervalHours,
      mealRule: rawMed.mealRule as MealRule,
      preferredWindow: rawMed.preferredWindow as TimePreference,
      avoidCaffeineHours: rawMed.avoidCaffeineHours,
      tags,
      customSeparations: sanitizeCustomSeparations(rawMed.customSeparations),
      notes: typeof rawMed.notes === 'string' ? rawMed.notes : undefined,
    });
  }

  return { routine, medications };
}

function encodeUtf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64UrlToUtf8(encoded: string): string | null {
  if (!encoded || !/^[A-Za-z0-9\-_]+$/.test(encoded)) {
    return null;
  }

  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padding = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padding);

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Plan verisini sunucuya göndermeden URL hash (#plan=...) biçimine kodlar */
export function encodePlanToHash(plan: UserPlan): string {
  const payload: EncodedPlanPayload = {
    v: PAYLOAD_VERSION,
    r: plan.routine,
    m: plan.medications,
  };
  const json = JSON.stringify(payload);
  return `${SHARE_HASH_PREFIX}${encodeUtf8ToBase64Url(json)}`;
}

/** #plan=... içeren bir hash veya tam URL'den doğrulanmış UserPlan çözer */
export function decodePlanFromHash(hashOrUrl: string): UserPlan | null {
  if (!hashOrUrl) return null;

  const markerIndex = hashOrUrl.indexOf(SHARE_HASH_PREFIX);
  let token: string;
  if (markerIndex !== -1) {
    token = hashOrUrl.slice(markerIndex + SHARE_HASH_PREFIX.length);
  } else if (hashOrUrl.startsWith('plan=')) {
    token = hashOrUrl.slice('plan='.length);
  } else {
    return null;
  }

  const decodedJson = decodeBase64UrlToUtf8(token.trim());
  if (!decodedJson) return null;

  try {
    const parsed: unknown = JSON.parse(decodedJson);
    if (!isRecord(parsed) || parsed.v !== PAYLOAD_VERSION) {
      return null;
    }
    return validateUserPlan({
      routine: parsed.r,
      medications: parsed.m,
    });
  } catch {
    return null;
  }
}

/** Paylaşılabilir tam URL üretir (mevcut hash varsa yenisiyle değiştirir) */
export function buildShareUrl(plan: UserPlan, baseUrl?: string): string {
  const rawBase =
    baseUrl ??
    (typeof window !== 'undefined' ? window.location.href : 'https://vaktinde.local/');
  const cleanBase = rawBase.split('#')[0];
  return `${cleanBase}${encodePlanToHash(plan)}`;
}

/** Mevcut tarayıcı penceresinin URL hash'inde paylaşılmış bir plan varsa okur */
export function readSharedPlanFromWindow(): UserPlan | null {
  if (typeof window === 'undefined') return null;
  return decodePlanFromHash(window.location.hash);
}

/** Sayfayı yenilemeden adres çubuğundaki #plan=... hash'ini temizler */
export function clearShareHashFromWindow(): void {
  if (typeof window === 'undefined' || typeof window.history === 'undefined') return;
  if (!window.location.hash.startsWith(SHARE_HASH_PREFIX)) return;
  const cleanUrl = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', cleanUrl);
}
