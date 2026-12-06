import type { PlanPreset, Routine } from '../engine/types';
import { createMedicationFromCatalog, MEDICATION_CATALOG } from './catalog';

function byId(catalogId: string, id: string) {
  const found = MEDICATION_CATALOG.find((item) => item.id === catalogId);
  if (!found) {
    throw new Error(`Katalog öğesi bulunamadı: ${catalogId}`);
  }
  return createMedicationFromCatalog(found, id);
}

export const DEFAULT_ROUTINE: Routine = {
  wakeTime: '07:00',
  sleepTime: '23:00',
  meals: {
    breakfast: '08:00',
    lunch: '13:00',
    dinner: '19:30',
  },
  caffeineTimes: ['09:00', '14:30'],
};

export const PLAN_PRESETS: PlanPreset[] = [
  {
    id: 'demir-vitamin-kuru',
    title: 'Demir & Vitamin Kürü',
    description:
      'Demir + C Vitamini sinerjisi, çay/kahve koruması, kalsiyum ve magnezyum ayrımı.',
    badge: 'En Popüler',
    routine: {
      wakeTime: '07:00',
      sleepTime: '23:00',
      meals: {
        breakfast: '08:30',
        lunch: '13:00',
        dinner: '19:30',
      },
      caffeineTimes: ['09:30', '15:00'],
    },
    medications: [
      byId('demir', 'preset-demir'),
      byId('c-vitamini', 'preset-c-vit'),
      byId('d-vitamini', 'preset-d-vit'),
      byId('kalsiyum', 'preset-kalsiyum'),
      byId('magnezyum', 'preset-magnezyum'),
    ],
  },
  {
    id: 'antibiyotik-destek',
    title: 'Antibiyotik & Probiyotik',
    description:
      '12 saatte bir antibiyotik, en az 2 saat ayrı probiyotik, kahvaltı öncesi mide koruyucu ve tok ağrı kesici.',
    badge: 'Kısa Tedavi',
    routine: {
      wakeTime: '07:30',
      sleepTime: '23:30',
      meals: {
        breakfast: '08:30',
        lunch: '13:00',
        dinner: '20:00',
      },
      caffeineTimes: ['10:00'],
    },
    medications: [
      byId('mide-koruyucu-ppi', 'preset-ppi'),
      byId('amoksisilin', 'preset-amoksisilin'),
      byId('probiyotik', 'preset-probiyotik'),
      byId('nsaii', 'preset-nsaii'),
    ],
  },
  {
    id: 'tiroid-rutin',
    title: 'Tiroid & Günlük Takviyeler',
    description:
      'Sabah aç karnına tiroid ilacı, 4 saat güvenli aralıkla demir/magnezyum ve öğünde D Vitamini + Omega-3.',
    badge: 'Hassas Zamanlama',
    routine: {
      wakeTime: '06:30',
      sleepTime: '23:00',
      meals: {
        breakfast: '07:30',
        lunch: '13:00',
        dinner: '19:30',
      },
      caffeineTimes: ['08:30', '14:30'],
    },
    medications: [
      byId('levotiroksin', 'preset-tiroid'),
      byId('d-vitamini', 'preset-d3'),
      byId('omega-3', 'preset-omega3'),
      byId('demir', 'preset-demir-2'),
      byId('magnezyum', 'preset-mag-2'),
    ],
  },
];
