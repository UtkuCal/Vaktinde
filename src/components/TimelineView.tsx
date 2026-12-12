import { useMemo } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Printer,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import {
  formatDurationShort,
  formatMinutesToTime,
  parseRoutine,
} from '../engine/constraints';
import type {
  DoseBadge,
  Routine,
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

function getBadgeStyle(type: DoseBadge['type']): string {
  switch (type) {
    case 'synergy':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    case 'caffeine':
      return 'bg-amber-50 text-amber-800 border-amber-200/80';
    case 'separation':
      return 'bg-sky-50 text-sky-800 border-sky-200/80';
    case 'meal':
      return 'bg-teal-50 text-teal-800 border-teal-200/80';
    case 'interval':
      return 'bg-violet-50 text-violet-700 border-violet-200/80';
    case 'window':
      return 'bg-slate-100 text-slate-600 border-slate-200/80';
  }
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
  const timelineItems = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [];

    for (const slot of result.slots) {
      items.push({ kind: 'slot', timeMinutes: slot.timeMinutes, slot });
    }

    const parsed = parseRoutine(routine);
    if (parsed && result.slots.length > 0) {
      for (const meal of parsed.mealList) {
        items.push({
          kind: 'marker',
          timeMinutes: meal.time,
          timeLabel: formatMinutesToTime(meal.time),
          markerType: 'meal',
          label: meal.label,
        });
      }
      for (const caf of parsed.caffeineTimes) {
        items.push({
          kind: 'marker',
          timeMinutes: caf,
          timeLabel: formatMinutesToTime(caf),
          markerType: 'caffeine',
          label: 'Çay / Kahve',
        });
      }
    }

    // Aynı dakikada öğün işareti ilacın hemen üstünde görünsün
    items.sort((a, b) => {
      if (a.timeMinutes !== b.timeMinutes) return a.timeMinutes - b.timeMinutes;
      if (a.kind === b.kind) return 0;
      return a.kind === 'marker' ? -1 : 1;
    });

    return items;
  }, [routine, result.slots]);

  const canExport = result.slots.length > 0;

  return (
    <section className="space-y-4">
      {/* Üst Özet ve Aksiyon Kartı */}
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-slate-900">Günlük Kullanım Planınız</h2>
              {hasMedications && result.status === 'optimal' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Çakışmasız
                </span>
              )}
              {hasMedications && result.status === 'partial' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Kısmi Çözüm
                </span>
              )}
              {hasMedications && result.status === 'impossible' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Çakışma Var
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {hasMedications
                ? 'Tüm etkileşim aralıkları, öğün kuralları ve çay/kahve koruması otomatik hesaplandı.'
                : 'Başlamak için soldan ilaç ekleyin veya yukarıdan tek tıkla örnek senaryo seçin.'}
            </p>
          </div>

          {/* Dışa Aktarım Aksiyonları */}
          {canExport && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onDownloadIcs}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 transition-colors"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                .ics Takvime Aktar
              </button>
              <button
                type="button"
                onClick={onCopyShareLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Link Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    Linkle Paylaş
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                Buzdolabı Kartı
              </button>
            </div>
          )}
        </div>

        {/* İstatistik Şeridi */}
        {hasMedications && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Alarm Sayısı</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-teal-600" />
                {result.stats.alarmCount}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Yerleşen Doz</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {result.stats.scheduledDoses}
                <span className="text-xs font-medium text-slate-400">
                  {' '}
                  / {result.stats.totalDoses}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Sinerji Eşleşmesi</div>
              <div className="text-lg font-bold text-emerald-700 tabular-nums flex items-center gap-1">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                {result.stats.synergyMatches}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">Korunan Etkileşim</div>
              <div className="text-lg font-bold text-sky-700 tabular-nums flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-sky-600" />
                {result.activeInteractions.length}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Çakışma / Tanı Uyarıları */}
      {result.diagnostics.length > 0 && (
        <div className="space-y-2.5">
          {result.diagnostics.map((diag, idx) => (
            <div
              key={`${diag.medicationId ?? 'global'}-${idx}`}
              className="rounded-2xl border border-rose-200 bg-rose-50/90 p-4 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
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

      {/* Görsel Zaman Çizelgesi */}
      {!hasMedications ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-10 text-center space-y-2">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-800">Planınız burada görünecek</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            İlaç ve takviyelerinizi eklediğiniz anda Vaktinde çakışmaları, çay/kahve saatlerini ve
            öğün kurallarını çözerek en az alarmlı günlük takviminizi çıkarır.
          </p>
        </div>
      ) : result.slots.length === 0 ? null : (
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5">
          <div className="relative space-y-3">
            {/* Dikey zaman çizgisi */}
            <div
              className="hidden sm:block absolute left-[4.35rem] top-3 bottom-3 w-px bg-slate-200"
              aria-hidden="true"
            />

            {timelineItems.map((item, idx) => {
              if (item.kind === 'marker') {
                const isMeal = item.markerType === 'meal';
                return (
                  <div
                    key={`marker-${item.markerType}-${item.timeMinutes}-${idx}`}
                    className="relative flex items-center gap-3 sm:gap-5 py-0.5"
                  >
                    <div className="w-14 shrink-0 text-right text-xs font-medium text-slate-400 tabular-nums">
                      {item.timeLabel}
                    </div>
                    <div
                      className={`hidden sm:flex relative z-10 w-3 h-3 rounded-full border-2 bg-white shrink-0 ${
                        isMeal ? 'border-teal-400' : 'border-amber-400'
                      }`}
                    />
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                        isMeal
                          ? 'bg-slate-50 text-slate-600 border-slate-200/80'
                          : 'bg-amber-50/70 text-amber-800 border-amber-200/70'
                      }`}
                    >
                      {isMeal ? (
                        <Utensils className="w-3 h-3 text-teal-600" />
                      ) : (
                        <Coffee className="w-3 h-3 text-amber-600" />
                      )}
                      {item.label}
                    </div>
                  </div>
                );
              }

              const { slot } = item;
              return (
                <div
                  key={`slot-${slot.timeMinutes}`}
                  className="relative flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-5"
                >
                  {/* Saat kolonu */}
                  <div className="sm:w-14 shrink-0 sm:text-right sm:pt-3 flex items-center sm:block gap-2">
                    <span className="text-base font-bold text-teal-700 tabular-nums">
                      {slot.timeLabel}
                    </span>
                    <span className="sm:hidden text-[11px] font-medium text-slate-400">
                      ({slot.doses.length} kalem)
                    </span>
                  </div>

                  {/* Zaman çizgisi noktası */}
                  <div
                    className="hidden sm:flex relative z-10 mt-3.5 w-3.5 h-3.5 rounded-full bg-teal-600 ring-4 ring-teal-50 shrink-0 -ml-[1px]"
                    aria-hidden="true"
                  />

                  {/* Doz kartları grubu */}
                  <div className="flex-1 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-2.5">
                    {slot.doses.map((dose) => (
                      <div
                        key={`${dose.medicationId}-${dose.doseIndex}`}
                        className="rounded-xl bg-white border border-slate-200/80 p-3 space-y-2 shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-900">
                              {dose.medicationName}
                            </span>
                            {dose.dosage && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                {dose.dosage}
                              </span>
                            )}
                            {dose.totalDoses > 1 && (
                              <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                                {dose.doseIndex + 1}/{dose.totalDoses}. doz
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-slate-400">
                            {CATEGORY_LABELS[dose.category]}
                          </span>
                        </div>

                        {dose.badges.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {dose.badges.map((badge, badgeIdx) => (
                              <span
                                key={`${badge.type}-${badgeIdx}`}
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${getBadgeStyle(badge.type)}`}
                              >
                                {badge.label}
                              </span>
                            ))}
                          </div>
                        )}

                        {dose.notes && (
                          <p className="text-[11px] text-slate-500 leading-relaxed">{dose.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Aktif Sinerji ve Etkileşim Açıklama Kartları */}
      {(result.activeSynergies.length > 0 || result.activeInteractions.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {result.activeSynergies.length > 0 && (
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Pozitif Sinerjiler ({result.activeSynergies.length})
              </h3>
              <ul className="space-y-2">
                {result.activeSynergies.map((syn) => (
                  <li key={`${syn.ruleId}-${syn.medAId}-${syn.medBId}`} className="text-xs">
                    <div className="font-semibold text-emerald-900">{syn.title}</div>
                    <p className="text-emerald-800/85 text-[11px] leading-relaxed">
                      {syn.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.activeInteractions.length > 0 && (
            <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-sky-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-sky-600" />
                Korunan Etkileşim Aralıkları ({result.activeInteractions.length})
              </h3>
              <ul className="space-y-2">
                {result.activeInteractions.map((inter) => (
                  <li
                    key={`${inter.ruleId}-${inter.medAId}-${inter.medBId}`}
                    className="text-xs"
                  >
                    <div className="font-semibold text-sky-950 flex items-center gap-1.5 flex-wrap">
                      <span>
                        {inter.medAName} ↔ {inter.medBName}
                      </span>
                      <span className="rounded-full bg-white/80 border border-sky-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                        ≥ {formatDurationShort(inter.minGapMinutes)}
                      </span>
                    </div>
                    <p className="text-sky-900/80 text-[11px] leading-relaxed">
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
