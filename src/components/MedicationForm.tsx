import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Pill,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  createMedicationFromCatalog,
  searchCatalog,
} from '../data/catalog';
import type {
  CatalogItem,
  CustomSeparation,
  MealRule,
  Medication,
  MedicationCategory,
  TimePreference,
} from '../engine/types';

interface MedicationFormProps {
  medications: Medication[];
  onChange: (next: Medication[]) => void;
}

const MEAL_RULE_LABELS: Record<MealRule, string> = {
  empty: 'Aç karnına',
  before_meal: 'Öğünden 30–60 dk önce',
  with_food: 'Tok karnına',
  any: 'Aç/tok fark etmez',
};

const WINDOW_LABELS: Record<TimePreference, string> = {
  any: 'Fark etmez',
  before_breakfast: 'Kahvaltı öncesi',
  morning: 'Sabah',
  midday: 'Öğle',
  evening: 'Akşam',
  bedtime: 'Yatmadan önce',
};

const CATALOG_CATEGORIES: Array<Exclude<MedicationCategory, 'ozel'>> = [
  'vitamin_mineral',
  'tiroid_sabah',
  'mide_sindirim',
  'antibiyotik',
  'agri_alerji',
  'kronik',
];

const CATEGORY_ICON_STYLE: Record<MedicationCategory, string> = {
  vitamin_mineral: 'bg-amber-100 text-amber-600',
  tiroid_sabah: 'bg-sky-100 text-sky-600',
  mide_sindirim: 'bg-emerald-100 text-emerald-600',
  antibiyotik: 'bg-rose-100 text-rose-500',
  agri_alerji: 'bg-violet-100 text-violet-600',
  kronik: 'bg-orange-100 text-orange-500',
  ozel: 'bg-teal-100 text-teal-600',
};

function createUniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const FIELD_CLASS =
  'w-full rounded-lg bg-white border border-[#DED8CC] px-2.5 py-1.5 text-xs text-[#182725] placeholder:text-[#8E9B98] focus:border-teal-500 focus:outline-none transition-colors';

export function MedicationForm({ medications, onChange }: MedicationFormProps) {
  const [isAdderOpen, setIsAdderOpen] = useState(medications.length === 0);
  const [mode, setMode] = useState<'catalog' | 'custom'>('catalog');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<MedicationCategory | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Serbest ilaç formu
  const [customName, setCustomName] = useState('');
  const [customDosage, setCustomDosage] = useState('1 tablet');
  const [customDosesPerDay, setCustomDosesPerDay] = useState<1 | 2 | 3 | 4>(1);
  const [customMinInterval, setCustomMinInterval] = useState('');
  const [customMealRule, setCustomMealRule] = useState<MealRule>('any');
  const [customWindow, setCustomWindow] = useState<TimePreference>('any');
  const [customCaffeineHours, setCustomCaffeineHours] = useState(0);
  const [customNotes, setCustomNotes] = useState('');

  // Özel ayırma kuralı
  const [sepTargetId, setSepTargetId] = useState('');
  const [sepHours, setSepHours] = useState(2);

  const showAdder = isAdderOpen || medications.length === 0;

  const catalogResults = useMemo(
    () => searchCatalog(query, categoryFilter),
    [query, categoryFilter],
  );

  const addedCatalogIds = useMemo(
    () => new Set(medications.map((m) => m.catalogId).filter(Boolean)),
    [medications],
  );

  const handleAddFromCatalog = (item: CatalogItem) => {
    const newMed = createMedicationFromCatalog(item, createUniqueId(item.id));
    onChange([...medications, newMed]);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    if (!trimmedName) return;

    const parsedInterval = Number(customMinInterval);
    const newMed: Medication = {
      id: createUniqueId('ozel'),
      name: trimmedName,
      dosage: customDosage.trim() || undefined,
      category: 'ozel',
      dosesPerDay: customDosesPerDay,
      minIntervalHours:
        customDosesPerDay > 1 && Number.isFinite(parsedInterval) && parsedInterval > 0
          ? parsedInterval
          : undefined,
      mealRule: customMealRule,
      preferredWindow: customWindow,
      avoidCaffeineHours: customCaffeineHours,
      tags: customCaffeineHours > 0 ? ['custom', 'caffeine_sensitive'] : ['custom'],
      notes: customNotes.trim() || undefined,
    };

    onChange([...medications, newMed]);
    setCustomName('');
    setCustomDosage('1 tablet');
    setCustomDosesPerDay(1);
    setCustomMinInterval('');
    setCustomMealRule('any');
    setCustomWindow('any');
    setCustomCaffeineHours(0);
    setCustomNotes('');
  };

  const handleUpdateMedication = (id: string, patch: Partial<Medication>) => {
    onChange(medications.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleRemoveMedication = (id: string) => {
    const cleaned = medications
      .filter((m) => m.id !== id)
      .map((m) => ({
        ...m,
        customSeparations: m.customSeparations?.filter((s) => s.targetMedicationId !== id),
      }));
    onChange(cleaned);
    if (expandedId === id) {
      setExpandedId(null);
    }
  };

  const handleAddCustomSeparation = (med: Medication) => {
    if (!sepTargetId || sepTargetId === med.id || sepHours <= 0) return;

    const existing = med.customSeparations ?? [];
    const filtered = existing.filter((s) => s.targetMedicationId !== sepTargetId);
    const nextSep: CustomSeparation = {
      targetMedicationId: sepTargetId,
      minHours: sepHours,
    };

    handleUpdateMedication(med.id, {
      customSeparations: [...filtered, nextSep],
    });
    setSepTargetId('');
    setSepHours(2);
  };

  const handleRemoveCustomSeparation = (med: Medication, targetId: string) => {
    const remaining = (med.customSeparations ?? []).filter(
      (s) => s.targetMedicationId !== targetId,
    );
    handleUpdateMedication(med.id, {
      customSeparations: remaining.length > 0 ? remaining : undefined,
    });
  };

  return (
    <section className="surface-panel rounded-2xl p-5 space-y-4">
      {/* Başlık & + İlaç Ekle */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
            <Pill className="w-4 h-4" />
          </span>
          <h2 className="text-[15px] font-bold tracking-tight text-[#182725]">
            İlaç &amp; Takviyeler
          </h2>
          <span className="rounded-full bg-teal-100/90 px-2 py-0.5 font-clock text-[11px] font-semibold text-teal-800">
            {medications.length}
          </span>
        </div>

        {medications.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsAdderOpen((prev) => {
                const next = !prev;
                if (!next) setMode('catalog');
                return next;
              });
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
              showAdder
                ? 'bg-[#EAE6DD] text-[#324643] hover:bg-[#DFDAD0]'
                : 'bg-[#0F766E] text-white hover:bg-[#0D9488] shadow-xs'
            }`}
          >
            {showAdder ? (
              <>
                <X className="w-3.5 h-3.5" />
                Kapat
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                İlaç Ekle
              </>
            )}
          </button>
        )}
      </div>

      {/* Açılır Ekleme Çekmecesi */}
      {showAdder && (
        <div className="rounded-xl bg-[#F6F4EE] border border-[#E5E0D6] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-[#EAE6DD] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('catalog')}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  mode === 'catalog'
                    ? 'bg-white text-teal-800 shadow-2xs'
                    : 'text-[#627370] hover:text-[#182725]'
                }`}
              >
                Katalog (36)
              </button>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  mode === 'custom'
                    ? 'bg-white text-teal-800 shadow-2xs'
                    : 'text-[#627370] hover:text-[#182725]'
                }`}
              >
                Serbest Ekle
              </button>
            </div>
            <span className="text-[11px] text-[#7A8A87]">
              {mode === 'catalog'
                ? 'Etken madde veya isim ara'
                : 'Kendi ilaç veya takviyenizi ekleyin'}
            </span>
          </div>

          {mode === 'catalog' ? (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7A8A87] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ara: demir, tiroid, parol, B12, mide..."
                  className="w-full rounded-xl bg-white border border-[#E0DBD0] pl-9 pr-8 py-2 text-xs text-[#182725] placeholder:text-[#8E9B98] focus:border-teal-500 focus:outline-none transition-colors"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#7A8A87] hover:text-[#182725]"
                    aria-label="Aramayı temizle"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Tek satır kategori şeridi */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                    categoryFilter === 'all'
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#5A6D6A] hover:text-[#182725] hover:bg-[#EAE6DD]'
                  }`}
                >
                  Tümü
                </button>
                {CATALOG_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                      categoryFilter === cat
                        ? 'bg-[#0F766E] text-white'
                        : 'text-[#5A6D6A] hover:text-[#182725] hover:bg-[#EAE6DD]'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="max-h-52 overflow-y-auto divide-y divide-[#E9E5DC] border-t border-[#E5E0D6]">
                {catalogResults.length === 0 ? (
                  <div className="py-5 text-center space-y-2">
                    <p className="text-xs text-[#6B7E7B]">“{query}” katalogda bulunamadı.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomName(query);
                        setMode('custom');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Serbest ilaç olarak ekle
                    </button>
                  </div>
                ) : (
                  catalogResults.map((item) => {
                    const isAdded = addedCatalogIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-white/75 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${CATEGORY_ICON_STYLE[item.category]}`}
                          >
                            <Pill className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-semibold text-[#182725] truncate">
                                {item.name}
                              </span>
                              {isAdded && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                                  <Check className="w-3 h-3" />
                                  ekli
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#6B7E7B] truncate">
                              {item.subtitle} · {MEAL_RULE_LABELS[item.defaultMealRule]}
                              {item.defaultDosesPerDay > 1 ? ` · ${item.defaultDosesPerDay}x` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddFromCatalog(item)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Ekle
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleAddCustom} className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#566966]">
                    İlaç / Takviye Adı *
                  </span>
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Örn. Biotin, Melatonin..."
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#566966]">Doz / Miktar</span>
                  <input
                    type="text"
                    value={customDosage}
                    onChange={(e) => setCustomDosage(e.target.value)}
                    placeholder="1 tablet"
                    className={FIELD_CLASS}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#566966]">Sıklık</span>
                  <select
                    value={customDosesPerDay}
                    onChange={(e) => setCustomDosesPerDay(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className={FIELD_CLASS}
                  >
                    <option value={1}>Günde 1 kez</option>
                    <option value={2}>Günde 2 kez</option>
                    <option value={3}>Günde 3 kez</option>
                    <option value={4}>Günde 4 kez</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#566966]">Öğün Kuralı</span>
                  <select
                    value={customMealRule}
                    onChange={(e) => setCustomMealRule(e.target.value as MealRule)}
                    className={FIELD_CLASS}
                  >
                    {(Object.keys(MEAL_RULE_LABELS) as MealRule[]).map((rule) => (
                      <option key={rule} value={rule}>
                        {MEAL_RULE_LABELS[rule]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#566966]">Vakit</span>
                  <select
                    value={customWindow}
                    onChange={(e) => setCustomWindow(e.target.value as TimePreference)}
                    className={FIELD_CLASS}
                  >
                    {(Object.keys(WINDOW_LABELS) as TimePreference[]).map((win) => (
                      <option key={win} value={win}>
                        {WINDOW_LABELS[win]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#566966]">
                    Çay/Kahve Koruması
                  </span>
                  <select
                    value={customCaffeineHours}
                    onChange={(e) => setCustomCaffeineHours(Number(e.target.value))}
                    className={FIELD_CLASS}
                  >
                    <option value={0}>Kısıt yok</option>
                    <option value={1}>En az 1 saat</option>
                    <option value={2}>En az 2 saat</option>
                    <option value={3}>En az 3 saat</option>
                  </select>
                </label>

                {customDosesPerDay > 1 ? (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[#566966]">
                      Doz Aralığı (saat)
                    </span>
                    <input
                      type="number"
                      min={2}
                      max={14}
                      value={customMinInterval}
                      onChange={(e) => setCustomMinInterval(e.target.value)}
                      placeholder="Otomatik"
                      className={FIELD_CLASS}
                    />
                  </label>
                ) : (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[#566966]">
                      Not (Opsiyonel)
                    </span>
                    <input
                      type="text"
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      placeholder="Bol su ile..."
                      className={FIELD_CLASS}
                    />
                  </label>
                )}
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Planıma Ekle
              </button>
            </form>
          )}
        </div>
      )}

      {/* Aktif Plan Listesi */}
      {medications.length > 0 && (
        <div className="divide-y divide-[#ECEAE4] border-t border-[#ECEAE4]">
          {medications.map((med) => {
            const isOpen = expandedId === med.id;
            const otherMeds = medications.filter((other) => other.id !== med.id);

            return (
              <div key={med.id}>
                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedId(isOpen ? null : med.id);
                      setSepTargetId('');
                    }}
                    className="min-w-0 flex-1 flex items-center gap-3 text-left group"
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${CATEGORY_ICON_STYLE[med.category]}`}
                    >
                      <Pill className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-[13px] font-bold text-[#182725] group-hover:text-teal-700 transition-colors leading-snug">
                          {med.name}
                        </span>
                        {med.dosage && (
                          <span className="text-[11px] font-medium text-[#7A8A87]">
                            {med.dosage}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#5E706D] mt-0.5">
                        <span className="font-clock font-semibold text-[#233734]">
                          {med.dosesPerDay}x
                        </span>
                        <span className="text-[#CBC5B9]">·</span>
                        <span>{MEAL_RULE_LABELS[med.mealRule]}</span>
                        {med.avoidCaffeineHours > 0 && (
                          <>
                            <span className="text-[#CBC5B9]">·</span>
                            <span className="font-semibold text-orange-600">
                              kafein {med.avoidCaffeineHours} sa
                            </span>
                          </>
                        )}
                        {med.customSeparations && med.customSeparations.length > 0 && (
                          <>
                            <span className="text-[#CBC5B9]">·</span>
                            <span className="font-semibold text-rose-600">
                              +{med.customSeparations.length} özel ara
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedId(isOpen ? null : med.id);
                        setSepTargetId('');
                      }}
                      className={`inline-flex items-center gap-0.5 rounded-lg p-1.5 transition-colors ${
                        isOpen
                          ? 'bg-teal-100 text-teal-800'
                          : 'text-[#7A8A87] hover:bg-[#EFECE5] hover:text-[#182725]'
                      }`}
                      aria-label={`${med.name} kurallarını düzenle`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      {isOpen ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveMedication(med.id)}
                      className="rounded-lg p-1.5 text-[#9AA6A3] hover:bg-rose-100 hover:text-rose-600 transition-colors"
                      aria-label={`${med.name} ilacını sil`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Açılır Kural Düzenleyici */}
                {isOpen && (
                  <div className="rounded-xl bg-[#F6F4EE] border border-[#E5E0D6] p-3.5 mb-2.5 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#566966]">Doz</span>
                        <input
                          type="text"
                          value={med.dosage ?? ''}
                          onChange={(e) =>
                            handleUpdateMedication(med.id, {
                              dosage: e.target.value || undefined,
                            })
                          }
                          className={FIELD_CLASS}
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#566966]">
                          Günlük Sıklık
                        </span>
                        <select
                          value={med.dosesPerDay}
                          onChange={(e) =>
                            handleUpdateMedication(med.id, {
                              dosesPerDay: Number(e.target.value) as 1 | 2 | 3 | 4,
                            })
                          }
                          className={FIELD_CLASS}
                        >
                          <option value={1}>Günde 1 kez</option>
                          <option value={2}>Günde 2 kez</option>
                          <option value={3}>Günde 3 kez</option>
                          <option value={4}>Günde 4 kez</option>
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#566966]">
                          Öğün Kuralı
                        </span>
                        <select
                          value={med.mealRule}
                          onChange={(e) =>
                            handleUpdateMedication(med.id, {
                              mealRule: e.target.value as MealRule,
                            })
                          }
                          className={FIELD_CLASS}
                        >
                          {(Object.keys(MEAL_RULE_LABELS) as MealRule[]).map((rule) => (
                            <option key={rule} value={rule}>
                              {MEAL_RULE_LABELS[rule]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#566966]">
                          Vakit Tercihi
                        </span>
                        <select
                          value={med.preferredWindow}
                          onChange={(e) =>
                            handleUpdateMedication(med.id, {
                              preferredWindow: e.target.value as TimePreference,
                            })
                          }
                          className={FIELD_CLASS}
                        >
                          {(Object.keys(WINDOW_LABELS) as TimePreference[]).map((win) => (
                            <option key={win} value={win}>
                              {WINDOW_LABELS[win]}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#566966]">
                          Çay/Kahve Koruması
                        </span>
                        <select
                          value={med.avoidCaffeineHours}
                          onChange={(e) =>
                            handleUpdateMedication(med.id, {
                              avoidCaffeineHours: Number(e.target.value),
                            })
                          }
                          className={FIELD_CLASS}
                        >
                          <option value={0}>Kısıt yok</option>
                          <option value={1}>En az 1 saat</option>
                          <option value={2}>En az 2 saat</option>
                          <option value={3}>En az 3 saat</option>
                          <option value={4}>En az 4 saat</option>
                        </select>
                      </label>

                      {med.dosesPerDay > 1 && (
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#566966]">
                            Min. Aralık (saat)
                          </span>
                          <input
                            type="number"
                            min={2}
                            max={14}
                            value={med.minIntervalHours ?? ''}
                            placeholder="Otomatik"
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              handleUpdateMedication(med.id, {
                                minIntervalHours:
                                  e.target.value && Number.isFinite(val) && val > 0
                                    ? val
                                    : undefined,
                              });
                            }}
                            className={FIELD_CLASS}
                          />
                        </label>
                      )}
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[#566966]">
                        Kullanım Notu
                      </span>
                      <input
                        type="text"
                        value={med.notes ?? ''}
                        onChange={(e) =>
                          handleUpdateMedication(med.id, {
                            notes: e.target.value || undefined,
                          })
                        }
                        placeholder="Doktor veya eczacı notunuz..."
                        className={FIELD_CLASS}
                      />
                    </label>

                    {otherMeds.length > 0 && (
                      <div className="pt-2.5 border-t border-[#E5E0D6] space-y-2">
                        <span className="block text-[11px] font-semibold text-rose-700">
                          Özel Ayırma Kuralı
                        </span>

                        {med.customSeparations && med.customSeparations.length > 0 && (
                          <div className="space-y-1">
                            {med.customSeparations.map((sep) => {
                              const target = medications.find(
                                (m) => m.id === sep.targetMedicationId,
                              );
                              if (!target) return null;
                              return (
                                <div
                                  key={sep.targetMedicationId}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] text-rose-800"
                                >
                                  <span>
                                    <strong>{target.name}</strong> ile ≥{' '}
                                    <strong>{sep.minHours} sa</strong> ara
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveCustomSeparation(med, sep.targetMedicationId)
                                    }
                                    className="text-rose-500 hover:text-rose-800"
                                    aria-label="Özel ayırma kuralını kaldır"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="grid grid-cols-12 gap-1.5">
                          <select
                            value={sepTargetId}
                            onChange={(e) => setSepTargetId(e.target.value)}
                            className={`col-span-6 ${FIELD_CLASS}`}
                          >
                            <option value="">İlaç seçin...</option>
                            {otherMeds.map((other) => (
                              <option key={other.id} value={other.id}>
                                {other.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={sepHours}
                            onChange={(e) => setSepHours(Number(e.target.value))}
                            className={`col-span-3 ${FIELD_CLASS}`}
                          >
                            <option value={1}>1 sa</option>
                            <option value={2}>2 sa</option>
                            <option value={3}>3 sa</option>
                            <option value={4}>4 sa</option>
                            <option value={6}>6 sa</option>
                          </select>
                          <button
                            type="button"
                            disabled={!sepTargetId}
                            onClick={() => handleAddCustomSeparation(med)}
                            className="col-span-3 rounded-lg bg-[#0F766E] py-1.5 text-[11px] font-semibold text-white hover:bg-[#0D9488] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                          >
                            Ekle
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
