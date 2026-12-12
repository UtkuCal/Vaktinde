import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Link2Off,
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
  with_food: 'Tok karnına (öğünle)',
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

function createUniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MedicationForm({ medications, onChange }: MedicationFormProps) {
  const [mode, setMode] = useState<'catalog' | 'custom'>('catalog');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<MedicationCategory | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Serbest ilaç formu state'i
  const [customName, setCustomName] = useState('');
  const [customDosage, setCustomDosage] = useState('1 tablet');
  const [customDosesPerDay, setCustomDosesPerDay] = useState<1 | 2 | 3 | 4>(1);
  const [customMinInterval, setCustomMinInterval] = useState<string>('');
  const [customMealRule, setCustomMealRule] = useState<MealRule>('any');
  const [customWindow, setCustomWindow] = useState<TimePreference>('any');
  const [customCaffeineHours, setCustomCaffeineHours] = useState<number>(0);
  const [customNotes, setCustomNotes] = useState('');

  // Özel ayırma kuralı ekleme state'i (açık olan ilaç için)
  const [sepTargetId, setSepTargetId] = useState('');
  const [sepHours, setSepHours] = useState(2);
  const [sepReason, setSepReason] = useState('');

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
      reason: sepReason.trim() || undefined,
    };

    handleUpdateMedication(med.id, {
      customSeparations: [...filtered, nextSep],
    });
    setSepTargetId('');
    setSepHours(2);
    setSepReason('');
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
    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-5">
      {/* Başlık & Mod Seçici */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">2. İlaç ve Takviyeler</h2>
          <p className="text-xs text-slate-500">
            Katalogdan seçin veya serbest ekleyin; her kuralı dilediğiniz gibi özelleştirin.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode('catalog')}
            className={`rounded-lg px-3 py-1.5 transition-colors ${
              mode === 'catalog'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Katalogdan Ekle
          </button>
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`rounded-lg px-3 py-1.5 transition-colors ${
              mode === 'custom'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Serbest Ekle
          </button>
        </div>
      </div>

      {/* Mod 1: Katalog Arama */}
      {mode === 'catalog' ? (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="İlaç, etken madde veya kullanım ara (örn. demir, tiroid, parol, B12...)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label="Aramayı temizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Tümü
            </button>
            {CATALOG_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  categoryFilter === cat
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/40">
            {catalogResults.length === 0 ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  “{query}” için katalogda eşleşme bulunamadı.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCustomName(query);
                    setMode('custom');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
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
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {item.name}
                        </span>
                        {isAdded && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <Check className="w-2.5 h-2.5" />
                            Planda
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.subtitle} · {MEAL_RULE_LABELS[item.defaultMealRule]}
                        {item.defaultDosesPerDay > 1 ? ` · Günde ${item.defaultDosesPerDay}x` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddFromCatalog(item)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-600 hover:text-white hover:border-teal-600 transition-colors"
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
        /* Mod 2: Serbest İlaç Ekleme Formu */
        <form onSubmit={handleAddCustom} className="space-y-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">İlaç / Takviye Adı *</span>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Örn. Biotin, Melatonin, Özel Reçete..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Doz / Miktar</span>
              <input
                type="text"
                value={customDosage}
                onChange={(e) => setCustomDosage(e.target.value)}
                placeholder="Örn. 1 tablet, 500 mg, 1 ölçek"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Günlük Sıklık</span>
              <select
                value={customDosesPerDay}
                onChange={(e) => setCustomDosesPerDay(Number(e.target.value) as 1 | 2 | 3 | 4)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                <option value={1}>Günde 1 kez</option>
                <option value={2}>Günde 2 kez</option>
                <option value={3}>Günde 3 kez</option>
                <option value={4}>Günde 4 kez</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Öğün Kuralı</span>
              <select
                value={customMealRule}
                onChange={(e) => setCustomMealRule(e.target.value as MealRule)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                {(Object.keys(MEAL_RULE_LABELS) as MealRule[]).map((rule) => (
                  <option key={rule} value={rule}>
                    {MEAL_RULE_LABELS[rule]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Vakit Tercihi</span>
              <select
                value={customWindow}
                onChange={(e) => setCustomWindow(e.target.value as TimePreference)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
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
              <span className="text-xs font-medium text-slate-700">Çay/Kahve Koruması</span>
              <select
                value={customCaffeineHours}
                onChange={(e) => setCustomCaffeineHours(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                <option value={0}>Kısıt yok</option>
                <option value={1}>En az 1 saat ara</option>
                <option value={2}>En az 2 saat ara</option>
                <option value={3}>En az 3 saat ara</option>
              </select>
            </label>

            {customDosesPerDay > 1 ? (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Dozlar Arası (Saat)</span>
                <input
                  type="number"
                  min={2}
                  max={14}
                  step={1}
                  value={customMinInterval}
                  onChange={(e) => setCustomMinInterval(e.target.value)}
                  placeholder="Otomatik"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>
            ) : (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Kısa Not (Opsiyonel)</span>
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Örn. Bol su ile alınır"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>
            )}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Planıma Ekle
          </button>
        </form>
      )}

      {/* Aktif Plan Listesi + Kural Özelleştirme */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
            <Pill className="w-3.5 h-3.5 text-teal-600" />
            Plandaki İlaçlar ({medications.length})
          </h3>
          {medications.length > 0 && (
            <span className="text-[11px] text-slate-400">
              Düzenlemek için ayar simgesine tıklayın
            </span>
          )}
        </div>

        {medications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
            Henüz ilaç veya takviye eklemediniz. Yukarıdan katalog araması yapabilir ya da hazır bir senaryo seçebilirsiniz.
          </div>
        ) : (
          <div className="space-y-2">
            {medications.map((med) => {
              const isOpen = expandedId === med.id;
              const otherMeds = medications.filter((other) => other.id !== med.id);

              return (
                <div
                  key={med.id}
                  className="rounded-xl border border-slate-200/90 bg-white overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {med.name}
                        </span>
                        {med.dosage && (
                          <span className="text-[11px] font-medium text-slate-500">
                            ({med.dosage})
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {med.dosesPerDay}x/gün
                        </span>
                        <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-700">
                          {MEAL_RULE_LABELS[med.mealRule]}
                        </span>
                        {med.avoidCaffeineHours > 0 && (
                          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                            Çay/kahve {med.avoidCaffeineHours} sa
                          </span>
                        )}
                        {med.customSeparations && med.customSeparations.length > 0 && (
                          <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                            +{med.customSeparations.length} özel ara
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedId(isOpen ? null : med.id);
                          setSepTargetId('');
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                          isOpen
                            ? 'bg-teal-50 text-teal-700'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                        }`}
                        aria-label={`${med.name} kurallarını düzenle`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveMedication(med.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        aria-label={`${med.name} ilacını sil`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Satır içi kural özelleştirme paneli */}
                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/70 p-3.5 space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600">Doz / Miktar</span>
                          <input
                            type="text"
                            value={med.dosage ?? ''}
                            onChange={(e) =>
                              handleUpdateMedication(med.id, {
                                dosage: e.target.value || undefined,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600">Günlük Sıklık</span>
                          <select
                            value={med.dosesPerDay}
                            onChange={(e) =>
                              handleUpdateMedication(med.id, {
                                dosesPerDay: Number(e.target.value) as 1 | 2 | 3 | 4,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
                          >
                            <option value={1}>Günde 1 kez</option>
                            <option value={2}>Günde 2 kez</option>
                            <option value={3}>Günde 3 kez</option>
                            <option value={4}>Günde 4 kez</option>
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600">Öğün Kuralı</span>
                          <select
                            value={med.mealRule}
                            onChange={(e) =>
                              handleUpdateMedication(med.id, {
                                mealRule: e.target.value as MealRule,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
                          >
                            {(Object.keys(MEAL_RULE_LABELS) as MealRule[]).map((rule) => (
                              <option key={rule} value={rule}>
                                {MEAL_RULE_LABELS[rule]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600">Vakit Tercihi</span>
                          <select
                            value={med.preferredWindow}
                            onChange={(e) =>
                              handleUpdateMedication(med.id, {
                                preferredWindow: e.target.value as TimePreference,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
                          >
                            {(Object.keys(WINDOW_LABELS) as TimePreference[]).map((win) => (
                              <option key={win} value={win}>
                                {WINDOW_LABELS[win]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-600">
                            Çay/Kahve Koruması
                          </span>
                          <select
                            value={med.avoidCaffeineHours}
                            onChange={(e) =>
                              handleUpdateMedication(med.id, {
                                avoidCaffeineHours: Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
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
                            <span className="text-[11px] font-medium text-slate-600">
                              Min. Doz Aralığı (saat)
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
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
                            />
                          </label>
                        )}
                      </div>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-600">Kullanım Notu</span>
                        <input
                          type="text"
                          value={med.notes ?? ''}
                          onChange={(e) =>
                            handleUpdateMedication(med.id, {
                              notes: e.target.value || undefined,
                            })
                          }
                          placeholder="Doktor/eczacı notunuzu ekleyin..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
                        />
                      </label>

                      {/* Özel Ayırma Kuralları (CustomSeparation) */}
                      {otherMeds.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/80 space-y-2">
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                            <Link2Off className="w-3.5 h-3.5 text-rose-500" />
                            Özel Ayırma Kuralı (Başka Bir İlaçla Ara Bırak)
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
                                    className="flex items-center justify-between gap-2 rounded-lg bg-rose-50/80 border border-rose-200/70 px-2.5 py-1 text-[11px] text-rose-800"
                                  >
                                    <span>
                                      <strong>{target.name}</strong> ile en az{' '}
                                      <strong>{sep.minHours} saat</strong> ara
                                      {sep.reason ? ` (${sep.reason})` : ''}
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

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                            <select
                              value={sepTargetId}
                              onChange={(e) => setSepTargetId(e.target.value)}
                              className="sm:col-span-5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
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
                              className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none"
                            >
                              <option value={1}>1 saat</option>
                              <option value={2}>2 saat</option>
                              <option value={3}>3 saat</option>
                              <option value={4}>4 saat</option>
                              <option value={6}>6 saat</option>
                            </select>
                            <button
                              type="button"
                              disabled={!sepTargetId}
                              onClick={() => handleAddCustomSeparation(med)}
                              className="sm:col-span-4 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              Kural Ekle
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
      </div>
    </section>
  );
}
