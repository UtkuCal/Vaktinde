import { formatDurationShort } from '../engine/constraints';
import type { Routine, ScheduleResult } from '../engine/types';

interface FridgeCardProps {
  routine: Routine;
  result: ScheduleResult;
}

const WEEK_DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cts', 'Paz'];

export function FridgeCard({ routine, result }: FridgeCardProps) {
  const todayLabel = new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const mealParts: string[] = [];
  if (routine.meals.breakfast) mealParts.push(`Kahvaltı ${routine.meals.breakfast}`);
  if (routine.meals.lunch) mealParts.push(`Öğle ${routine.meals.lunch}`);
  if (routine.meals.dinner) mealParts.push(`Akşam ${routine.meals.dinner}`);

  return (
    <div className="print-only text-slate-900">
      <div className="border-2 border-slate-900 rounded-xl p-5 space-y-4">
        {/* Başlık */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Vaktinde — Buzdolabı Takip Kartı
            </h1>
            <p className="text-xs text-slate-700 mt-0.5">
              Uyanma {routine.wakeTime} · Uyuma {routine.sleepTime}
              {mealParts.length > 0 ? ` · ${mealParts.join(' · ')}` : ''}
              {routine.caffeineTimes.length > 0
                ? ` · Çay/Kahve: ${routine.caffeineTimes.join(', ')}`
                : ''}
            </p>
          </div>
          <div className="text-right text-xs text-slate-600 shrink-0">
            <div className="font-semibold text-slate-900">{todayLabel}</div>
            <div>
              {result.stats.alarmCount} saat · {result.stats.scheduledDoses} doz
            </div>
          </div>
        </header>

        {/* Haftalık İşaretleme Tablosu */}
        {result.slots.length === 0 ? (
          <p className="text-sm text-slate-600 py-4 text-center">
            Yazdırılacak zamanlanmış doz bulunmuyor.
          </p>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-800 bg-slate-100">
                <th className="py-2 px-2 font-bold w-16">Saat</th>
                <th className="py-2 px-2 font-bold">İlaç / Takviye &amp; Kurallar</th>
                {WEEK_DAYS.map((day) => (
                  <th key={day} className="py-2 px-1 text-center font-bold w-8">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {result.slots.map((slot) => (
                <tr key={slot.timeMinutes} className="break-inside-avoid">
                  <td className="py-2.5 px-2 align-top font-bold text-base tabular-nums">
                    {slot.timeLabel}
                  </td>
                  <td className="py-2.5 px-2 align-top space-y-1.5">
                    {slot.doses.map((dose) => (
                      <div key={`${dose.medicationId}-${dose.doseIndex}`}>
                        <div className="font-semibold text-sm text-slate-900">
                          {dose.medicationName}
                          {dose.dosage ? (
                            <span className="font-normal text-slate-700"> ({dose.dosage})</span>
                          ) : null}
                          {dose.totalDoses > 1 ? (
                            <span className="font-normal text-slate-600">
                              {' '}
                              — {dose.doseIndex + 1}/{dose.totalDoses}. doz
                            </span>
                          ) : null}
                        </div>
                        {dose.badges.length > 0 && (
                          <div className="text-[11px] text-slate-700">
                            {dose.badges.map((b) => b.label).join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </td>
                  {WEEK_DAYS.map((day) => (
                    <td key={day} className="py-2.5 px-1 align-middle text-center">
                      <span
                        className="inline-block w-4 h-4 border border-slate-700 rounded-xs"
                        aria-hidden="true"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Önemli Etkileşim Hatırlatmaları */}
        {result.activeInteractions.length > 0 && (
          <div className="border-t border-slate-300 pt-2.5 space-y-1">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
              Dikkat Edilen Etkileşim Aralıkları
            </h2>
            <ul className="text-[11px] text-slate-700 space-y-0.5 list-disc pl-4">
              {result.activeInteractions.map((inter) => (
                <li key={`${inter.ruleId}-${inter.medAId}-${inter.medBId}`}>
                  <strong>
                    {inter.medAName} ↔ {inter.medBName} (≥ {formatDurationShort(inter.minGapMinutes)}):
                  </strong>{' '}
                  {inter.explanation}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Sorumluluk Reddi */}
        <footer className="border-t border-slate-300 pt-2 text-[10px] text-slate-600 flex items-center justify-between gap-4">
          <span>
            Bu çizelge yalnızca kişisel zamanlama kolaylığı içindir; tıbbi tavsiye veya teşhis
            yerine geçmez. Hekim ve eczacınızın talimatı her zaman esastır.
          </span>
          <span className="font-semibold text-slate-800 shrink-0">vaktinde</span>
        </footer>
      </div>
    </div>
  );
}
