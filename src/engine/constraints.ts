import { getMatchingSynergy, getRequiredGap } from '../data/interactions';
import type {
  DoseBadge,
  MealRule,
  Medication,
  Routine,
  TimePreference,
  TimeString,
} from './types';

export const SLOT_STEP_MINUTES = 30;
export const MINUTES_PER_DAY = 24 * 60;

export interface ParsedMeal {
  key: 'breakfast' | 'lunch' | 'dinner';
  label: string;
  time: number;
}

export interface ParsedRoutine {
  start: number;
  end: number;
  meals: {
    breakfast: number | null;
    lunch: number | null;
    dinner: number | null;
  };
  mealList: ParsedMeal[];
  caffeineTimes: number[];
}

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "HH:MM" biçimindeki saat metnini gün başından itibaren dakikaya çevirir */
export function parseTimeToMinutes(time: TimeString | null | undefined): number | null {
  if (!time) return null;
  const match = TIME_PATTERN.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

/** Dakika değerini "HH:MM" biçimine çevirir (gece yarısını aşan değerleri normalize eder) */
export function formatMinutesToTime(minutes: number): TimeString {
  const normalized = ((Math.round(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/** Süreyi kısa Türkçe metin olarak biçimlendirir (örn. "2 sa", "1,5 sa", "45 dk") */
export function formatDurationShort(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) {
    return `${rounded} dk`;
  }
  const hours = rounded / 60;
  if (Number.isInteger(hours)) {
    return `${hours} sa`;
  }
  const wholeHours = Math.floor(rounded / 60);
  const remMinutes = rounded % 60;
  if (remMinutes === 30) {
    return `${wholeHours},5 sa`;
  }
  return `${wholeHours} sa ${remMinutes} dk`;
}

function normalizeToAwakeSpan(time: number, start: number, end: number): number {
  if (end > MINUTES_PER_DAY && time < start) {
    return time + MINUTES_PER_DAY;
  }
  return time;
}

/** Rutini doğrular ve çözücü için dakika tabanlı yapıya dönüştürür */
export function parseRoutine(routine: Routine): ParsedRoutine | null {
  const wake = parseTimeToMinutes(routine.wakeTime);
  const sleepRaw = parseTimeToMinutes(routine.sleepTime);
  if (wake === null || sleepRaw === null) {
    return null;
  }

  // Gece yarısını geçen uyku saatini destekle (örn. 08:00 - 01:00)
  const end = sleepRaw > wake ? sleepRaw : sleepRaw < wake ? sleepRaw + MINUTES_PER_DAY : -1;
  if (end <= wake) {
    return null;
  }

  const parseMeal = (raw: TimeString | null): number | null => {
    const parsed = parseTimeToMinutes(raw);
    if (parsed === null) return null;
    return normalizeToAwakeSpan(parsed, wake, end);
  };

  const breakfast = parseMeal(routine.meals.breakfast);
  const lunch = parseMeal(routine.meals.lunch);
  const dinner = parseMeal(routine.meals.dinner);

  const mealList: ParsedMeal[] = [];
  if (breakfast !== null) mealList.push({ key: 'breakfast', label: 'Kahvaltı', time: breakfast });
  if (lunch !== null) mealList.push({ key: 'lunch', label: 'Öğle yemeği', time: lunch });
  if (dinner !== null) mealList.push({ key: 'dinner', label: 'Akşam yemeği', time: dinner });
  mealList.sort((a, b) => a.time - b.time);

  const caffeineSet = new Set<number>();
  for (const raw of routine.caffeineTimes) {
    const parsed = parseTimeToMinutes(raw);
    if (parsed !== null) {
      caffeineSet.add(normalizeToAwakeSpan(parsed, wake, end));
    }
  }
  const caffeineTimes = Array.from(caffeineSet).sort((a, b) => a - b);

  return {
    start: wake,
    end,
    meals: { breakfast, lunch, dinner },
    mealList,
    caffeineTimes,
  };
}

/** Uyanıklık aralığı boyunca 30 dakikalık aday slotları üretir */
export function generateCandidateSlots(
  routine: ParsedRoutine,
  stepMinutes: number = SLOT_STEP_MINUTES,
): number[] {
  const slotSet = new Set<number>();

  // 30 dakikalık standart ızgara
  const firstGrid = Math.ceil(routine.start / stepMinutes) * stepMinutes;
  for (let t = firstGrid; t <= routine.end; t += stepMinutes) {
    slotSet.add(t);
  }

  // Uyanma saati 30 dk katı değilse yine de dahil et
  slotSet.add(routine.start);

  return Array.from(slotSet).sort((a, b) => a - b);
}

/** Bir slotun verilen öğün kuralına uyup uymadığını kontrol eder */
export function satisfiesMealRule(
  slot: number,
  mealRule: MealRule,
  routine: ParsedRoutine,
): boolean {
  const { mealList } = routine;

  switch (mealRule) {
    case 'any':
      return true;

    case 'empty':
      // Tüm tanımlı öğünlerden >=60 dk önce veya >=120 dk sonra
      return mealList.every((meal) => slot <= meal.time - 60 || slot >= meal.time + 120);

    case 'before_meal': {
      if (mealList.length === 0) return false;
      // En az bir öğünden 30-60 dk önce olmalı ve diğer öğünlerin tokluk penceresine girmemeli
      return mealList.some(
        (target) =>
          slot >= target.time - 60 &&
          slot <= target.time - 30 &&
          mealList.every(
            (other) =>
              other.key === target.key || slot <= other.time - 60 || slot >= other.time + 120,
          ),
      );
    }

    case 'with_food':
      if (mealList.length === 0) return false;
      return mealList.some((meal) => slot >= meal.time && slot <= meal.time + 30);
  }
}

/** Bir slotun çay/kahve koruma penceresine uyup uymadığını kontrol eder */
export function satisfiesCaffeineRule(
  slot: number,
  avoidCaffeineHours: number,
  routine: ParsedRoutine,
): boolean {
  if (avoidCaffeineHours <= 0 || routine.caffeineTimes.length === 0) {
    return true;
  }
  const minGap = Math.round(avoidCaffeineHours * 60);
  return routine.caffeineTimes.every((caf) => Math.abs(slot - caf) >= minGap);
}

/** Aynı ilacın dozları arasındaki minimum dakika aralığını döndürür */
export function getMinDoseIntervalMinutes(med: Medication): number {
  if (med.dosesPerDay <= 1) return 0;
  if (med.minIntervalHours !== undefined && med.minIntervalHours > 0) {
    return Math.round(med.minIntervalHours * 60);
  }
  switch (med.dosesPerDay) {
    case 2:
      return 6 * 60;
    case 3:
      return 4 * 60;
    case 4:
      return 3 * 60;
    default:
      return 0;
  }
}

/** İki farklı ilacın verilen slotlara birlikte yerleştirilip yerleştirilemeyeceğini kontrol eder */
export function respectsPairGap(
  slotA: number,
  slotB: number,
  medA: Medication,
  medB: Medication,
): boolean {
  const requirement = getRequiredGap(medA, medB);
  if (!requirement) return true;
  return Math.abs(slotA - slotB) >= requirement.minGapMinutes;
}

/** İlacın tekil (öğün + çay/kahve) kısıtlarını sağlayan tüm aday slotları döndürür */
export function getUnaryValidSlots(
  med: Medication,
  allSlots: number[],
  routine: ParsedRoutine,
): number[] {
  return allSlots.filter(
    (slot) =>
      satisfiesMealRule(slot, med.mealRule, routine) &&
      satisfiesCaffeineRule(slot, med.avoidCaffeineHours, routine),
  );
}

/** Bir slotun ilacın vakit tercihine uygunluğunu kontrol eder */
export function matchesPreferredWindow(
  slot: number,
  preferredWindow: TimePreference,
  routine: ParsedRoutine,
): boolean {
  const dayTime = slot % MINUTES_PER_DAY;
  switch (preferredWindow) {
    case 'any':
      return true;
    case 'before_breakfast':
      if (routine.meals.breakfast !== null) {
        return slot < routine.meals.breakfast;
      }
      return slot <= routine.start + 120;
    case 'morning':
      return dayTime < 12 * 60 && slot < routine.start + 7 * 60;
    case 'midday':
      return dayTime >= 11 * 60 + 30 && dayTime <= 16 * 60 + 30;
    case 'evening':
      return slot >= Math.min(routine.meals.dinner ?? 18 * 60, 17 * 60 + 30);
    case 'bedtime':
      return slot >= routine.end - 120;
  }
}

/** Yumuşak skorlama: slotun ilacın vakit tercihi ve uyarıcı/uyku yapıcı etiketlerine uyumu */
export function scoreWindowFit(
  slot: number,
  med: Medication,
  routine: ParsedRoutine,
): number {
  let score = 0;
  const dayTime = slot % MINUTES_PER_DAY;

  switch (med.preferredWindow) {
    case 'before_breakfast':
      if (routine.meals.breakfast !== null) {
        if (slot >= routine.meals.breakfast - 60 && slot <= routine.meals.breakfast - 30) {
          score += 30;
        } else if (slot < routine.meals.breakfast) {
          score += 22;
        } else {
          score -= 18;
        }
      } else {
        score += slot <= routine.start + 120 ? 22 : -12;
      }
      break;

    case 'morning':
      if (dayTime < 12 * 60) {
        score += 18;
      } else if (dayTime <= 14 * 60) {
        score -= 4;
      } else {
        score -= 14;
      }
      break;

    case 'midday':
      if (dayTime >= 11 * 60 + 30 && dayTime <= 16 * 60 + 30) {
        score += 18;
      } else {
        score -= 10;
      }
      break;

    case 'evening':
      if (slot >= Math.min(routine.meals.dinner ?? 18 * 60, 17 * 60 + 30)) {
        score += 18;
      } else {
        score -= 12;
      }
      break;

    case 'bedtime':
      if (slot >= routine.end - 60) {
        score += 28;
      } else if (slot >= routine.end - 120) {
        score += 22;
      } else if (slot >= routine.end - 240) {
        score += 6;
      } else {
        score -= 16;
      }
      break;

    case 'any':
      break;
  }

  // Uyarıcı takviyeleri (D vitamini, B12 vb.) yatmaya çok yakın koymamaya teşvik et
  if (med.tags.includes('stimulating') && med.preferredWindow !== 'bedtime') {
    if (slot >= routine.end - 180) {
      score -= 12;
    }
  }

  // Uyku yapabilen ilaçları akşam/gece saatlerine hafifçe teşvik et
  if (med.tags.includes('sedating') && med.preferredWindow === 'any') {
    if (slot >= routine.end - 240) {
      score += 6;
    }
  }

  // Tok karnına ilaçlarda doğrudan öğün saatini (+30 dk sonrasına göre) hafifçe tercih et
  if (med.mealRule === 'with_food') {
    if (routine.mealList.some((meal) => meal.time === slot)) {
      score += 3;
    }
  }

  // Tam saatlere (:00) çok küçük okunabilirlik önceliği
  if (slot % 60 === 0) {
    score += 1;
  }

  return score;
}

const WINDOW_BADGE_LABELS: Record<Exclude<TimePreference, 'any'>, string> = {
  before_breakfast: 'Kahvaltı öncesi tercihi',
  morning: 'Sabah tercihi',
  midday: 'Öğle tercihi',
  evening: 'Akşam tercihi',
  bedtime: 'Yatmadan önce',
};

export interface AssignedDoseEntry {
  medication: Medication;
  doseIndex: number;
  timeMinutes: number;
}

/** Yerleşen bir doz için insan tarafından doğrulanabilir Türkçe rozetleri üretir */
export function buildDoseBadges(
  entry: AssignedDoseEntry,
  allEntries: AssignedDoseEntry[],
  routine: ParsedRoutine,
): DoseBadge[] {
  const badges: DoseBadge[] = [];
  const { medication: med, timeMinutes: slot, doseIndex } = entry;

  // 1. Öğün rozeti
  if (med.mealRule === 'before_meal') {
    const meal = routine.mealList.find((m) => slot >= m.time - 60 && slot <= m.time - 30);
    if (meal) {
      badges.push({
        type: 'meal',
        label: `${meal.label} ${meal.time - slot} dk önce`,
      });
    }
  } else if (med.mealRule === 'with_food') {
    const meal = routine.mealList.find((m) => slot >= m.time && slot <= m.time + 30);
    if (meal) {
      const diff = slot - meal.time;
      badges.push({
        type: 'meal',
        label: diff === 0 ? `${meal.label} ile (tok)` : `${meal.label} +${diff} dk (tok)`,
      });
    }
  } else if (med.mealRule === 'empty') {
    if (routine.mealList.length === 0) {
      badges.push({ type: 'meal', label: 'Aç karnına' });
    } else {
      let nearestMeal = routine.mealList[0];
      let nearestDiff = Math.abs(slot - nearestMeal.time);
      for (const m of routine.mealList) {
        const diff = Math.abs(slot - m.time);
        if (diff < nearestDiff) {
          nearestDiff = diff;
          nearestMeal = m;
        }
      }
      const direction = slot < nearestMeal.time ? 'önce' : 'sonra';
      badges.push({
        type: 'meal',
        label: `Aç (${nearestMeal.label} ${formatDurationShort(nearestDiff)} ${direction})`,
      });
    }
  }

  // 2. Çay/kahve koruma rozeti
  if (med.avoidCaffeineHours > 0 && routine.caffeineTimes.length > 0) {
    const minCaffeineGap = Math.min(
      ...routine.caffeineTimes.map((caf) => Math.abs(slot - caf)),
    );
    badges.push({
      type: 'caffeine',
      label: `Çay/kahveden ${formatDurationShort(minCaffeineGap)} ayrı`,
    });
  }

  // 3. Aynı saatteki pozitif sinerji rozetleri
  const seenSynergyRules = new Set<string>();
  for (const other of allEntries) {
    if (other.medication.id === med.id) continue;
    if (other.timeMinutes !== slot) continue;
    const synergy = getMatchingSynergy(med, other.medication);
    if (synergy && !seenSynergyRules.has(synergy.id)) {
      seenSynergyRules.add(synergy.id);
      badges.push({
        type: 'synergy',
        label: `${synergy.title} sinerjisi`,
      });
    }
  }

  // 4. Etkileşimli ilaçlarla bırakılan gerçek aralık rozetleri
  const minGapByOtherMed = new Map<string, { name: string; actualGap: number }>();
  for (const other of allEntries) {
    if (other.medication.id === med.id) continue;
    const req = getRequiredGap(med, other.medication);
    if (!req) continue;
    const diff = Math.abs(slot - other.timeMinutes);
    const existing = minGapByOtherMed.get(other.medication.id);
    if (!existing || diff < existing.actualGap) {
      minGapByOtherMed.set(other.medication.id, {
        name: other.medication.name,
        actualGap: diff,
      });
    }
  }
  const sortedGaps = Array.from(minGapByOtherMed.values()).sort(
    (a, b) => a.actualGap - b.actualGap || a.name.localeCompare(b.name, 'tr-TR'),
  );
  for (const info of sortedGaps) {
    badges.push({
      type: 'separation',
      label: `${info.name} ile ${formatDurationShort(info.actualGap)} ara`,
    });
  }

  // 5. Çoklu doz aralığı rozeti
  if (med.dosesPerDay > 1 && doseIndex > 0) {
    const prevDose = allEntries.find(
      (e) => e.medication.id === med.id && e.doseIndex === doseIndex - 1,
    );
    if (prevDose) {
      badges.push({
        type: 'interval',
        label: `Önceki dozdan ${formatDurationShort(slot - prevDose.timeMinutes)} sonra`,
      });
    }
  }

  // 6. Vakit tercihi rozeti
  if (
    med.preferredWindow !== 'any' &&
    matchesPreferredWindow(slot, med.preferredWindow, routine)
  ) {
    badges.push({
      type: 'window',
      label: WINDOW_BADGE_LABELS[med.preferredWindow],
    });
  }

  return badges;
}
