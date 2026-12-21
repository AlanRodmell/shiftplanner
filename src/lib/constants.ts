import type {
  CompetencyCode,
  FirebaseConfig,
  FlexPattern,
  LeaveCode,
  ShiftColor,
} from '../types/roster';

export const STORAGE_KEY = 'MEDIROSTER_HOSPITAL_V4_DATA';
export const LEGACY_STORAGE_KEYS = [
  'MEDIROSTER_HOSPITAL_POC_V3',
  'MEDIROSTER_HOSPITAL_POC_V2',
];
export const UI_PREFS_STORAGE_KEY = 'MEDIROSTER_UI_PREFS_V1';
export const FB_CONFIG_STORAGE_KEY = 'MEDIROSTER_FIREBASE_CONFIG_V1';
export const DEFAULT_WORKSPACE_ID = 'acute-ward-4b';

// Public Firebase Web Config for shiftplanner-59a01 (security is enforced via Firestore Security Rules)
export const DEFAULT_FIREBASE_CONFIG: FirebaseConfig = {
  apiKey: 'AIzaSyD09kFtfYm2c0LXp3N99StM3n61gMz1Wag',
  authDomain: 'shiftplanner-59a01.firebaseapp.com',
  projectId: 'shiftplanner-59a01',
  storageBucket: 'shiftplanner-59a01.firebasestorage.app',
  messagingSenderId: '518490099245',
  appId: '1:518490099245:web:f1387a70cd774dfb5932a4',
  measurementId: 'G-CV0HR10YMK',
};

export const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_ORDER_MON_FIRST = [
  { dow: 1, label: 'Mon' },
  { dow: 2, label: 'Tue' },
  { dow: 3, label: 'Wed' },
  { dow: 4, label: 'Thu' },
  { dow: 5, label: 'Fri' },
  { dow: 6, label: 'Sat' },
  { dow: 0, label: 'Sun' },
] as const;

export const COLOR_THEME_LIST: ShiftColor[] = ['blue', 'indigo', 'sky', 'amber', 'teal', 'purple'];

export interface BandMeta {
  rank: number;
  short: string;
  label: string;
  isSenior: boolean;
  toneClass: string;
}

export const BAND_META: Record<string, BandMeta> = {
  'Band 8a': { rank: 8, short: 'B8a', label: 'Band 8a', isSenior: true, toneClass: 'band-8a' },
  'Band 7': { rank: 7, short: 'B7', label: 'Band 7', isSenior: true, toneClass: 'band-7' },
  'Band 6': { rank: 6, short: 'B6', label: 'Band 6', isSenior: true, toneClass: 'band-6' },
  'Band 5': { rank: 5, short: 'B5', label: 'Band 5', isSenior: false, toneClass: 'band-5' },
  'Band 4': { rank: 4, short: 'B4', label: 'Band 4', isSenior: false, toneClass: 'band-4' },
  'Band 3': { rank: 3, short: 'B3', label: 'Band 3', isSenior: false, toneClass: 'band-3' },
  'Band 2': { rank: 2, short: 'B2', label: 'Band 2', isSenior: false, toneClass: 'band-2' },
};

export const BAND_OPTIONS = Object.keys(BAND_META);

export interface CompetencyMeta {
  code: CompetencyCode;
  label: string;
  toneClass: string;
}

export const COMPETENCY_META: Record<CompetencyCode, CompetencyMeta> = {
  NIC: { code: 'NIC', label: 'Nurse in Charge', toneClass: 'skill-nic' },
  IV: { code: 'IV', label: 'IV Drug Admin', toneClass: 'skill-iv' },
  ALS: { code: 'ALS', label: 'Adv Life Support', toneClass: 'skill-als' },
  TRACH: { code: 'TRACH', label: 'Tracheostomy', toneClass: 'skill-trach' },
  CATH: { code: 'CATH', label: 'Catheterisation', toneClass: 'skill-cath' },
};

export const COMPETENCY_LIST: CompetencyCode[] = ['NIC', 'IV', 'ALS', 'TRACH', 'CATH'];

export interface LeaveTypeMeta {
  code: LeaveCode;
  name: string;
  hours: number;
  toneClass: string;
}

export const LEAVE_TYPES: Record<LeaveCode, LeaveTypeMeta> = {
  DO: { code: 'DO', name: 'Requested Day Off', hours: 0, toneClass: 'leave-do' },
  AL: { code: 'AL', name: 'Annual Leave', hours: 7.5, toneClass: 'leave-al' },
  SL: { code: 'SL', name: 'Study Leave', hours: 7.5, toneClass: 'leave-sl' },
  SICK: { code: 'SICK', name: 'Sickness Absence', hours: 7.5, toneClass: 'leave-sick' },
};

export const FLEX_PATTERN_OPTIONS: { value: FlexPattern; label: string }[] = [
  { value: 'ALL', label: 'Standard Full Rotational' },
  { value: 'DAY_ONLY', label: 'Day Shifts Only' },
  { value: 'NIGHT_ONLY', label: 'Night Shifts Only' },
  { value: 'SHORT_SHIFTS_ONLY', label: 'Short Shifts (≤8h) Only' },
  { value: 'LONG_SHIFTS_ONLY', label: 'Long Shifts (11.5h) Only' },
  { value: 'EARLY_ONLY', label: 'Early (E) Shifts Only' },
];

export function getBandInfo(bandStr?: string): BandMeta {
  if (bandStr && BAND_META[bandStr]) return BAND_META[bandStr];
  return BAND_META['Band 5'];
}

export function inferBandFromRole(roleStr?: string): string {
  if (!roleStr) return 'Band 5';
  const match = roleStr.match(/Band\s*(\d+[a-z]?)/i);
  if (match) {
    const key = `Band ${match[1]}`;
    if (BAND_META[key]) return key;
  }
  return 'Band 5';
}
