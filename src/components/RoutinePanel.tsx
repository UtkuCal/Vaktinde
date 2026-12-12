import { useState } from 'react';
import { Coffee, Moon, Plus, Sun, Utensils, X } from 'lucide-react';
import type { Routine } from '../engine/types';

interface RoutinePanelProps {
  routine: Routine;
  onChange: (next: Routine) => void;
}

const MEAL_META: Array<{
  key: 'breakfast' | 'lunch' | 'dinner';
  label: string;
  defaultTime: string;
}> = [
  { key: 'breakfast', label: 'Kahvaltı', defaultTime: '08:30' },
  { key: 'lunch', label: 'Öğle', defaultTime: '13:00' },
  { key: 'dinner', label: 'Akşam', defaultTime: '19:30' },
];

export function RoutinePanel({ routine, onChange }: RoutinePanelProps) {
  const [newCaffeineTime, setNewCaffeineTime] = useState('16:00');

  const updateMealTime = (key: 'breakfast' | 'lunch' | 'dinner', value: string | null) => {
    onChange({
      ...routine,
      meals: {
        ...routine.meals,
        [key]: value,
      },
    });
  };

  const handleAddCaffeine = () => {
    const trimmed = newCaffeineTime.trim();
    if (!trimmed) return;
    if (routine.caffeineTimes.includes(trimmed)) return;
    const nextTimes = [...routine.caffeineTimes, trimmed].sort();
    onChange({
      ...routine,
      caffeineTimes: nextTimes,
    });
  };

  const handleRemoveCaffeine = (time: string) => {
    onChange({
      ...routine,
      caffeineTimes: routine.caffeineTimes.filter((t) => t !== time),
    });
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">1. Günlük Rutininiz</h2>
          <p className="text-xs text-slate-500">
            Uyanma, öğün ve çay/kahve saatlerinize göre güvenli boşluklar hesaplanır.
          </p>
        </div>
      </div>

      {/* Uyanma & Uyuma */}
      <div className="grid grid-cols-2 gap-3">
        <label className="block rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            Uyanma Saati
          </span>
          <input
            type="time"
            value={routine.wakeTime}
            onChange={(e) => onChange({ ...routine, wakeTime: e.target.value })}
            className="w-full bg-transparent text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
          />
        </label>

        <label className="block rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1">
            <Moon className="w-3.5 h-3.5 text-indigo-500" />
            Uyuma Saati
          </span>
          <input
            type="time"
            value={routine.sleepTime}
            onChange={(e) => onChange({ ...routine, sleepTime: e.target.value })}
            className="w-full bg-transparent text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
          />
        </label>
      </div>

      {/* Öğün Saatleri (açılıp kapatılabilir) */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Utensils className="w-3.5 h-3.5 text-teal-600" />
          Öğün Saatleri (Opsiyonel)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {MEAL_META.map(({ key, label, defaultTime }) => {
            const value = routine.meals[key];
            const isEnabled = value !== null;

            return (
              <div
                key={key}
                className={`rounded-xl border px-3 py-2.5 transition-colors ${
                  isEnabled
                    ? 'bg-white border-slate-200'
                    : 'bg-slate-50/70 border-dashed border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-medium text-slate-700">{label}</span>
                  <button
                    type="button"
                    onClick={() => updateMealTime(key, isEnabled ? null : defaultTime)}
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full transition-colors ${
                      isEnabled
                        ? 'bg-teal-50 text-teal-700 hover:bg-teal-100'
                        : 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'
                    }`}
                    aria-label={`${label} öğününü ${isEnabled ? 'kapat' : 'aç'}`}
                  >
                    {isEnabled ? 'Açık' : 'Kapalı'}
                  </button>
                </div>

                {isEnabled ? (
                  <input
                    type="time"
                    value={value}
                    onChange={(e) => updateMealTime(key, e.target.value)}
                    aria-label={`${label} saati`}
                    className="w-full text-sm font-semibold text-slate-900 tabular-nums bg-transparent focus:outline-none"
                  />
                ) : (
                  <p className="text-xs text-slate-400 py-0.5">Bu öğün atlanıyor</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Çay / Kahve Saatleri */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Coffee className="w-3.5 h-3.5 text-amber-600" />
            Çay &amp; Kahve Saatleri
          </span>
          <span className="text-[11px] text-slate-400">Demir ve tiroid için korunur</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {routine.caffeineTimes.length === 0 ? (
            <span className="text-xs text-slate-400">Henüz çay/kahve saati eklenmedi.</span>
          ) : (
            routine.caffeineTimes.map((time) => (
              <span
                key={time}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-xs font-semibold text-amber-800 tabular-nums"
              >
                <Coffee className="w-3 h-3" />
                {time}
                <button
                  type="button"
                  onClick={() => handleRemoveCaffeine(time)}
                  className="rounded-full p-0.5 text-amber-600 hover:bg-amber-200/60 hover:text-amber-900"
                  aria-label={`${time} çay/kahve saatini kaldır`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="time"
            value={newCaffeineTime}
            onChange={(e) => setNewCaffeineTime(e.target.value)}
            aria-label="Yeni çay/kahve saati"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddCaffeine}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Saat Ekle
          </button>
        </div>
      </div>
    </section>
  );
}
