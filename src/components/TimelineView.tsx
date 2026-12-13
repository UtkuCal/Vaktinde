import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Clock,
  Coffee,
  Printer,
  Share2,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import {
  formatDurationShort,
  formatMinutesToTime,
  MINUTES_PER_DAY,
  parseRoutine,
} from '../engine/constraints';
import type {
  DoseBadge,
  MedicationCategory,
  Routine,
  ScheduledDose,
  ScheduleResult,
  TimeSlotGroup,
} from '../engine/types';

interface TimelineViewProps {
  routine: Routine;
  result: ScheduleResult;
  hasMedications: boolean;
  shareCopied: boolean;
  onDownloadIcs: () => void;
  onCopyShareLink: () => void;
  onPrint: () => void;
}

type TimelineItem =
  | { kind: 'slot'; timeMinutes: number; slot: TimeSlotGroup }
  | {
      kind: 'marker';
      timeMinutes: number;
      timeLabel: string;
      markerType: 'meal' | 'caffeine';
      label: string;
    };

const CATEGORY_RAIL_COLOR: Record<MedicationCategory, string> = {
  vitamin_mineral: 'bg-amber-400',
  tiroid_sabah: 'bg-sky-500',
  mide_sindirim: 'bg-emerald-500',
  antibiyotik: 'bg-rose-400',
  agri_alerji: 'bg-violet-500',
  kronik: 'bg-orange-400',
  ozel: 'bg-teal-500',
};

function getDayPartMeta(minutes: number): { label: string; colorClass: string } {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (m < 11 * 60 + 30) return { label: 'Sabah', colorClass: 'text-amber-600' };
  if (m < 17 * 60) return { label: 'Öğle', colorClass: 'text-sky-600' };
  if (m < 21 * 60 + 30) return { label: 'Akşam', colorClass: 'text-orange-600' };
  return { label: 'Gece', colorClass: 'text-violet-600' };
}

function getBadgeStyle(type: DoseBadge['type']): string {
  switch (type) {
    case 'synergy':
      return 'bg-emerald-100/85 text-emerald-800 border border-emerald-200/80';
    case 'caffeine':
      return 'bg-orange-100/85 text-orange-800 border border-orange-200/80';
    case 'separation':
      return 'bg-sky-100/85 text-sky-800 border border-sky-200/80';
    case 'meal':
      return 'bg-teal-100/80 text-teal-800 border border-teal-200/80';
    case 'interval':
      return 'bg-violet-100/85 text-violet-800 border border-violet-200/80';
    case 'window':
      return 'bg-[#F0EDE6] text-[#4E615E] border border-[#E2DDD2]';
  }
}

function getDisplayBadges(dose: ScheduledDose): DoseBadge[] {
  const hasMeal = dose.badges.some((b) => b.type === 'meal');
  const filtered: DoseBadge[] = [];
  let separationCount = 0;

  for (const badge of dose.badges) {
    if (badge.type === 'window' && hasMeal) continue;
    if (badge.type === 'separation') {
      if (separationCount >= 2) continue;
      separationCount++;
    }
    filtered.push(badge);
  }

  return filtered;
}

function clampPercent(value: number): number {
  return Math.max(4, Math.min(96, value));
}

export function TimelineView({
  routine,
  result,
  hasMedications,
  shareCopied,
  onDownloadIcs,
  onCopyShareLink,
  onPrint,
}: TimelineViewProps) {
  const [focusedSlotMinutes, setFocusedSlotMinutes] = useState<number | null>(null);

  const parsedRoutine = useMemo(() => parseRoutine(routine), [routine]);

  const timelineItems = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [];

    for (const slot of result.slots) {
      items.push({ kind: 'slot', timeMinutes: slot.timeMinutes, slot });
    }

    if (parsedRoutine && result.slots.length > 0) {
      for (const meal of parsedRoutine.mealList) {
        items.push({
          kind: 'marker',
          timeMinutes: meal.time,
          timeLabel: formatMinutesToTime(meal.time),
          markerType: 'meal',
          label: meal.label,
        });
      }
      for (const caf of parsedRoutine.caffeineTimes) {
        items.push({
          kind: 'marker',
          timeMinutes: caf,
          timeLabel: formatMinutesToTime(caf),
          markerType: 'caffeine',
          label: 'Çay / Kahve',
        });
      }
    }

    items.sort((a, b) => {
      if (a.timeMinutes !== b.timeMinutes) return a.timeMinutes - b.timeMinutes;
      if (a.kind === b.kind) return 0;
      return a.kind === 'marker' ? -1 : 1;
    });

    return items;
  }, [parsedRoutine, result.slots]);

  const canExport = result.slots.length > 0;

  const toPosition = (minutes: number): number => {
    if (!parsedRoutine) return 0;
    const span = Math.max(1, parsedRoutine.end - parsedRoutine.start);
    return clampPercent(((minutes - parsedRoutine.start) / span) * 100);
  };

  const positionedSlots = useMemo(() => {
    if (!parsedRoutine) return [];
    const span = Math.max(1, parsedRoutine.end - parsedRoutine.start);
    const MIN_LABEL_GAP_PCT = 10;
    let lastLowerPct = -Infinity;
    let lastUpperPct = -Infinity;

    return result.slots.map((slot) => {
      const pct = clampPercent(((slot.timeMinutes - parsedRoutine.start) / span) * 100);
      let tier: 0 | 1;
      if (pct - lastLowerPct >= MIN_LABEL_GAP_PCT) {
        tier = 0;
        lastLowerPct = pct;
      } else if (pct - lastUpperPct >= MIN_LABEL_GAP_PCT) {
        tier = 1;
        lastUpperPct = pct;
      } else {
        tier = lastLowerPct <= lastUpperPct ? 0 : 1;
        if (tier === 0) lastLowerPct = pct;
        else lastUpperPct = pct;
      }
      return { slot, pct, tier };
    });
  }, [parsedRoutine, result.slots]);

  const handleJumpToSlot = (timeMinutes: number) => {
    setFocusedSlotMinutes(timeMinutes);
    const el = document.getElementById(`timeline-slot-${timeMinutes}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      setFocusedSlotMinutes((prev) => (prev === timeMinutes ? null : prev));
    }, 1800);
  };

  return (
    <section className="space-y-4">
      <div className="surface-panel rounded-2xl overflow-hidden">
        {/* Başlık, Canlı Durum & Aksiyonlar */}
        <div className="p-5 sm:p-6 space-y-5 border-b border-[#ECEAE4]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold tracking-[-0.02em] text-[#182725]">
                  Günlük Kullanım Planı
                </h2>
                {hasMedications && result.status === 'optimal' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Çakışmasız
                  </span>
                )}
                {hasMedications && result.status === 'partial' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Kısmi Çözüm
                  </span>
                )}
                {hasMedications && result.status === 'impossible' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    Çakışma Var
                  </span>
                )}
              </div>

              {hasMedications ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5E706D]">
                  <span>
                    <strong className="font-clock font-bold text-[#182725]">
                      {result.stats.alarmCount}
                    </strong>{' '}
                    alarm
                  </span>
                  <span className="text-[#CBC5B9]">·</span>
                  <span>
                    <strong className="font-clock font-bold text-[#182725]">
                      {result.stats.scheduledDoses}/{result.stats.totalDoses}
                    </strong>{' '}
                    doz
                  </span>
                  <span className="text-[#CBC5B9]">·</span>
                  <span>
                    <strong className="font-clock font-bold text-emerald-700">
                      {result.stats.synergyMatches}
                    </strong>{' '}
                    sinerji
                  </span>
                  <span className="text-[#CBC5B9]">·</span>
                  <span>
                    <strong className="font-clock font-bold text-sky-700">
                      {result.activeInteractions.length}
                    </strong>{' '}
                    korunan aralık
                  </span>
                </div>
              ) : (
                <p className="text-xs text-[#6B7E7B]">
                  Soldan ilaç ekleyin veya üstteki örnek senaryolardan birini seçin.
                </p>
              )}
            </div>

            {canExport && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadIcs}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] shadow-xs transition-colors"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  .ics Aktar
                </button>
                <button
                  type="button"
                  onClick={onCopyShareLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DFDAD0] px-3 py-2 text-xs font-semibold text-[#233734] hover:border-teal-400 hover:text-teal-800 transition-colors"
                >
                  {shareCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Kopyalandı</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      Paylaş
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onPrint}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DFDAD0] px-3 py-2 text-xs font-semibold text-[#233734] hover:border-teal-400 hover:text-teal-800 transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Yazdır
                </button>
              </div>
            )}
          </div>

          {/* Güneşli Gün Işığı Geçişli Ritim Çubuğu */}
          {parsedRoutine && result.slots.length > 0 && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-50/90 via-sky-50/75 to-violet-50/85 border border-amber-200/50 px-4 pt-3.5 pb-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-clock font-semibold">
                <span className="text-amber-700">{routine.wakeTime}</span>
                <span className="font-sans text-[10px] font-bold uppercase tracking-[0.14em] text-[#5B706C]">
                  Günlük Ritim
                </span>
                <span className="text-violet-700">{routine.sleepTime}</span>
              </div>

              <div className="px-2">
                <div className="relative h-16">
                  {/* Sabah (amber) → Öğle (gök mavisi) → Akşam (lavanta) canlı geçişli ray */}
                  <div className="absolute left-0 right-0 top-[38px] h-2 -translate-y-1/2 rounded-full bg-gradient-to-r from-amber-300 via-sky-300 to-violet-300" />

                  {/* Üst hat: 2 kademeli çakışmasız saat etiketleri + canlı petrol düğümler */}
                  {positionedSlots.map(({ slot, pct, tier }) => (
                    <button
                      key={`bar-${slot.timeMinutes}`}
                      type="button"
                      onClick={() => handleJumpToSlot(slot.timeMinutes)}
                      style={{ left: `${pct}%` }}
                      title={`${slot.timeLabel}: ${slot.doses.map((d) => d.medicationName).join(' + ')}`}
                      className="group absolute top-0 bottom-0 -translate-x-1/2 focus:outline-none"
                    >
                      {tier === 1 && (
                        <span
                          className="absolute z-0 left-1/2 -translate-x-1/2 top-[12px] h-[22px] w-px bg-teal-600/35 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}

                      <span
                        className={`absolute left-1/2 -translate-x-1/2 font-clock text-[10px] font-bold text-[#0F766E] group-hover:text-[#0B4F4A] whitespace-nowrap leading-none transition-colors rounded-xs px-0.5 ${
                          tier === 1
                            ? 'top-0 z-10'
                            : 'top-[15px] z-20 bg-[#FCF9F0]/90'
                        }`}
                      >
                        {slot.timeLabel}
                      </span>

                      <span className="absolute z-10 left-1/2 top-[38px] -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#0F766E] ring-[3px] ring-white shadow-xs group-hover:scale-125 transition-transform" />
                    </button>
                  ))}

                  {/* Alt hat: Uyanıklık aralığındaki öğün elmasları */}
                  {parsedRoutine.mealList
                    .filter((meal) => meal.time >= parsedRoutine.start && meal.time <= parsedRoutine.end)
                    .map((meal) => (
                      <div
                        key={meal.key}
                        style={{ left: `${toPosition(meal.time)}%` }}
                        title={`${meal.label} (${formatMinutesToTime(meal.time)})`}
                        className="absolute top-[52px] -translate-x-1/2 flex flex-col items-center pointer-events-none"
                      >
                        <span className="w-2 h-2 rotate-45 bg-sky-500 ring-1 ring-white" />
                      </div>
                    ))}

                  {/* Alt hat: Uyanıklık aralığındaki çay / kahve noktaları */}
                  {parsedRoutine.caffeineTimes
                    .filter((caf) => caf >= parsedRoutine.start && caf <= parsedRoutine.end)
                    .map((caf) => (
                      <div
                        key={`caf-${caf}`}
                        style={{ left: `${toPosition(caf)}%` }}
                        title={`Çay / Kahve (${formatMinutesToTime(caf)})`}
                        className="absolute top-[52px] -translate-x-1/2 flex flex-col items-center pointer-events-none"
                      >
                        <span className="w-2 h-2 rounded-full bg-orange-500 ring-1 ring-white" />
                      </div>
                    ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-medium text-[#5B706C] pt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0F766E]" />
                  İlaç / Takviye
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rotate-45 bg-sky-500" />
                  Öğün
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-orange-500" />
                  Çay / Kahve
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Çakışma / Tanı Uyarıları */}
        {result.diagnostics.length > 0 && (
          <div className="px-5 sm:px-6 pt-4 space-y-2.5">
            {result.diagnostics.map((diag, idx) => (
              <div
                key={`${diag.medicationId ?? 'global'}-${idx}`}
                className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs"
              >
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-rose-900">{diag.message}</p>
                  {diag.suggestion && (
                    <p className="text-rose-700">
                      <strong>Öneri:</strong> {diag.suggestion}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Ferah Takvim Akışı */}
        {!hasMedications ? (
          <div className="px-6 py-16 text-center space-y-2.5">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[#182725]">Planınız burada oluşacak</h3>
            <p className="text-xs text-[#6B7E7B] max-w-sm mx-auto leading-relaxed">
              İlaç ve takviyelerinizi eklediğiniz anda etkileşim aralıkları, öğün kuralları ve
              çay/kahve koruması otomatik çözülerek sıralanır.
            </p>
          </div>
        ) : result.slots.length === 0 ? null : (
          <div className="divide-y divide-[#ECEAE4]">
            {timelineItems.map((item, idx) => {
              if (item.kind === 'marker') {
                const isCaffeine = item.markerType === 'caffeine';
                return (
                  <div
                    key={`marker-${item.markerType}-${item.timeMinutes}-${idx}`}
                    className={`flex items-center gap-4 px-5 sm:px-6 py-2 ${
                      isCaffeine ? 'bg-orange-50/70' : 'bg-[#F7F5F0]/80'
                    }`}
                  >
                    <span
                      className={`w-16 shrink-0 font-clock text-xs font-semibold ${
                        isCaffeine ? 'text-orange-700' : 'text-sky-700'
                      }`}
                    >
                      {item.timeLabel}
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                      {isCaffeine ? (
                        <>
                          <Coffee className="w-3.5 h-3.5 text-orange-500" />
                          <span className="text-orange-800">{item.label}</span>
                        </>
                      ) : (
                        <>
                          <Utensils className="w-3.5 h-3.5 text-sky-500" />
                          <span className="text-[#4B5F5C]">{item.label}</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              const { slot } = item;
              const isFocused = focusedSlotMinutes === slot.timeMinutes;
              const dayPart = getDayPartMeta(slot.timeMinutes);

              return (
                <div
                  id={`timeline-slot-${slot.timeMinutes}`}
                  key={`slot-${slot.timeMinutes}`}
                  className={`flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-5 px-5 sm:px-6 py-5 transition-colors ${
                    isFocused ? 'bg-teal-50/80' : 'hover:bg-white/60'
                  }`}
                >
                  {/* Sol Saat & Renkli Günün Bölümü */}
                  <div className="sm:w-16 shrink-0 flex items-baseline sm:block gap-2">
                    <div className="font-clock text-xl font-bold tracking-tight text-[#0F766E] leading-tight">
                      {slot.timeLabel}
                    </div>
                    <div className={`text-[11px] font-semibold sm:mt-0.5 ${dayPart.colorClass}`}>
                      {dayPart.label}
                    </div>
                  </div>

                  {/* Sağ Doz Blokları */}
                  <div className="flex-1 space-y-4">
                    {slot.doses.map((dose, dosePos) => {
                      const visibleBadges = getDisplayBadges(dose);
                      return (
                        <div
                          key={`${dose.medicationId}-${dose.doseIndex}`}
                          className={`relative pl-3.5 ${
                            dosePos > 0 ? 'pt-3.5 border-t border-[#ECEAE4]' : ''
                          }`}
                        >
                          <span
                            className={`absolute left-0 ${
                              dosePos > 0 ? 'top-3.5' : 'top-0.5'
                            } bottom-0.5 w-1 rounded-full ${CATEGORY_RAIL_COLOR[dose.category]}`}
                            aria-hidden="true"
                          />

                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="text-[15px] font-bold text-[#182725]">
                                {dose.medicationName}
                              </span>
                              {dose.dosage && (
                                <span className="text-xs font-medium text-[#6B7E7B]">
                                  {dose.dosage}
                                </span>
                              )}
                              {dose.totalDoses > 1 && (
                                <span className="font-clock text-[11px] font-semibold text-violet-700">
                                  {dose.doseIndex + 1}/{dose.totalDoses}. doz
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-medium text-[#7A8A87]">
                              {CATEGORY_LABELS[dose.category]}
                            </span>
                          </div>

                          {visibleBadges.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {visibleBadges.map((badge, badgeIdx) => (
                                <span
                                  key={`${badge.type}-${badgeIdx}`}
                                  className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-semibold ${getBadgeStyle(badge.type)}`}
                                >
                                  {badge.label}
                                </span>
                              ))}
                            </div>
                          )}

                          {dose.notes && (
                            <p className="mt-1.5 text-xs text-[#546764] leading-relaxed">
                              {dose.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pozitif Sinerji & Korunan Etkileşim Özeti */}
      {(result.activeSynergies.length > 0 || result.activeInteractions.length > 0) && (
        <div className="surface-panel rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          {result.activeSynergies.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                Pozitif Sinerjiler ({result.activeSynergies.length})
              </h3>
              <ul className="space-y-2.5 divide-y divide-[#ECEAE4]">
                {result.activeSynergies.map((syn) => (
                  <li
                    key={`${syn.ruleId}-${syn.medAId}-${syn.medBId}`}
                    className="pt-2.5 first:pt-0 text-xs"
                  >
                    <div className="font-semibold text-[#182725]">{syn.title}</div>
                    <p className="text-[#5E706D] text-[11px] leading-relaxed mt-0.5">
                      {syn.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.activeInteractions.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-sky-800 flex items-center gap-1.5">
                <span className="w-6 h-6 rounded-lg bg-sky-100 text-sky-600 flex items-center justify-center">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                Korunan Etkileşim Aralıkları ({result.activeInteractions.length})
              </h3>
              <ul className="space-y-2.5 divide-y divide-[#ECEAE4]">
                {result.activeInteractions.map((inter) => (
                  <li
                    key={`${inter.ruleId}-${inter.medAId}-${inter.medBId}`}
                    className="pt-2.5 first:pt-0 text-xs"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-[#182725]">
                        {inter.medAName} ↔ {inter.medBName}
                      </span>
                      <span className="font-clock text-[11px] font-bold text-sky-700 shrink-0">
                        ≥ {formatDurationShort(inter.minGapMinutes)}
                      </span>
                    </div>
                    <p className="text-[#5E706D] text-[11px] leading-relaxed mt-0.5">
                      {inter.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
