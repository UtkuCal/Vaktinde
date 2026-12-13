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
  { key: 'lunch', label: 'Öğle Yemeği', defaultTime: '13:00' },
  { key: 'dinner', label: 'Akşam Yemeği', defaultTime: '19:30' },
];

export function RoutinePanel({ routine, onChange }: RoutinePanelProps) {
  const [newCaffeineTime, setNewCaffeineTime] = useState('16:00');
  const [rememberedMeals, setRememberedMeals] = useState<
    Partial<Record<'breakfast' | 'lunch' | 'dinner', string>>
  >({});

  const updateMealTime = (key: 'breakfast' | 'lunch' | 'dinner', value: string | null) => {
    const current = routine.meals[key];
    if (value === null && current !== null) {
      setRememberedMeals((prev) => ({ ...prev, [key]: current }));
    } else if (value !== null) {
      setRememberedMeals((prev) => ({ ...prev, [key]: value }));
    }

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
    if (!trimmed || routine.caffeineTimes.includes(trimmed)) return;
    onChange({
      ...routine,
      caffeineTimes: [...routine.caffeineTimes, trimmed].sort(),
    });
  };

  const handleRemoveCaffeine = (time: string) => {
    onChange({
      ...routine,
      caffeineTimes: routine.caffeineTimes.filter((t) => t !== time),
    });
  };

  return (
    <section className="surface-panel rounded-2xl p-5 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
            <Sun className="w-4 h-4" />
          </span>
          <h2 className="text-[15px] font-bold tracking-tight text-[#182725]">
            Günlük Rutin
          </h2>
        </div>
        <span className="text-[11px] font-medium text-[#6B7E7B]">
          Uyanıklık · Öğün · Kafein
        </span>
      </div>

      {/* Uyanma & Uyuma */}
      <div className="grid grid-cols-2 gap-3">
        <label className="block rounded-xl bg-amber-50/75 border border-amber-200/70 px-3.5 py-2.5 focus-within:border-amber-400 transition-colors">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 mb-1">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            Uyanma
          </span>
          <input
            type="time"
            value={routine.wakeTime}
            onChange={(e) => onChange({ ...routine, wakeTime: e.target.value })}
            className="w-full bg-transparent font-clock text-base font-semibold text-[#182725] focus:outline-none"
          />
        </label>

        <label className="block rounded-xl bg-indigo-50/65 border border-indigo-200/70 px-3.5 py-2.5 focus-within:border-indigo-400 transition-colors">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 mb-1">
            <Moon className="w-3.5 h-3.5 text-indigo-500" />
            Uyuma
          </span>
          <input
            type="time"
            value={routine.sleepTime}
            onChange={(e) => onChange({ ...routine, sleepTime: e.target.value })}
            className="w-full bg-transparent font-clock text-base font-semibold text-[#182725] focus:outline-none"
          />
        </label>
      </div>

      {/* Öğün Saatleri */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#566966]">
          <Utensils className="w-3.5 h-3.5 text-teal-600" />
          Öğün Saatleri
        </div>
        <div className="divide-y divide-[#ECEAE4] rounded-xl bg-[#F7F5F0]/90 border border-[#E7E3DA] px-3.5">
          {MEAL_META.map(({ key, label, defaultTime }) => {
            const value = routine.meals[key];
            const isEnabled = value !== null;

            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    aria-label={`${label} öğününü ${isEnabled ? 'kapat' : 'aç'}`}
                    onClick={() =>
                      updateMealTime(
                        key,
                        isEnabled ? null : (rememberedMeals[key] ?? defaultTime),
                      )
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/30 ${
                      isEnabled ? 'bg-teal-600' : 'bg-[#D3CEC3]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                        isEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                  <span
                    className={`text-[13px] font-semibold transition-colors ${
                      isEnabled ? 'text-[#182725]' : 'text-[#8F9996]'
                    }`}
                  >
                    {label}
                  </span>
                </div>

                {isEnabled ? (
                  <input
                    type="time"
                    value={value}
                    onChange={(e) => updateMealTime(key, e.target.value)}
                    aria-label={`${label} saati`}
                    className="bg-transparent font-clock text-[13px] font-semibold text-[#233734] text-right focus:text-teal-700 focus:outline-none"
                  />
                ) : (
                  <span className="text-[11px] text-[#8F9996]">Atlanıyor</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Çay & Kahve Saatleri */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-orange-700">
            <Coffee className="w-3.5 h-3.5 text-orange-500" />
            Çay &amp; Kahve Saatleri
          </span>
          <span className="text-[11px] text-[#7A8A87]">Demir &amp; tiroid korunur</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {routine.caffeineTimes.length === 0 ? (
            <span className="text-xs text-[#8F9996]">Saat eklenmedi</span>
          ) : (
            routine.caffeineTimes.map((time) => (
              <span
                key={time}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-100/80 border border-orange-200 px-2.5 py-1 text-xs font-clock font-semibold text-orange-800"
              >
                <Coffee className="w-3 h-3 text-orange-500" />
                {time}
                <button
                  type="button"
                  onClick={() => handleRemoveCaffeine(time)}
                  className="text-orange-500 hover:text-orange-900 transition-colors"
                  aria-label={`${time} çay/kahve saatini kaldır`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))
          )}

          <div className="inline-flex items-center rounded-xl bg-[#F7F5F0] border border-[#E2DDD2] px-2.5 py-1 focus-within:border-orange-400 transition-colors">
            <input
              type="time"
              value={newCaffeineTime}
              onChange={(e) => setNewCaffeineTime(e.target.value)}
              aria-label="Yeni çay/kahve saati"
              className="compact-time bg-transparent font-clock text-xs font-semibold text-[#182725] focus:outline-none w-[44px]"
            />
            <button
              type="button"
              onClick={handleAddCaffeine}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-orange-700 hover:text-orange-900 pl-2 ml-1.5 border-l border-[#DFD9CE] transition-colors"
            >
              <Plus className="w-3 h-3" />
              Ekle
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
