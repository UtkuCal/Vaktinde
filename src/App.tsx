import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Info,
  Link2,
  Lock,
  RotateCcw,
  Save,
  Sparkles,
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

  // Paylaşılan önizleme modunda değilken kullanıcı planını tarayıcıda otomatik sakla
  useEffect(() => {
    if (!isViewingShared) {
      savePlanToStorage(plan);
    }
  }, [plan, isViewingShared]);

  // Adres çubuğunda #plan=... değişirse (ör. paylaşılan başka bir link açıldığında) güncelle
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
      // Pano izni yoksa aşağıda manuel kopyalama penceresine düş
    }
    window.prompt('Paylaşım linkini kopyalayın (veri sunucuya gönderilmez):', shareUrl);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className="no-print min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* Üst Çubuk */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">
                  Vaktinde
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  Çakışmasız İlaç &amp; Takviye Zamanlayıcı
                </p>
              </div>
            </div>

            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200/70 px-3 py-1 text-xs font-medium text-teal-800">
              <Lock className="w-3.5 h-3.5 text-teal-600" />
              %100 Tarayıcı İçi · Veriniz Cihazınızda Kalır
            </div>
          </div>
        </header>

        {/* Paylaşılan #plan= Karşılama Bandı */}
        {isViewingShared && (
          <div className="bg-sky-50 border-b border-sky-200">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-sky-950">
                <Link2 className="w-4 h-4 text-sky-600 shrink-0" />
                <span>
                  <strong>Paylaşılan bir planı görüntülüyorsunuz.</strong> Bu plan yalnızca link
                  içinden tarayıcınızda çözüldü; kendi kayıtlı planınız henüz değiştirilmedi.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAdoptSharedPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  Kendi Planım Olarak Kaydet
                </button>
                <button
                  type="button"
                  onClick={handleDismissSharedPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100/70 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Kendi Planıma Dön
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ana İçerik */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Hazır Demo Senaryoları */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                Tek Tıkla Örnek Senaryolar
              </span>
              <button
                type="button"
                onClick={handleClearPlan}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Listeyi Temizle
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {PLAN_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`text-left rounded-2xl border p-3.5 transition-all ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/50 ring-2 ring-teal-500/15'
                        : 'border-slate-200/90 bg-white hover:border-teal-300 hover:shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-semibold text-slate-900">{preset.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isSelected
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* İki Kolonlu Çalışma Alanı */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-5">
              <RoutinePanel routine={plan.routine} onChange={handleRoutineChange} />
              <MedicationForm
                medications={plan.medications}
                onChange={handleMedicationsChange}
              />
            </div>

            <div className="lg:col-span-7 lg:sticky lg:top-20">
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

        {/* Tıbbi Sorumluluk Reddi Alt Bilgisi */}
        <footer className="border-t border-slate-200/80 bg-white mt-8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-start gap-2 max-w-3xl">
              <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <p>
                <strong>Sorumluluk Reddi:</strong> Vaktinde tıbbi tavsiye, tanı veya tedavi sunmaz;
                yalnızca yaygın kullanım aralıklarını temel alan kişisel planlama aracıdır. Tüm
                varsayılan kuralları doktorunuzun veya eczacınızın talimatına göre düzenleyebilirsiniz.
              </p>
            </div>
            <span className="text-[11px] text-slate-400 shrink-0">
              Vaktinde · Yerel-Öncelikli
            </span>
          </div>
        </footer>
      </div>

      {/* @media print Yazdırılabilir Buzdolabı Kartı */}
      <FridgeCard routine={plan.routine} result={scheduleResult} />
    </>
  );
}
