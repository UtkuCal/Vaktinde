import { useEffect, useMemo, useState } from 'react';
import {
  Info,
  Link2,
  Lock,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { FridgeCard } from './components/FridgeCard';
import { MedicationForm } from './components/MedicationForm';
import { RoutinePanel } from './components/RoutinePanel';
import { TimelineView } from './components/TimelineView';
import { DEFAULT_ROUTINE, PLAN_PRESETS } from './data/presets';
import { solveSchedule } from './engine/solver';
import type { Medication, PlanPreset, Routine, UserPlan } from './engine/types';
import { downloadIcsFile } from './utils/icsExport';
import {
  buildShareUrl,
  clearShareHashFromWindow,
  readSharedPlanFromWindow,
} from './utils/shareLink';
import {
  clearPlanFromStorage,
  loadPlanFromStorage,
  savePlanToStorage,
} from './utils/storage';

const PRESET_DOT_COLORS: Record<string, string> = {
  'demir-vitamin-kuru': 'bg-amber-400',
  'antibiyotik-destek': 'bg-rose-400',
  'tiroid-rutin': 'bg-sky-400',
};

function clonePlan(plan: UserPlan): UserPlan {
  return {
    routine: {
      wakeTime: plan.routine.wakeTime,
      sleepTime: plan.routine.sleepTime,
      meals: { ...plan.routine.meals },
      caffeineTimes: [...plan.routine.caffeineTimes],
    },
    medications: plan.medications.map((med) => ({
      ...med,
      tags: [...med.tags],
      customSeparations: med.customSeparations?.map((s) => ({ ...s })),
    })),
  };
}

function getDefaultDemoPlan(): UserPlan {
  const firstPreset = PLAN_PRESETS[0];
  return clonePlan({
    routine: firstPreset.routine,
    medications: firstPreset.medications,
  });
}

interface InitialAppState {
  plan: UserPlan;
  isViewingShared: boolean;
  activePresetId: string | null;
}

function resolveInitialState(): InitialAppState {
  const shared = readSharedPlanFromWindow();
  if (shared) {
    return { plan: shared, isViewingShared: true, activePresetId: null };
  }

  const stored = loadPlanFromStorage();
  if (stored) {
    return { plan: stored, isViewingShared: false, activePresetId: null };
  }

  return {
    plan: getDefaultDemoPlan(),
    isViewingShared: false,
    activePresetId: PLAN_PRESETS[0].id,
  };
}

export default function App() {
  const [initial] = useState<InitialAppState>(() => resolveInitialState());
  const [plan, setPlan] = useState<UserPlan>(initial.plan);
  const [isViewingShared, setIsViewingShared] = useState<boolean>(initial.isViewingShared);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.activePresetId);
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    if (!isViewingShared) {
      savePlanToStorage(plan);
    }
  }, [plan, isViewingShared]);

  useEffect(() => {
    const handleHashChange = () => {
      const shared = readSharedPlanFromWindow();
      if (shared) {
        setPlan(shared);
        setIsViewingShared(true);
        setActivePresetId(null);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const scheduleResult = useMemo(
    () => solveSchedule(plan.routine, plan.medications),
    [plan.routine, plan.medications],
  );

  const handleRoutineChange = (nextRoutine: Routine) => {
    setPlan((prev) => ({ ...prev, routine: nextRoutine }));
    setActivePresetId(null);
  };

  const handleMedicationsChange = (nextMeds: Medication[]) => {
    setPlan((prev) => ({ ...prev, medications: nextMeds }));
    setActivePresetId(null);
  };

  const handleSelectPreset = (preset: PlanPreset) => {
    setPlan(
      clonePlan({
        routine: preset.routine,
        medications: preset.medications,
      }),
    );
    setActivePresetId(preset.id);
    if (isViewingShared) {
      setIsViewingShared(false);
      clearShareHashFromWindow();
    }
  };

  const handleClearPlan = () => {
    setPlan({
      routine: clonePlan({ routine: DEFAULT_ROUTINE, medications: [] }).routine,
      medications: [],
    });
    setActivePresetId(null);
    if (isViewingShared) {
      setIsViewingShared(false);
      clearShareHashFromWindow();
    } else {
      clearPlanFromStorage();
    }
  };

  const handleAdoptSharedPlan = () => {
    savePlanToStorage(plan);
    setIsViewingShared(false);
    clearShareHashFromWindow();
  };

  const handleDismissSharedPlan = () => {
    const stored = loadPlanFromStorage();
    if (stored) {
      setPlan(stored);
      setActivePresetId(null);
    } else {
      setPlan(getDefaultDemoPlan());
      setActivePresetId(PLAN_PRESETS[0].id);
    }
    setIsViewingShared(false);
    clearShareHashFromWindow();
  };

  const handleDownloadIcs = () => {
    downloadIcsFile(scheduleResult, 'vaktinde-gunluk-plan.ics');
  };

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareUrl(plan);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2500);
        return;
      }
    } catch {
      // Pano izni yoksa manuel kopyalama penceresine düş
    }
    window.prompt('Paylaşım linkini kopyalayın (veri sunucuya gönderilmez):', shareUrl);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className="no-print sunlit-canvas min-h-screen flex flex-col text-[#182725]">
        {/* Ferah Üst Çubuk */}
        <header className="border-b border-white/70 bg-white/55 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/favicon.svg"
                alt=""
                aria-hidden="true"
                className="w-9 h-9 rounded-xl shadow-xs shrink-0"
              />
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h1 className="text-base font-bold tracking-[-0.02em] text-[#14302C]">
                  Vaktinde
                </h1>
                <span className="hidden sm:inline text-xs font-medium text-[#5B706C] truncate">
                  Çakışmasız İlaç &amp; Takviye Zamanlayıcı
                </span>
              </div>
            </div>

            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-teal-50/90 border border-teal-200/80 px-3 py-1 text-[11px] font-semibold text-teal-800">
              <Lock className="w-3 h-3 text-teal-600" />
              %100 Tarayıcı İçi · Veriniz Cihazınızda Kalır
            </div>
          </div>
        </header>

        {/* Paylaşılan #plan= Karşılama Bandı */}
        {isViewingShared && (
          <div className="bg-teal-50/95 border-b border-teal-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-teal-950">
                <Link2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  <strong>Paylaşılan bir planı görüntülüyorsunuz.</strong> Kayıtlı kendi planınız
                  henüz değiştirilmedi.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAdoptSharedPlan}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  Kendi Planım Olarak Kaydet
                </button>
                <button
                  type="button"
                  onClick={handleDismissSharedPlan}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Kendi Planıma Dön
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ana Çalışma Alanı */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Canlı Örnek Senaryo Seçici */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5B706C]">
                Örnekler
              </span>
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-white/75 backdrop-blur-sm border border-white/90 p-1 shadow-2xs">
                {PLAN_PRESETS.map((preset) => {
                  const isSelected = activePresetId === preset.id;
                  const dotColor = PRESET_DOT_COLORS[preset.id] ?? 'bg-teal-500';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      title={preset.description}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        isSelected
                          ? 'bg-[#0F766E] text-white shadow-xs'
                          : 'text-[#425653] hover:bg-teal-50/80 hover:text-teal-900'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${isSelected ? 'bg-amber-300' : dotColor}`}
                        aria-hidden="true"
                      />
                      {preset.title}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearPlan}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7E7B] hover:text-rose-600 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Listeyi Temizle
            </button>
          </div>

          {/* İki Kolonlu Doğal Akan Çalışma Alanı */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-5">
              <RoutinePanel routine={plan.routine} onChange={handleRoutineChange} />
              <MedicationForm
                medications={plan.medications}
                onChange={handleMedicationsChange}
              />
            </div>

            <div className="lg:col-span-7">
              <TimelineView
                routine={plan.routine}
                result={scheduleResult}
                hasMedications={plan.medications.length > 0}
                shareCopied={shareCopied}
                onDownloadIcs={handleDownloadIcs}
                onCopyShareLink={handleCopyShareLink}
                onPrint={handlePrint}
              />
            </div>
          </div>
        </main>

        {/* Sorumluluk Reddi Alt Çubuğu */}
        <footer className="border-t border-white/70 bg-white/45 backdrop-blur-sm mt-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#5B706C]">
            <div className="flex items-start gap-2 max-w-3xl">
              <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <p>
                <strong className="text-[#182725]">Sorumluluk Reddi:</strong> Vaktinde tıbbi
                tavsiye, tanı veya tedavi sunmaz; yalnızca yaygın kullanım aralıklarını temel alan
                kişisel planlama aracıdır. Hekim ve eczacınızın talimatı her zaman esastır.
              </p>
            </div>
            <span className="font-clock text-[11px] text-[#7A8A87] shrink-0">
              vaktinde · local-first
            </span>
          </div>
        </footer>
      </div>

      {/* @media print Yazdırılabilir Buzdolabı Kartı */}
      <FridgeCard routine={plan.routine} result={scheduleResult} />
    </>
  );
}
