import {
  analyzePlanInteractions,
  getMatchingSynergy,
  getRequiredGap,
} from '../data/interactions';
import {
  buildDoseBadges,
  formatDurationShort,
  formatMinutesToTime,
  generateCandidateSlots,
  getMinDoseIntervalMinutes,
  getUnaryValidSlots,
  MINUTES_PER_DAY,
  parseRoutine,
  satisfiesCaffeineRule,
  satisfiesMealRule,
  scoreWindowFit,
  type AssignedDoseEntry,
  type ParsedRoutine,
} from './constraints';
import type {
  ConflictDiagnostic,
  Medication,
  Routine,
  ScheduledDose,
  ScheduleResult,
  TimeSlotGroup,
} from './types';

const ALARM_PENALTY = 22;
const MAX_SPACING_BONUS = 16;
const MAX_SEARCH_NODES = 25_000;

interface DoseVariable {
  varIndex: number;
  med: Medication;
  doseIndex: number;
  minInterval: number;
  baseDomain: number[];
  windowScoreBySlot: Map<number, number>;
}

interface SynergyPairInfo {
  medAId: string;
  medBId: string;
  bonusScore: number;
}

interface SubsetSolution {
  entries: AssignedDoseEntry[];
  score: number;
}

function getIdealGapMinutes(med: Medication, routine: ParsedRoutine): number {
  const minInterval = getMinDoseIntervalMinutes(med);
  if (med.dosesPerDay <= 1) return 0;
  const span = routine.end - routine.start;
  const evenAcrossWake = Math.round((span * 0.85) / (med.dosesPerDay - 1));
  const dailyCap = Math.round(MINUTES_PER_DAY / med.dosesPerDay);
  return Math.max(minInterval, Math.min(dailyCap, evenAcrossWake));
}

function computeSpacingBonus(diff: number, idealGap: number): number {
  const deviationSlots = Math.round(Math.abs(diff - idealGap) / 30);
  return Math.max(0, MAX_SPACING_BONUS - deviationSlots * 2);
}

/** İlacın tekil kısıtlardan (öğün, kafein, çoklu doz aralığı) elenme nedenini açıklar */
function diagnoseUnaryFailure(
  med: Medication,
  allSlots: number[],
  routine: ParsedRoutine,
): ConflictDiagnostic {
  const mealOnlySlots = allSlots.filter((slot) =>
    satisfiesMealRule(slot, med.mealRule, routine),
  );

  if (mealOnlySlots.length === 0) {
    if (
      routine.mealList.length === 0 &&
      (med.mealRule === 'with_food' || med.mealRule === 'before_meal')
    ) {
      return {
        medicationId: med.id,
        medicationName: med.name,
        severity: 'error',
        message: `${med.name} için tanımlı öğün saati bulunamadığından uygun saat oluşturulamadı.`,
        suggestion:
          'En az bir öğün saati ekleyin veya ilacın öğün kuralını "Aç/tok fark etmez" olarak değiştirin.',
      };
    }

    const ruleLabel =
      med.mealRule === 'before_meal'
        ? 'öğünden 30–60 dk önce'
        : med.mealRule === 'with_food'
          ? 'öğünle (tok)'
          : 'aç karnına';

    return {
      medicationId: med.id,
      medicationName: med.name,
      severity: 'error',
      message: `${med.name} (${ruleLabel}) mevcut uyanıklık ve öğün saatlerine sığmıyor.`,
      suggestion:
        'Uyanma saatini kahvaltıdan en az 30–60 dk önceye alın veya öğün aralıklarını genişletin.',
    };
  }

  const afterCaffeine = mealOnlySlots.filter((slot) =>
    satisfiesCaffeineRule(slot, med.avoidCaffeineHours, routine),
  );

  if (afterCaffeine.length === 0) {
    return {
      medicationId: med.id,
      medicationName: med.name,
      severity: 'error',
      message: `${med.name} için çay/kahve koruması (${med.avoidCaffeineHours} saat) nedeniyle uygun saat kalmadı.`,
      suggestion:
        'Çay/kahve saatlerini kaydırın veya ilacın kafein koruma süresini gözden geçirin.',
    };
  }

  const minInterval = getMinDoseIntervalMinutes(med);
  return {
    medicationId: med.id,
    medicationName: med.name,
    severity: 'error',
    message: `${med.name} (günde ${med.dosesPerDay} doz, en az ${formatDurationShort(minInterval)} arayla) uygun saat pencerelerine sığmıyor.`,
    suggestion:
      'Minimum doz aralığını, öğün saatlerini veya uyanıklık penceresini genişletin.',
  };
}

/** Tekil kısıtları geçen bir ilaç kümesi için MRV + Forward Checking + Branch-and-Bound çözücü */
function solveSubset(
  medications: Medication[],
  unaryDomains: Map<string, number[]>,
  routine: ParsedRoutine,
  maxNodes: number = MAX_SEARCH_NODES,
): SubsetSolution | null {
  if (medications.length === 0) {
    return { entries: [], score: 0 };
  }

  // 1. Doz değişkenlerini oluştur ve çoklu doz sınırlarını buda
  const variables: DoseVariable[] = [];
  const varIndicesByMed = new Map<string, number[]>();

  for (const med of medications) {
    const rawDomain = unaryDomains.get(med.id) ?? [];
    if (rawDomain.length === 0) return null;

    const minInterval = getMinDoseIntervalMinutes(med);
    const earliest = rawDomain[0];
    const latest = rawDomain[rawDomain.length - 1];
    const medIndices: number[] = [];

    for (let doseIndex = 0; doseIndex < med.dosesPerDay; doseIndex++) {
      const minAllowed = earliest + doseIndex * minInterval;
      const maxAllowed = latest - (med.dosesPerDay - 1 - doseIndex) * minInterval;
      const pruned = rawDomain.filter((t) => t >= minAllowed && t <= maxAllowed);
      if (pruned.length === 0) {
        return null;
      }

      const windowScoreBySlot = new Map<number, number>();
      for (const slot of pruned) {
        windowScoreBySlot.set(slot, scoreWindowFit(slot, med, routine));
      }

      const varIndex = variables.length;
      variables.push({
        varIndex,
        med,
        doseIndex,
        minInterval,
        baseDomain: pruned,
        windowScoreBySlot,
      });
      medIndices.push(varIndex);
    }

    varIndicesByMed.set(med.id, medIndices);
  }

  const numVars = variables.length;

  // 2. İkili etkileşim ve sinerji tablolarını önceden hesapla
  const pairGap = new Map<string, Map<string, number>>();
  const synergyPartners = new Map<string, Map<string, number>>();
  const synergyPairs: SynergyPairInfo[] = [];

  for (const med of medications) {
    pairGap.set(med.id, new Map());
    synergyPartners.set(med.id, new Map());
  }

  for (let i = 0; i < medications.length; i++) {
    for (let j = i + 1; j < medications.length; j++) {
      const medA = medications[i];
      const medB = medications[j];

      const gap = getRequiredGap(medA, medB);
      if (gap && gap.minGapMinutes > 0) {
        pairGap.get(medA.id)!.set(medB.id, gap.minGapMinutes);
        pairGap.get(medB.id)!.set(medA.id, gap.minGapMinutes);
      } else {
        const synergy = getMatchingSynergy(medA, medB);
        if (synergy) {
          synergyPartners.get(medA.id)!.set(medB.id, synergy.bonusScore);
          synergyPartners.get(medB.id)!.set(medA.id, synergy.bonusScore);
          synergyPairs.push({
            medAId: medA.id,
            medBId: medB.id,
            bonusScore: synergy.bonusScore,
          });
        }
      }
    }
  }

  // Her değişken için kısıt derecesi (MRV eşitlik bozucu)
  const constraintDegree = variables.map((v) => {
    const gapCount = pairGap.get(v.med.id)?.size ?? 0;
    return gapCount * 2 + (v.med.dosesPerDay - 1);
  });

  const idealGapByMed = new Map<string, number>();
  let totalMultiDoseGaps = 0;
  for (const med of medications) {
    if (med.dosesPerDay > 1) {
      idealGapByMed.set(med.id, getIdealGapMinutes(med, routine));
      totalMultiDoseGaps += med.dosesPerDay - 1;
    }
  }

  // 3. Arama durumu
  const assignments = new Array<number>(numVars).fill(-1);
  const alarmRefCount = new Map<number, number>();
  let uniqueAlarms = 0;
  let assignedWindowScore = 0;
  let nodesVisited = 0;

  let bestAssignment: number[] | null = null;
  let bestScore = -Infinity;

  function evaluateCompleteScore(): number {
    let score = -ALARM_PENALTY * uniqueAlarms + assignedWindowScore;

    // Sinerji bonusu: aynı slota denk gelen her aktif sinerji çifti için
    for (const pair of synergyPairs) {
      const indicesA = varIndicesByMed.get(pair.medAId)!;
      const indicesB = varIndicesByMed.get(pair.medBId)!;
      let matched = false;
      for (const ia of indicesA) {
        for (const ib of indicesB) {
          if (assignments[ia] === assignments[ib]) {
            matched = true;
            break;
          }
        }
        if (matched) break;
      }
      if (matched) {
        score += pair.bonusScore;
      }
    }

    // Çoklu doz dengeli aralık bonusu
    for (const [medId, idealGap] of idealGapByMed.entries()) {
      const indices = varIndicesByMed.get(medId)!;
      for (let i = 1; i < indices.length; i++) {
        const diff = assignments[indices[i]] - assignments[indices[i - 1]];
        score += computeSpacingBonus(diff, idealGap);
      }
    }

    return score;
  }

  /** Mevcut kısmi atamadan ulaşılabilir geçerli (admissible) üst sınır skoru */
  function computeUpperBound(domains: number[][]): number {
    let maxRemainingWindow = 0;
    for (let i = 0; i < numVars; i++) {
      if (assignments[i] !== -1) continue;
      let bestVarWin = -Infinity;
      const scoreMap = variables[i].windowScoreBySlot;
      for (const slot of domains[i]) {
        const s = scoreMap.get(slot) ?? 0;
        if (s > bestVarWin) bestVarWin = s;
      }
      if (bestVarWin === -Infinity) return -Infinity;
      maxRemainingWindow += bestVarWin;
    }

    let maxSynergy = 0;
    for (const pair of synergyPairs) {
      const indicesA = varIndicesByMed.get(pair.medAId)!;
      const indicesB = varIndicesByMed.get(pair.medBId)!;
      let canMatch = false;

      outer: for (const ia of indicesA) {
        const valA = assignments[ia];
        for (const ib of indicesB) {
          const valB = assignments[ib];
          if (valA !== -1 && valB !== -1) {
            if (valA === valB) {
              canMatch = true;
              break outer;
            }
          } else if (valA !== -1) {
            if (domains[ib].includes(valA)) {
              canMatch = true;
              break outer;
            }
          } else if (valB !== -1) {
            if (domains[ia].includes(valB)) {
              canMatch = true;
              break outer;
            }
          } else {
            // İkisi de atanmamış: domain kesişimi var mı?
            const domB = domains[ib];
            for (const s of domains[ia]) {
              if (domB.includes(s)) {
                canMatch = true;
                break outer;
              }
            }
          }
        }
      }

      if (canMatch) {
        maxSynergy += pair.bonusScore;
      }
    }

    const maxSpacing = totalMultiDoseGaps * MAX_SPACING_BONUS;
    return -ALARM_PENALTY * uniqueAlarms + assignedWindowScore + maxRemainingWindow + maxSynergy + maxSpacing;
  }

  function orderDomainValues(varIdx: number, domain: number[]): number[] {
    const v = variables[varIdx];
    const partners = synergyPartners.get(v.med.id)!;
    const medIndices = varIndicesByMed.get(v.med.id)!;
    const idealGap = idealGapByMed.get(v.med.id) ?? 0;

    // Atanmış sinerji partnerlerinin saatlerini topla
    const synergySlots = new Map<number, number>();
    for (const [partnerId, bonus] of partners.entries()) {
      const pIndices = varIndicesByMed.get(partnerId)!;
      for (const pi of pIndices) {
        if (assignments[pi] !== -1) {
          const prev = synergySlots.get(assignments[pi]) ?? 0;
          synergySlots.set(assignments[pi], prev + bonus);
        }
      }
    }

    const scored = domain.map((slot) => {
      let heuristic = v.windowScoreBySlot.get(slot) ?? 0;

      // Sinerji partneriyle aynı saatte gruplama en yüksek öncelik
      const synBonus = synergySlots.get(slot);
      if (synBonus) {
        heuristic += 100 + synBonus;
      }

      // Mevcut bir alarm saatini paylaşma (alarm sayısını azaltır)
      if ((alarmRefCount.get(slot) ?? 0) > 0) {
        heuristic += ALARM_PENALTY + 4;
      }

      // Çoklu doz için komşu dozla dengeli aralık
      if (v.med.dosesPerDay > 1) {
        if (v.doseIndex > 0) {
          const prevSlot = assignments[medIndices[v.doseIndex - 1]];
          if (prevSlot !== -1) {
            heuristic += computeSpacingBonus(slot - prevSlot, idealGap);
          }
        }
        if (v.doseIndex + 1 < v.med.dosesPerDay) {
          const nextSlot = assignments[medIndices[v.doseIndex + 1]];
          if (nextSlot !== -1) {
            heuristic += computeSpacingBonus(nextSlot - slot, idealGap);
          }
        }
      }

      return { slot, heuristic };
    });

    scored.sort((a, b) => b.heuristic - a.heuristic || a.slot - b.slot);
    return scored.map((item) => item.slot);
  }

  function search(assignedCount: number, domains: number[][]): void {
    if (nodesVisited >= maxNodes) return;
    nodesVisited++;

    if (assignedCount === numVars) {
      const totalScore = evaluateCompleteScore();
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestAssignment = [...assignments];
      }
      return;
    }

    // Exact branch-and-bound budaması
    if (bestAssignment !== null && computeUpperBound(domains) <= bestScore) {
      return;
    }

    // MRV: En küçük domaine sahip atanmamış değişkeni seç
    let chosenIdx = -1;
    let smallestSize = Infinity;
    for (let i = 0; i < numVars; i++) {
      if (assignments[i] !== -1) continue;
      const size = domains[i].length;
      if (size === 0) return;
      if (
        size < smallestSize ||
        (size === smallestSize && constraintDegree[i] > constraintDegree[chosenIdx])
      ) {
        smallestSize = size;
        chosenIdx = i;
      }
    }

    if (chosenIdx === -1) return;

    const chosenVar = variables[chosenIdx];
    const orderedSlots = orderDomainValues(chosenIdx, domains[chosenIdx]);
    const gapsForChosen = pairGap.get(chosenVar.med.id)!;

    for (const slot of orderedSlots) {
      if (nodesVisited >= maxNodes) break;

      // Forward checking: gelecek değişkenlerin domainlerini daralt
      const nextDomains: number[][] = new Array(numVars);
      let feasible = true;

      for (let u = 0; u < numVars; u++) {
        if (u === chosenIdx || assignments[u] !== -1) {
          nextDomains[u] = domains[u];
          continue;
        }

        const otherVar = variables[u];

        if (otherVar.med.id === chosenVar.med.id) {
          const stepDiff = otherVar.doseIndex - chosenVar.doseIndex;
          const filtered =
            stepDiff > 0
              ? domains[u].filter((s) => s >= slot + stepDiff * chosenVar.minInterval)
              : domains[u].filter((s) => s <= slot - Math.abs(stepDiff) * chosenVar.minInterval);

          if (filtered.length === 0) {
            feasible = false;
            break;
          }
          nextDomains[u] = filtered;
        } else {
          const reqGap = gapsForChosen.get(otherVar.med.id);
          if (reqGap !== undefined) {
            const filtered = domains[u].filter((s) => Math.abs(s - slot) >= reqGap);
            if (filtered.length === 0) {
              feasible = false;
              break;
            }
            nextDomains[u] = filtered;
          } else {
            nextDomains[u] = domains[u];
          }
        }
      }

      if (!feasible) continue;

      // Atamayı uygula
      assignments[chosenIdx] = slot;
      const prevCount = alarmRefCount.get(slot) ?? 0;
      if (prevCount === 0) uniqueAlarms++;
      alarmRefCount.set(slot, prevCount + 1);
      const winScore = chosenVar.windowScoreBySlot.get(slot) ?? 0;
      assignedWindowScore += winScore;

      search(assignedCount + 1, nextDomains);

      // Geri al (backtrack)
      assignedWindowScore -= winScore;
      if (prevCount === 0) {
        alarmRefCount.delete(slot);
        uniqueAlarms--;
      } else {
        alarmRefCount.set(slot, prevCount);
      }
      assignments[chosenIdx] = -1;
    }
  }

  const initialDomains = variables.map((v) => v.baseDomain);
  search(0, initialDomains);

  if (!bestAssignment) {
    return null;
  }

  const resolvedAssignment: number[] = bestAssignment;
  const entries: AssignedDoseEntry[] = variables.map((v, idx) => ({
    medication: v.med,
    doseIndex: v.doseIndex,
    timeMinutes: resolvedAssignment[idx],
  }));

  return { entries, score: bestScore };
}

/** Çatışma nedeniyle tam çözüm çıkmadığında en fazla ilacı yerleştiren kısmi çözümü bulur */
function findBestPartialSolution(
  medications: Medication[],
  unaryDomains: Map<string, number[]>,
  routine: ParsedRoutine,
): { solution: SubsetSolution; unscheduled: Medication[] } {
  // 1. Önce tek bir ilacı çıkararak çözüm bulunabiliyor mu kontrol et (küçük/orta listeler için ideal)
  if (medications.length <= 12) {
    let bestDropSolution: SubsetSolution | null = null;
    let bestDropped: Medication | null = null;

    for (let i = medications.length - 1; i >= 0; i--) {
      const subset = medications.filter((_, idx) => idx !== i);
      const res = solveSubset(subset, unaryDomains, routine, 8_000);
      if (res && (!bestDropSolution || res.score > bestDropSolution.score)) {
        bestDropSolution = res;
        bestDropped = medications[i];
      }
    }

    if (bestDropSolution && bestDropped) {
      return {
        solution: bestDropSolution,
        unscheduled: [bestDropped],
      };
    }
  }

  // 2. Artımlı (greedy) alt küme inşası: daha az kısıtlı / öncelikli ilaçları sırayla dene
  const accepted: Medication[] = [];
  const rejected: Medication[] = [];
  let latestSolution: SubsetSolution = { entries: [], score: 0 };

  for (const med of medications) {
    const candidate = [...accepted, med];
    const res = solveSubset(candidate, unaryDomains, routine, 8_000);
    if (res) {
      accepted.push(med);
      latestSolution = res;
    } else {
      rejected.push(med);
    }
  }

  return {
    solution: latestSolution,
    unscheduled: rejected,
  };
}

/** Toplu çakışma sonucu yerleştirilemeyen ilaç için Türkçe tanı üretir */
function diagnoseCollectiveConflict(
  med: Medication,
  scheduledMeds: Medication[],
): ConflictDiagnostic {
  const conflicts: Array<{ name: string; gapMinutes: number; source: 'rule' | 'custom' }> = [];

  for (const other of scheduledMeds) {
    const req = getRequiredGap(med, other);
    if (req) {
      conflicts.push({
        name: other.name,
        gapMinutes: req.minGapMinutes,
        source: req.source,
      });
    }
  }

  if (conflicts.length > 0) {
    const conflictSummary = conflicts
      .map((c) => `${c.name} (en az ${formatDurationShort(c.gapMinutes)} ara)`)
      .join(', ');
    const hasCustom = conflicts.some((c) => c.source === 'custom');

    return {
      medicationId: med.id,
      medicationName: med.name,
      severity: 'error',
      message: `${med.name}, etkileşim ve öğün kısıtları nedeniyle mevcut plana yerleştirilemedi. Çakışan kurallar: ${conflictSummary}.`,
      suggestion: hasCustom
        ? 'Özel ayırma süresini azaltmayı, öğün saatlerini genişletmeyi veya çakışan ilaçlardan birinin öğün kuralını esnetmeyi deneyin.'
        : 'Öğün saatleri arasındaki boşluğu açın, çay/kahve saatlerini kaydırın veya çakışan ilaçlardan birinin öğün kuralını esnetin.',
    };
  }

  return {
    medicationId: med.id,
    medicationName: med.name,
    severity: 'error',
    message: `${med.name} diğer ilaçların kısıtlarıyla birlikte mevcut gün içine sığdırılamadı.`,
    suggestion: 'Uyanıklık aralığını veya öğün saatlerini genişletmeyi deneyin.',
  };
}

/** Verilen rutin ve ilaç listesi için çakışmasız günlük kullanım planı üretir */
export function solveSchedule(
  routine: Routine,
  medications: Medication[],
): ScheduleResult {
  const startedAt = performance.now();
  const totalDoses = medications.reduce((sum, m) => sum + m.dosesPerDay, 0);
  const { interactions: activeInteractions, synergies: activeSynergies } =
    analyzePlanInteractions(medications);

  if (medications.length === 0) {
    return {
      status: 'optimal',
      slots: [],
      allDoses: [],
      unscheduledMedicationIds: [],
      diagnostics: [],
      activeInteractions,
      activeSynergies,
      stats: {
        totalDoses: 0,
        scheduledDoses: 0,
        alarmCount: 0,
        synergyMatches: 0,
        score: 0,
        durationMs: Number((performance.now() - startedAt).toFixed(2)),
      },
    };
  }

  const parsedRoutine = parseRoutine(routine);
  if (!parsedRoutine) {
    return {
      status: 'impossible',
      slots: [],
      allDoses: [],
      unscheduledMedicationIds: medications.map((m) => m.id),
      diagnostics: [
        {
          severity: 'error',
          message: 'Uyanma ve uyuma saatleri geçersiz veya birbirine eşit.',
          suggestion: 'HH:MM biçiminde farklı uyanma ve uyuma saatleri girin (örn. 07:00 – 23:00).',
        },
      ],
      activeInteractions,
      activeSynergies,
      stats: {
        totalDoses,
        scheduledDoses: 0,
        alarmCount: 0,
        synergyMatches: 0,
        score: 0,
        durationMs: Number((performance.now() - startedAt).toFixed(2)),
      },
    };
  }

  const allSlots = generateCandidateSlots(parsedRoutine);
  const unaryDomains = new Map<string, number[]>();
  const unaryValidMeds: Medication[] = [];
  const diagnostics: ConflictDiagnostic[] = [];
  const unscheduledIds: string[] = [];

  // 1. Tekil kısıt ön-filtreleme
  for (const med of medications) {
    const valid = getUnaryValidSlots(med, allSlots, parsedRoutine);
    const minInterval = getMinDoseIntervalMinutes(med);
    const fitsMultiDose =
      valid.length > 0 &&
      (med.dosesPerDay === 1 ||
        valid[valid.length - 1] - valid[0] >= (med.dosesPerDay - 1) * minInterval);

    if (!fitsMultiDose) {
      unscheduledIds.push(med.id);
      diagnostics.push(diagnoseUnaryFailure(med, allSlots, parsedRoutine));
    } else {
      unaryDomains.set(med.id, valid);
      unaryValidMeds.push(med);
    }
  }

  // 2. Kısıt çözücüyü çalıştır
  let solution = solveSubset(unaryValidMeds, unaryDomains, parsedRoutine);

  if (!solution) {
    const partial = findBestPartialSolution(unaryValidMeds, unaryDomains, parsedRoutine);
    solution = partial.solution;

    const scheduledMedMap = new Map<string, Medication>();
    for (const entry of solution.entries) {
      scheduledMedMap.set(entry.medication.id, entry.medication);
    }
    const scheduledMeds = Array.from(scheduledMedMap.values());

    for (const failedMed of partial.unscheduled) {
      unscheduledIds.push(failedMed.id);
      diagnostics.push(diagnoseCollectiveConflict(failedMed, scheduledMeds));
    }
  }

  // 3. Çıktı gruplarını, rozetleri ve istatistikleri oluştur
  const entries = solution.entries;
  const allDoses: ScheduledDose[] = entries
    .map((entry) => ({
      medicationId: entry.medication.id,
      medicationName: entry.medication.name,
      dosage: entry.medication.dosage,
      category: entry.medication.category,
      doseIndex: entry.doseIndex,
      totalDoses: entry.medication.dosesPerDay,
      timeMinutes: entry.timeMinutes,
      timeLabel: formatMinutesToTime(entry.timeMinutes),
      mealRule: entry.medication.mealRule,
      badges: buildDoseBadges(entry, entries, parsedRoutine),
      notes: entry.medication.notes,
    }))
    .sort(
      (a, b) =>
        a.timeMinutes - b.timeMinutes ||
        a.medicationName.localeCompare(b.medicationName, 'tr-TR') ||
        a.doseIndex - b.doseIndex,
    );

  const slotMap = new Map<number, ScheduledDose[]>();
  for (const dose of allDoses) {
    const list = slotMap.get(dose.timeMinutes);
    if (list) {
      list.push(dose);
    } else {
      slotMap.set(dose.timeMinutes, [dose]);
    }
  }

  const slots: TimeSlotGroup[] = Array.from(slotMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([timeMinutes, doses]) => ({
      timeMinutes,
      timeLabel: formatMinutesToTime(timeMinutes),
      doses,
    }));

  // Aynı slota denk gelen sinerji çiftlerini say
  let synergyMatches = 0;
  for (const syn of activeSynergies) {
    const timesA = new Set(
      allDoses.filter((d) => d.medicationId === syn.medAId).map((d) => d.timeMinutes),
    );
    const hasMatch = allDoses.some(
      (d) => d.medicationId === syn.medBId && timesA.has(d.timeMinutes),
    );
    if (hasMatch) {
      synergyMatches++;
    }
  }

  const status: ScheduleResult['status'] =
    unscheduledIds.length === 0
      ? 'optimal'
      : allDoses.length > 0
        ? 'partial'
        : 'impossible';

  return {
    status,
    slots,
    allDoses,
    unscheduledMedicationIds: unscheduledIds,
    diagnostics,
    activeInteractions,
    activeSynergies,
    stats: {
      totalDoses,
      scheduledDoses: allDoses.length,
      alarmCount: slots.length,
      synergyMatches,
      score: Math.round(solution.score),
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
    },
  };
}
