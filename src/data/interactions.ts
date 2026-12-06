import type {
  ActiveInteractionInfo,
  ActiveSynergyInfo,
  InteractionRule,
  Medication,
  MedicationTag,
  SynergyRule,
} from '../engine/types';

/**
 * Etiket tabanlı zamanlama/emilim etkileşim kuralları.
 * Tıbbi teşhis değil; yaygın kabul görmüş zamanlama boşluklarını modeller.
 */
export const INTERACTION_RULES: InteractionRule[] = [
  {
    id: 'thyroid-minerals',
    tagsA: ['thyroid'],
    tagsB: ['iron', 'calcium', 'magnesium', 'zinc', 'antacid'],
    minGapMinutes: 240,
    severity: 'high',
    title: 'Tiroid ↔ Mineral / Antiasit',
    explanation:
      'Demir, kalsiyum, magnezyum, çinko ve antiasitler tiroid ilacının emilimini ciddi oranda düşürebilir (en az 4 saat ara).',
  },
  {
    id: 'thyroid-ppi',
    tagsA: ['thyroid'],
    tagsB: ['ppi'],
    minGapMinutes: 120,
    severity: 'moderate',
    title: 'Tiroid ↔ Mide Koruyucu (PPI)',
    explanation:
      'Mide asidini azaltan ilaçlar tiroid ilacının emilimini etkileyebilir; ayrı saatlerde alınması önerilir (en az 2 saat ara).',
  },
  {
    id: 'bisphosphonate-minerals',
    tagsA: ['bisphosphonate'],
    tagsB: ['calcium', 'iron', 'magnesium', 'zinc', 'antacid'],
    minGapMinutes: 120,
    severity: 'high',
    title: 'Bifosfonat ↔ Mineral / Antiasit',
    explanation:
      'Mineraller ve antiasitler kemik ilacının emilimini belirgin şekilde engeller (en az 2 saat ara).',
  },
  {
    id: 'chelation-antibiotic-minerals',
    tagsA: ['antibiotic_chelation'],
    tagsB: ['calcium', 'iron', 'magnesium', 'zinc', 'antacid'],
    minGapMinutes: 120,
    severity: 'high',
    title: 'Antibiyotik ↔ Mineral / Antiasit',
    explanation:
      'Tetrasiklin ve florokinolon grubu antibiyotikler kalsiyum, demir, magnezyum ve çinko ile bağlanarak etkisini kaybedebilir (en az 2 saat ara).',
  },
  {
    id: 'antibiotic-probiotic',
    tagsA: ['antibiotic'],
    tagsB: ['probiotic'],
    minGapMinutes: 120,
    severity: 'high',
    title: 'Antibiyotik ↔ Probiyotik',
    explanation:
      'Antibiyotik, aynı saatte alınan probiyotikteki faydalı bakterilerin etkisini azaltabilir (en az 2 saat ara).',
  },
  {
    id: 'iron-calcium',
    tagsA: ['iron'],
    tagsB: ['calcium'],
    minGapMinutes: 120,
    severity: 'high',
    title: 'Demir ↔ Kalsiyum',
    explanation:
      'Kalsiyum, demirin bağırsaktan emilimini azaltır (en az 2 saat ara).',
  },
  {
    id: 'iron-other-minerals',
    tagsA: ['iron'],
    tagsB: ['magnesium', 'zinc'],
    minGapMinutes: 120,
    severity: 'moderate',
    title: 'Demir ↔ Magnezyum / Çinko',
    explanation:
      'Demir ile magnezyum/çinko bağırsakta benzer emilim yollarını paylaştığı için ayrı alınması önerilir (en az 2 saat ara).',
  },
  {
    id: 'iron-acid-reducers',
    tagsA: ['iron'],
    tagsB: ['antacid', 'ppi'],
    minGapMinutes: 120,
    severity: 'moderate',
    title: 'Demir ↔ Antiasit / Mide Koruyucu',
    explanation:
      'Mide asidinin azalması demir emilimini düşürebilir (en az 2 saat ara).',
  },
  {
    id: 'calcium-zinc-magnesium',
    tagsA: ['calcium'],
    tagsB: ['zinc', 'magnesium'],
    minGapMinutes: 120,
    severity: 'moderate',
    title: 'Kalsiyum ↔ Çinko / Magnezyum',
    explanation:
      'Yüksek doz kalsiyum, çinko ve magnezyum emilimiyle yarışabilir (en az 2 saat ara).',
  },
  {
    id: 'antacid-general',
    tagsA: ['antacid'],
    tagsB: ['antibiotic', 'nsaid', 'statin', 'blood_thinner'],
    minGapMinutes: 120,
    severity: 'moderate',
    title: 'Antiasit ↔ Diğer İlaçlar',
    explanation:
      'Antiasitler birlikte alınan birçok ilacın mide emilim hızını değiştirebilir (en az 2 saat ara).',
  },
];

/**
 * Birlikte alınması emilim veya kullanım uyumu açısından faydalı eşleşmeler.
 */
export const SYNERGY_RULES: SynergyRule[] = [
  {
    id: 'iron-vitamin-c',
    tagsA: ['iron'],
    tagsB: ['vitamin_c'],
    bonusScore: 45,
    title: 'Demir + C Vitamini',
    explanation: 'C vitamini, demirin bağırsaktan emilimini belirgin şekilde artırır.',
  },
  {
    id: 'vitamin-d-omega3',
    tagsA: ['vitamin_d'],
    tagsB: ['omega3'],
    bonusScore: 25,
    title: 'D Vitamini + Omega-3',
    explanation: 'Yağda çözünen D vitamini, sağlıklı yağ içeren Omega-3 ile aynı öğünde daha rahat emilir.',
  },
];

function hasAnyTag(med: Medication, tags: MedicationTag[]): boolean {
  return med.tags.some((t) => tags.includes(t));
}

function matchesTagPair(
  medA: Medication,
  medB: Medication,
  tagsA: MedicationTag[],
  tagsB: MedicationTag[],
): boolean {
  return (
    (hasAnyTag(medA, tagsA) && hasAnyTag(medB, tagsB)) ||
    (hasAnyTag(medA, tagsB) && hasAnyTag(medB, tagsA))
  );
}

export interface PairGapRequirement {
  ruleId: string;
  minGapMinutes: number;
  severity: 'high' | 'moderate';
  explanation: string;
  source: 'rule' | 'custom';
}

/** İki farklı ilaç arasında gereken en büyük minimum boşluğu döndürür */
export function getRequiredGap(
  medA: Medication,
  medB: Medication,
): PairGapRequirement | null {
  if (medA.id === medB.id) return null;

  let strictest: PairGapRequirement | null = null;

  for (const rule of INTERACTION_RULES) {
    if (matchesTagPair(medA, medB, rule.tagsA, rule.tagsB)) {
      if (!strictest || rule.minGapMinutes > strictest.minGapMinutes) {
        strictest = {
          ruleId: rule.id,
          minGapMinutes: rule.minGapMinutes,
          severity: rule.severity,
          explanation: rule.explanation,
          source: 'rule',
        };
      }
    }
  }

  // Kullanıcının özel olarak tanımladığı ayırma kuralları
  const customFromA = medA.customSeparations?.find(
    (sep) => sep.targetMedicationId === medB.id,
  );
  const customFromB = medB.customSeparations?.find(
    (sep) => sep.targetMedicationId === medA.id,
  );

  for (const custom of [customFromA, customFromB]) {
    if (!custom || custom.minHours <= 0) continue;
    const minutes = Math.round(custom.minHours * 60);
    if (!strictest || minutes > strictest.minGapMinutes) {
      strictest = {
        ruleId: `custom-${medA.id}-${medB.id}`,
        minGapMinutes: minutes,
        severity: 'high',
        explanation:
          custom.reason?.trim() ||
          `Özel kural: ${medA.name} ile ${medB.name} arasında en az ${custom.minHours} saat ara.`,
        source: 'custom',
      };
    }
  }

  return strictest;
}

/** İki farklı ilaç arasında pozitif sinerji kuralı varsa döndürür */
export function getMatchingSynergy(
  medA: Medication,
  medB: Medication,
): SynergyRule | null {
  if (medA.id === medB.id) return null;

  for (const rule of SYNERGY_RULES) {
    if (matchesTagPair(medA, medB, rule.tagsA, rule.tagsB)) {
      return rule;
    }
  }
  return null;
}

/** Listedeki tüm ilaç çiftleri için aktif etkileşim ve sinerji özetini çıkarır */
export function analyzePlanInteractions(medications: Medication[]): {
  interactions: ActiveInteractionInfo[];
  synergies: ActiveSynergyInfo[];
} {
  const interactions: ActiveInteractionInfo[] = [];
  const synergies: ActiveSynergyInfo[] = [];

  for (let i = 0; i < medications.length; i++) {
    for (let j = i + 1; j < medications.length; j++) {
      const medA = medications[i];
      const medB = medications[j];

      const gap = getRequiredGap(medA, medB);
      if (gap) {
        interactions.push({
          ruleId: gap.ruleId,
          medAId: medA.id,
          medAName: medA.name,
          medBId: medB.id,
          medBName: medB.name,
          minGapMinutes: gap.minGapMinutes,
          severity: gap.severity,
          explanation: gap.explanation,
          source: gap.source,
        });
      }

      const synergy = getMatchingSynergy(medA, medB);
      if (synergy) {
        synergies.push({
          ruleId: synergy.id,
          medAId: medA.id,
          medAName: medA.name,
          medBId: medB.id,
          medBName: medB.name,
          title: synergy.title,
          explanation: synergy.explanation,
        });
      }
    }
  }

  return { interactions, synergies };
}
