import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTINE, PLAN_PRESETS } from '../data/presets';
import { solveSchedule } from '../engine/solver';
import type { ScheduleResult, UserPlan } from '../engine/types';
import { escapeIcsText, foldIcsLine, generateIcsContent } from './icsExport';
import {
  buildShareUrl,
  decodePlanFromHash,
  encodePlanToHash,
  SHARE_HASH_PREFIX,
  validateUserPlan,
} from './shareLink';
import {
  clearPlanFromStorage,
  loadPlanFromStorage,
  savePlanToStorage,
  STORAGE_KEY,
  type StorageLike,
} from './storage';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

describe('icsExport — RFC 5545 takvim dışa aktarımı', () => {
  it('çözülmüş plandan geçerli günlük tekrarlı .ics üretir', () => {
    const preset = PLAN_PRESETS[0];
    const result = solveSchedule(preset.routine, preset.medications);
    const ics = generateIcsContent(result, {
      startDate: new Date(2026, 4, 10, 8, 0, 0),
      reminderMinutesBefore: 5,
    });

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);

    // Tüm satırlar CRLF ile bitmeli (yalnız LF olmamalı)
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');

    // Her alarm grubu için tam bir VEVENT ve günlük tekrar kuralı olmalı
    const eventCount = (ics.match(/BEGIN:VEVENT/g) ?? []).length;
    expect(eventCount).toBe(result.slots.length);
    expect((ics.match(/RRULE:FREQ=DAILY/g) ?? []).length).toBe(result.slots.length);
    expect(ics).toContain('TRIGGER:-PT5M');

    // RFC 5545 gereği her fiziksel satır <= 75 UTF-8 bayt olmalı
    const encoder = new TextEncoder();
    const lines = ics.split('\r\n').filter((line) => line.length > 0);
    for (const line of lines) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it('özel karakter kaçışını ve UTF-8 satır katlamayı doğru uygular', () => {
    expect(escapeIcsText('A, B; C\\D\nE')).toBe('A\\, B\\; C\\\\D\\nE');

    const longTurkishLine = `DESCRIPTION:${'Çöğüşİı '.repeat(20)}`;
    const folded = foldIcsLine(longTurkishLine);
    const encoder = new TextEncoder();
    for (const part of folded.split('\r\n')) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75);
    }
    // Geri açıldığında orijinal metin eksiksiz dönmeli
    expect(folded.replace(/\r\n /g, '')).toBe(longTurkishLine);
  });

  it('23:50 slotunda DTEND gece yarısını geçerek ertesi gün 00:05 olur', () => {
    const syntheticResult: ScheduleResult = {
      status: 'optimal',
      slots: [
        {
          timeMinutes: 23 * 60 + 50,
          timeLabel: '23:50',
          doses: [
            {
              medicationId: 'm1',
              medicationName: 'Statin',
              category: 'kronik',
              doseIndex: 0,
              totalDoses: 1,
              timeMinutes: 23 * 60 + 50,
              timeLabel: '23:50',
              mealRule: 'any',
              badges: [],
            },
          ],
        },
      ],
      allDoses: [],
      unscheduledMedicationIds: [],
      diagnostics: [],
      activeInteractions: [],
      activeSynergies: [],
      stats: {
        totalDoses: 1,
        scheduledDoses: 1,
        alarmCount: 1,
        synergyMatches: 0,
        score: 0,
        durationMs: 0,
      },
    };

    const ics = generateIcsContent(syntheticResult, {
      startDate: new Date(2026, 4, 10, 12, 0, 0),
    });

    expect(ics).toContain('DTSTART:20260510T235000');
    expect(ics).toContain('DTEND:20260511T000500');
  });

  it('boş planda sıfır VEVENT ile geçerli takvim üretir', () => {
    const empty = solveSchedule(DEFAULT_ROUTINE, []);
    const ics = generateIcsContent(empty);

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});

describe('shareLink — sunucusuz #plan=... kodlama ve çözme', () => {
  it('tüm hazır senaryoları Türkçe karakterler dahil kayıpsız kodlar ve çözer', () => {
    for (const preset of PLAN_PRESETS) {
      const plan: UserPlan = {
        routine: preset.routine,
        medications: preset.medications,
      };
      const hash = encodePlanToHash(plan);
      expect(hash.startsWith(SHARE_HASH_PREFIX)).toBe(true);
      // URL güvenli Base64URL karakterleri (+, /, = olmamalı)
      const token = hash.slice(SHARE_HASH_PREFIX.length);
      expect(token).toMatch(/^[A-Za-z0-9\-_]+$/);

      const decoded = decodePlanFromHash(hash);
      expect(decoded).toEqual(plan);
    }
  });

  it('özel ayırma kurallarını ve null öğünleri koruyarak tam URL üretir ve çözer', () => {
    const customPlan: UserPlan = {
      routine: {
        wakeTime: '07:30',
        sleepTime: '23:30',
        meals: { breakfast: null, lunch: '13:00', dinner: '20:00' },
        caffeineTimes: ['10:30'],
      },
      medications: [
        {
          id: 'ozel-1',
          name: 'Özel Şurup (Çocuk/İçerik)',
          dosage: '1 ölçek',
          category: 'ozel',
          dosesPerDay: 2,
          minIntervalHours: 8,
          mealRule: 'with_food',
          preferredWindow: 'any',
          avoidCaffeineHours: 1,
          tags: ['custom'],
          customSeparations: [
            { targetMedicationId: 'ozel-2', minHours: 3, reason: 'Eczacı uyarısı' },
          ],
          notes: 'Ilık suyla içilir.',
        },
      ],
    };

    const url = buildShareUrl(customPlan, 'https://example.com/vaktinde#plan=eski');
    expect(url.startsWith('https://example.com/vaktinde#plan=')).toBe(true);
    expect(decodePlanFromHash(url)).toEqual(customPlan);
  });

  it('bozuk, eksik veya şeması geçersiz hash değerlerinde hata atmadan null döner', () => {
    expect(decodePlanFromHash('')).toBeNull();
    expect(decodePlanFromHash('#other=123')).toBeNull();
    expect(decodePlanFromHash('#plan=!!!gecersiz!!!')).toBeNull();
    expect(decodePlanFromHash('#plan=e30')).toBeNull(); // "{}" -> sürüm yok
    expect(validateUserPlan({ routine: { wakeTime: '99:99' }, medications: [] })).toBeNull();
  });
});

describe('storage — localStorage kalıcılık yardımcıları', () => {
  it('planı kaydeder, geri yükler ve temizler', () => {
    const memory = createMemoryStorage();
    const plan: UserPlan = {
      routine: PLAN_PRESETS[0].routine,
      medications: PLAN_PRESETS[0].medications,
    };

    expect(loadPlanFromStorage(memory)).toBeNull();
    expect(savePlanToStorage(plan, memory)).toBe(true);
    expect(memory.store.has(STORAGE_KEY)).toBe(true);

    const loaded = loadPlanFromStorage(memory);
    expect(loaded).toEqual(plan);

    expect(clearPlanFromStorage(memory)).toBe(true);
    expect(loadPlanFromStorage(memory)).toBeNull();
  });

  it('bozuk JSON veya geçersiz şema durumunda null döner', () => {
    const memory = createMemoryStorage();
    memory.setItem(STORAGE_KEY, '{bozuk json');
    expect(loadPlanFromStorage(memory)).toBeNull();

    memory.setItem(STORAGE_KEY, JSON.stringify({ version: 1, plan: { routine: null } }));
    expect(loadPlanFromStorage(memory)).toBeNull();
  });

  it('depolama kotası veya yazma hatasında sessizce false döner', () => {
    const failingStorage: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const plan: UserPlan = {
      routine: DEFAULT_ROUTINE,
      medications: [],
    };

    expect(savePlanToStorage(plan, failingStorage)).toBe(false);
    expect(loadPlanFromStorage(failingStorage)).toBeNull();
    expect(clearPlanFromStorage(failingStorage)).toBe(false);
  });
});
