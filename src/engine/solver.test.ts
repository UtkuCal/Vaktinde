import { describe, expect, it } from 'vitest';
import { createMedicationFromCatalog, MEDICATION_CATALOG } from '../data/catalog';
import { getRequiredGap } from '../data/interactions';
import { DEFAULT_ROUTINE, PLAN_PRESETS } from '../data/presets';
import {
  formatMinutesToTime,
  getMinDoseIntervalMinutes,
  parseRoutine,
  parseTimeToMinutes,
  satisfiesCaffeineRule,
  satisfiesMealRule,
} from './constraints';
import { solveSchedule } from './solver';
import type { Medication, Routine, ScheduleResult } from './types';

function medFromCatalog(catalogId: string, id: string, overrides?: Partial<Medication>): Medication {
  const item = MEDICATION_CATALOG.find((entry) => entry.id === catalogId);
  if (!item) {
    throw new Error(`Katalog öğesi bulunamadı: ${catalogId}`);
  }
  return {
    ...createMedicationFromCatalog(item, id),
    ...overrides,
  };
}

/** Verilen çözümün tüm sert kısıtları (uyanıklık, öğün, kafein, doz aralığı, etkileşim) sağladığını doğrular */
function assertAllHardConstraints(
  routine: Routine,
  medications: Medication[],
  result: ScheduleResult,
): void {
  const parsed = parseRoutine(routine);
  expect(parsed).not.toBeNull();
  if (!parsed) return;

  const medById = new Map(medications.map((m) => [m.id, m]));

  for (const dose of result.allDoses) {
    const med = medById.get(dose.medicationId);
    expect(med).toBeDefined();
    if (!med) continue;

    // Uyanıklık aralığı
    expect(dose.timeMinutes).toBeGreaterThanOrEqual(parsed.start);
    expect(dose.timeMinutes).toBeLessThanOrEqual(parsed.end);

    // Öğün ve kafein kısıtı
    expect(satisfiesMealRule(dose.timeMinutes, med.mealRule, parsed)).toBe(true);
    expect(satisfiesCaffeineRule(dose.timeMinutes, med.avoidCaffeineHours, parsed)).toBe(true);
  }

  // Aynı ilacın dozları arası minimum boşluk
  for (const med of medications) {
    const doses = result.allDoses
      .filter((d) => d.medicationId === med.id)
      .sort((a, b) => a.timeMinutes - b.timeMinutes);
    if (doses.length <= 1) continue;

    const minInterval = getMinDoseIntervalMinutes(med);
    for (let i = 1; i < doses.length; i++) {
      expect(doses[i].timeMinutes - doses[i - 1].timeMinutes).toBeGreaterThanOrEqual(minInterval);
    }
  }

  // İki farklı ilaç arasındaki etkileşim ve özel ayırma boşlukları
  for (let i = 0; i < result.allDoses.length; i++) {
    for (let j = i + 1; j < result.allDoses.length; j++) {
      const a = result.allDoses[i];
      const b = result.allDoses[j];
      if (a.medicationId === b.medicationId) continue;

      const medA = medById.get(a.medicationId)!;
      const medB = medById.get(b.medicationId)!;
      const req = getRequiredGap(medA, medB);
      if (req) {
        expect(Math.abs(a.timeMinutes - b.timeMinutes)).toBeGreaterThanOrEqual(req.minGapMinutes);
      }
    }
  }
}

describe('constraints yardımcıları', () => {
  it('saat metinlerini dakikaya çevirir ve geri biçimlendirir', () => {
    expect(parseTimeToMinutes('07:30')).toBe(450);
    expect(parseTimeToMinutes('23:00')).toBe(1380);
    expect(parseTimeToMinutes('25:00')).toBeNull();
    expect(parseTimeToMinutes('gecersiz')).toBeNull();

    expect(formatMinutesToTime(450)).toBe('07:30');
    expect(formatMinutesToTime(1500)).toBe('01:00');
  });
});

describe('solveSchedule — hazır senaryolar (PLAN_PRESETS)', () => {
  for (const preset of PLAN_PRESETS) {
    it(`"${preset.title}" (${preset.id}) çakışmasız ve optimal çözülür`, () => {
      const result = solveSchedule(preset.routine, preset.medications);

      expect(result.status).toBe('optimal');
      expect(result.unscheduledMedicationIds).toHaveLength(0);
      expect(result.diagnostics).toHaveLength(0);

      const expectedDoses = preset.medications.reduce((sum, m) => sum + m.dosesPerDay, 0);
      expect(result.stats.totalDoses).toBe(expectedDoses);
      expect(result.stats.scheduledDoses).toBe(expectedDoses);
      expect(result.allDoses).toHaveLength(expectedDoses);

      assertAllHardConstraints(preset.routine, preset.medications, result);
    });
  }
});

describe('solveSchedule — sinerji, etkileşim ve kafein kuralları', () => {
  it('Demir + C Vitamini sinerjisini aynı saate yerleştirir ve rozet üretir', () => {
    const preset = PLAN_PRESETS.find((p) => p.id === 'demir-vitamin-kuru')!;
    const result = solveSchedule(preset.routine, preset.medications);

    const ironDose = result.allDoses.find((d) => d.medicationId === 'preset-demir')!;
    const vitCDose = result.allDoses.find((d) => d.medicationId === 'preset-c-vit')!;

    expect(ironDose.timeMinutes).toBe(vitCDose.timeMinutes);
    expect(result.stats.synergyMatches).toBeGreaterThanOrEqual(1);
    expect(ironDose.badges.some((b) => b.type === 'synergy')).toBe(true);
    expect(ironDose.badges.some((b) => b.type === 'caffeine')).toBe(true);
    expect(ironDose.badges.some((b) => b.type === 'separation')).toBe(true);
  });

  it('Tiroid senaryosunda D Vitamini + Omega-3 sinerjisini aynı saate, Demir ile Tiroid arasına >=4 saat koyar', () => {
    const preset = PLAN_PRESETS.find((p) => p.id === 'tiroid-rutin')!;
    const result = solveSchedule(preset.routine, preset.medications);

    const thyroid = result.allDoses.find((d) => d.medicationId === 'preset-tiroid')!;
    const iron = result.allDoses.find((d) => d.medicationId === 'preset-demir-2')!;
    const vitD = result.allDoses.find((d) => d.medicationId === 'preset-d3')!;
    const omega3 = result.allDoses.find((d) => d.medicationId === 'preset-omega3')!;

    expect(Math.abs(iron.timeMinutes - thyroid.timeMinutes)).toBeGreaterThanOrEqual(240);
    expect(vitD.timeMinutes).toBe(omega3.timeMinutes);
    expect(result.stats.synergyMatches).toBe(1);
  });

  it('Antibiyotik senaryosunda iki doz arasında >=10 saat ve probiyotik ile >=2 saat bırakır', () => {
    const preset = PLAN_PRESETS.find((p) => p.id === 'antibiyotik-destek')!;
    const result = solveSchedule(preset.routine, preset.medications);

    const amoxDoses = result.allDoses
      .filter((d) => d.medicationId === 'preset-amoksisilin')
      .sort((a, b) => a.timeMinutes - b.timeMinutes);
    const probiotic = result.allDoses.find((d) => d.medicationId === 'preset-probiyotik')!;

    expect(amoxDoses).toHaveLength(2);
    expect(amoxDoses[1].timeMinutes - amoxDoses[0].timeMinutes).toBeGreaterThanOrEqual(600);
    expect(amoxDoses[1].badges.some((b) => b.type === 'interval')).toBe(true);

    for (const amox of amoxDoses) {
      expect(Math.abs(amox.timeMinutes - probiotic.timeMinutes)).toBeGreaterThanOrEqual(120);
    }
  });

  it('kullanıcı özel ayırma kuralına (customSeparations) uyar', () => {
    const folic = medFromCatalog('folik-asit', 'm-folik', {
      customSeparations: [
        {
          targetMedicationId: 'm-kolajen',
          minHours: 4,
          reason: 'Doktor önerisiyle 4 saat ayrı alınacak',
        },
      ],
    });
    const collagen = medFromCatalog('kolajen', 'm-kolajen');

    const result = solveSchedule(DEFAULT_ROUTINE, [folic, collagen]);

    expect(result.status).toBe('optimal');
    const d1 = result.allDoses.find((d) => d.medicationId === 'm-folik')!;
    const d2 = result.allDoses.find((d) => d.medicationId === 'm-kolajen')!;

    expect(Math.abs(d1.timeMinutes - d2.timeMinutes)).toBeGreaterThanOrEqual(240);
    expect(result.activeInteractions).toHaveLength(1);
    expect(result.activeInteractions[0].source).toBe('custom');
    expect(d1.badges.some((b) => b.type === 'separation')).toBe(true);
  });

  it('uyumlu iki sabah takviyesini tek alarmda gruplayarak alarm sayısını azaltır', () => {
    const folic = medFromCatalog('folik-asit', 'm-folik');
    const collagen = medFromCatalog('kolajen', 'm-kolajen');

    const result = solveSchedule(DEFAULT_ROUTINE, [folic, collagen]);

    expect(result.status).toBe('optimal');
    expect(result.stats.alarmCount).toBe(1);
    expect(result.slots[0].doses).toHaveLength(2);
  });

  it('günde 3 doz ilaçta (Parasetamol) minimum aralığı korur ve aralık rozeti üretir', () => {
    const parasetamol = medFromCatalog('parasetamol', 'm-parol');
    const result = solveSchedule(DEFAULT_ROUTINE, [parasetamol]);

    expect(result.status).toBe('optimal');
    expect(result.allDoses).toHaveLength(3);
    assertAllHardConstraints(DEFAULT_ROUTINE, [parasetamol], result);
    expect(result.allDoses[1].badges.some((b) => b.type === 'interval')).toBe(true);
    expect(result.allDoses[2].badges.some((b) => b.type === 'interval')).toBe(true);
  });
});

describe('solveSchedule — uç durumlar ve çözümsüzlük tanılaması', () => {
  it('boş ilaç listesinde sıfır alarm ile optimal döner', () => {
    const result = solveSchedule(DEFAULT_ROUTINE, []);
    expect(result.status).toBe('optimal');
    expect(result.slots).toHaveLength(0);
    expect(result.stats.totalDoses).toBe(0);
    expect(result.diagnostics).toHaveLength(0);
  });

  it('kahvaltı kapalı (null) olsa bile kalan öğünlerle tok/öğün öncesi ilaçları yerleştirir', () => {
    const routineNoBreakfast: Routine = {
      wakeTime: '08:00',
      sleepTime: '23:00',
      meals: {
        breakfast: null,
        lunch: '13:00',
        dinner: '19:30',
      },
      caffeineTimes: ['10:00'],
    };
    const meds = [
      medFromCatalog('mide-koruyucu-ppi', 'm-ppi'),
      medFromCatalog('d-vitamini', 'm-d3'),
    ];

    const result = solveSchedule(routineNoBreakfast, meds);
    expect(result.status).toBe('optimal');
    assertAllHardConstraints(routineNoBreakfast, meds, result);
  });

  it('hiç öğün tanımlı değilken tok karnına ilacı yerleştirmez ve açıklayıcı tanı döner', () => {
    const noMealsRoutine: Routine = {
      wakeTime: '08:00',
      sleepTime: '22:00',
      meals: { breakfast: null, lunch: null, dinner: null },
      caffeineTimes: [],
    };
    const vitD = medFromCatalog('d-vitamini', 'm-d3');
    const result = solveSchedule(noMealsRoutine, [vitD]);

    expect(result.status).toBe('impossible');
    expect(result.unscheduledMedicationIds).toEqual(['m-d3']);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].severity).toBe('error');
    expect(result.diagnostics[0].suggestion).toBeTruthy();
  });

  it('çay/kahve saatleri tüm boş vakitleri kapatırsa kafein kaynaklı tanı üretir', () => {
    const heavyCaffeineRoutine: Routine = {
      wakeTime: '08:00',
      sleepTime: '14:00',
      meals: { breakfast: '09:00', lunch: '13:00', dinner: null },
      caffeineTimes: ['08:30', '10:30', '12:30'],
    };
    const iron = medFromCatalog('demir', 'm-demir');
    const result = solveSchedule(heavyCaffeineRoutine, [iron]);

    expect(result.status).toBe('impossible');
    expect(result.unscheduledMedicationIds).toEqual(['m-demir']);
    expect(result.diagnostics[0].message).toContain('çay/kahve');
  });

  it('tek öğün varken birbirleriyle çakışan tok ilaçlarda partial sonuç ve çakışma tanısı üretir', () => {
    const singleMealRoutine: Routine = {
      wakeTime: '08:00',
      sleepTime: '22:00',
      meals: { breakfast: null, lunch: '13:00', dinner: null },
      caffeineTimes: [],
    };
    // Kalsiyum ve Magnezyum ikisi de with_food ve aralarında 2 saat kuralı var; tek öğüne ikisi birden sığamaz
    const calcium = medFromCatalog('kalsiyum', 'm-ca');
    const magnesium = medFromCatalog('magnezyum', 'm-mg');

    const result = solveSchedule(singleMealRoutine, [calcium, magnesium]);

    expect(result.status).toBe('partial');
    expect(result.allDoses).toHaveLength(1);
    expect(result.unscheduledMedicationIds).toHaveLength(1);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].severity).toBe('error');
    expect(result.diagnostics[0].message).toContain('Çakışan kurallar');
  });

  it('geçersiz veya eşit uyanma/uyuma saatinde impossible ve hata tanısı döner', () => {
    const invalidRoutine: Routine = {
      wakeTime: '08:00',
      sleepTime: '08:00',
      meals: { breakfast: '09:00', lunch: null, dinner: null },
      caffeineTimes: [],
    };
    const result = solveSchedule(invalidRoutine, [medFromCatalog('folik-asit', 'm-1')]);

    expect(result.status).toBe('impossible');
    expect(result.diagnostics).toHaveLength(1);
  });

  it('gece yarısını geçen uyku saatini (örn. 10:00 – 01:00) sorunsuz çözer', () => {
    const lateRoutine: Routine = {
      wakeTime: '10:00',
      sleepTime: '01:00',
      meals: { breakfast: '11:00', lunch: '16:00', dinner: '21:30' },
      caffeineTimes: ['12:30'],
    };
    const meds = [
      medFromCatalog('levotiroksin', 'm-tiroid'),
      medFromCatalog('demir', 'm-demir'),
      medFromCatalog('statin', 'm-statin'),
    ];

    const result = solveSchedule(lateRoutine, meds);

    expect(result.status).toBe('optimal');
    assertAllHardConstraints(lateRoutine, meds, result);
    for (const dose of result.allDoses) {
      expect(dose.timeLabel).toMatch(/^\d{2}:\d{2}$/);
    }
  });
});
