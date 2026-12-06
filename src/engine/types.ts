/** "HH:MM" biçiminde saat metni (örn. "08:30") */
export type TimeString = string;

export type MedicationCategory =
  | 'vitamin_mineral'
  | 'tiroid_sabah'
  | 'mide_sindirim'
  | 'antibiyotik'
  | 'agri_alerji'
  | 'kronik'
  | 'ozel';

export type MealRule =
  | 'empty'       // Aç karnına (öğünden >=60 dk önce veya >=120 dk sonra)
  | 'before_meal' // Öğünden 30-60 dk önce (aç karnına)
  | 'with_food'   // Tok karnına (öğünle veya öğünden sonraki 30 dk içinde)
  | 'any';        // Aç/tok fark etmez

export type TimePreference =
  | 'before_breakfast'
  | 'morning'
  | 'midday'
  | 'evening'
  | 'bedtime'
  | 'any';

export type MedicationTag =
  | 'iron'
  | 'calcium'
  | 'magnesium'
  | 'zinc'
  | 'vitamin_c'
  | 'vitamin_d'
  | 'omega3'
  | 'thyroid'
  | 'bisphosphonate'
  | 'ppi'
  | 'antacid'
  | 'antibiotic'
  | 'antibiotic_chelation'
  | 'probiotic'
  | 'nsaid'
  | 'statin'
  | 'blood_thinner'
  | 'caffeine_sensitive'
  | 'sedating'
  | 'stimulating'
  | 'custom';

export interface Routine {
  wakeTime: TimeString;
  sleepTime: TimeString;
  meals: {
    breakfast: TimeString | null;
    lunch: TimeString | null;
    dinner: TimeString | null;
  };
  /** Opsiyonel çay/kahve alışkanlık saatleri */
  caffeineTimes: TimeString[];
}

export interface CustomSeparation {
  targetMedicationId: string;
  minHours: number;
  reason?: string;
}

export interface Medication {
  id: string;
  name: string;
  dosage?: string;
  catalogId?: string;
  category: MedicationCategory;
  dosesPerDay: 1 | 2 | 3 | 4;
  /** Aynı ilacın dozları arası minimum saat (opsiyonel; verilmezse sıklığa göre hesaplanır) */
  minIntervalHours?: number;
  mealRule: MealRule;
  preferredWindow: TimePreference;
  /** Çay/kahve saatlerinden en az kaç saat uzak durmalı (0 = kısıt yok) */
  avoidCaffeineHours: number;
  tags: MedicationTag[];
  customSeparations?: CustomSeparation[];
  notes?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<MedicationCategory, 'ozel'>;
  keywords: string[];
  defaultDosage: string;
  defaultDosesPerDay: 1 | 2 | 3 | 4;
  defaultMinIntervalHours?: number;
  defaultMealRule: MealRule;
  defaultPreferredWindow: TimePreference;
  defaultAvoidCaffeineHours: number;
  tags: MedicationTag[];
  defaultNotes: string;
}

export interface InteractionRule {
  id: string;
  tagsA: MedicationTag[];
  tagsB: MedicationTag[];
  minGapMinutes: number;
  severity: 'high' | 'moderate';
  title: string;
  explanation: string;
}

export interface SynergyRule {
  id: string;
  tagsA: MedicationTag[];
  tagsB: MedicationTag[];
  bonusScore: number;
  title: string;
  explanation: string;
}

export interface ActiveInteractionInfo {
  ruleId: string;
  medAId: string;
  medAName: string;
  medBId: string;
  medBName: string;
  minGapMinutes: number;
  severity: 'high' | 'moderate';
  explanation: string;
  source: 'rule' | 'custom';
}

export interface ActiveSynergyInfo {
  ruleId: string;
  medAId: string;
  medAName: string;
  medBId: string;
  medBName: string;
  title: string;
  explanation: string;
}

export interface DoseBadge {
  type: 'meal' | 'caffeine' | 'separation' | 'synergy' | 'window' | 'interval';
  label: string;
}

export interface ScheduledDose {
  medicationId: string;
  medicationName: string;
  dosage?: string;
  category: MedicationCategory;
  doseIndex: number;
  totalDoses: number;
  timeMinutes: number;
  timeLabel: TimeString;
  mealRule: MealRule;
  badges: DoseBadge[];
  notes?: string;
}

export interface TimeSlotGroup {
  timeMinutes: number;
  timeLabel: TimeString;
  doses: ScheduledDose[];
}

export interface ConflictDiagnostic {
  medicationId?: string;
  medicationName?: string;
  severity: 'error' | 'warning';
  message: string;
  suggestion?: string;
}

export interface ScheduleStats {
  totalDoses: number;
  scheduledDoses: number;
  alarmCount: number;
  synergyMatches: number;
  score: number;
  durationMs: number;
}

export interface ScheduleResult {
  status: 'optimal' | 'partial' | 'impossible';
  slots: TimeSlotGroup[];
  allDoses: ScheduledDose[];
  unscheduledMedicationIds: string[];
  diagnostics: ConflictDiagnostic[];
  activeInteractions: ActiveInteractionInfo[];
  activeSynergies: ActiveSynergyInfo[];
  stats: ScheduleStats;
}

export interface PlanPreset {
  id: string;
  title: string;
  description: string;
  badge: string;
  routine: Routine;
  medications: Medication[];
}

export interface UserPlan {
  routine: Routine;
  medications: Medication[];
}
