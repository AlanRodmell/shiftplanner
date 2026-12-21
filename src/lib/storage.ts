import {
  DEFAULT_FIREBASE_CONFIG,
  DEFAULT_WORKSPACE_ID,
  FB_CONFIG_STORAGE_KEY,
  LEGACY_STORAGE_KEYS,
  STORAGE_KEY,
  UI_PREFS_STORAGE_KEY,
  getBandInfo,
  inferBandFromRole,
} from './constants';
import { getNextMondayStr } from './dates';
import { getNormalizedCoverageRules } from './scheduler';
import { createDefaultHospitalData } from './seed';
import type { FirebaseConfig, LocalUiPrefs, RosterData } from '../types/roster';

export const DEFAULT_UI_PREFS: LocalUiPrefs = {
  activeTab: 'roster',
  currentBlock: 0,
  weekFilter: 'all',
  rosterSort: 'BAND_DESC',
  rosterBandFilter: 'ALL',
  focusMode: false,
};

/** Validates and backfills defaults for data from localStorage, JSON backups, or Firestore. */
export function normalizeRosterData(raw: unknown): RosterData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.staff) || !Array.isArray(obj.shifts)) return null;

  const staff = obj.staff.map((s) => {
    const st = s as Record<string, unknown>;
    const band = typeof st.band === 'string' && st.band ? st.band : inferBandFromRole(String(st.role ?? ''));
    const isCore = Boolean(st.isCore);
    const competencies = Array.isArray(st.competencies)
      ? st.competencies
      : getBandInfo(band).isSenior
        ? ['NIC', 'IV', 'ALS']
        : isCore
          ? ['IV']
          : [];
    const flexObj = (st.flex && typeof st.flex === 'object' ? st.flex : {}) as Record<string, unknown>;
    return {
      id: String(st.id ?? `st-${Date.now()}`),
      name: String(st.name ?? 'Unnamed Staff'),
      band,
      role: String(st.role ?? 'Registered Nurse'),
      weeklyHours: Number.isFinite(Number(st.weeklyHours)) ? Number(st.weeklyHours) : 37.5,
      annualLeaveAllowance: Number.isFinite(Number(st.annualLeaveAllowance))
        ? Number(st.annualLeaveAllowance)
        : 202.5,
      isCore,
      competencies,
      flex: {
        pattern: (typeof flexObj.pattern === 'string' ? flexObj.pattern : 'ALL') as RosterData['staff'][number]['flex']['pattern'],
        unavailableDays: Array.isArray(flexObj.unavailableDays)
          ? flexObj.unavailableDays.map(Number).filter((d) => d >= 0 && d <= 6)
          : [],
        maxConsecutive: Number.isFinite(Number(flexObj.maxConsecutive))
          ? Math.max(1, Number(flexObj.maxConsecutive))
          : 4,
        note: typeof flexObj.note === 'string' ? flexObj.note : '',
      },
    };
  }) as RosterData['staff'];

  const lockedBlocks =
    obj.lockedBlocks && typeof obj.lockedBlocks === 'object'
      ? (obj.lockedBlocks as Record<number, boolean>)
      : { 0: false, 1: false, 2: false };

  return {
    horizonStartDate:
      typeof obj.horizonStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.horizonStartDate)
        ? obj.horizonStartDate
        : getNextMondayStr(),
    lockedBlocks: {
      0: Boolean(lockedBlocks[0]),
      1: Boolean(lockedBlocks[1]),
      2: Boolean(lockedBlocks[2]),
    },
    coverageRules: getNormalizedCoverageRules(obj.coverageRules as RosterData['coverageRules']),
    shifts: obj.shifts as RosterData['shifts'],
    staff,
    requests:
      obj.requests && typeof obj.requests === 'object'
        ? (obj.requests as RosterData['requests'])
        : {},
    assignments:
      obj.assignments && typeof obj.assignments === 'object'
        ? (obj.assignments as RosterData['assignments'])
        : {},
    openBankShifts: Array.isArray(obj.openBankShifts)
      ? (obj.openBankShifts as RosterData['openBankShifts'])
      : [],
    swapHistory: Array.isArray(obj.swapHistory)
      ? (obj.swapHistory as RosterData['swapHistory'])
      : [],
    acceptedGaps:
      obj.acceptedGaps && typeof obj.acceptedGaps === 'object'
        ? (obj.acceptedGaps as RosterData['acceptedGaps'])
        : {},
  };
}

export function loadLocalRosterData(): RosterData {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      LEGACY_STORAGE_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    if (raw) {
      const normalized = normalizeRosterData(JSON.parse(raw));
      if (normalized) return normalized;
    }
  } catch (err) {
    console.warn('Could not load saved roster state:', err);
  }
  const fresh = createDefaultHospitalData();
  saveLocalRosterData(fresh);
  return fresh;
}

export function saveLocalRosterData(data: RosterData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Failed to save roster to localStorage:', err);
  }
}

export function loadUiPrefs(): LocalUiPrefs {
  try {
    const raw = localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalUiPrefs>;
      return {
        ...DEFAULT_UI_PREFS,
        ...parsed,
      };
    }
  } catch {
    // ignore corrupt UI prefs
  }
  return DEFAULT_UI_PREFS;
}

export function saveUiPrefs(prefs: LocalUiPrefs): void {
  try {
    localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function loadSavedFirebaseSettings(): { config: FirebaseConfig; workspaceId: string } {
  try {
    const raw = localStorage.getItem(FB_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { config?: FirebaseConfig; workspaceId?: string };
      if (parsed?.config?.apiKey && parsed?.config?.projectId && parsed?.config?.appId) {
        return {
          config: parsed.config,
          workspaceId: parsed.workspaceId?.trim() || DEFAULT_WORKSPACE_ID,
        };
      }
    }
  } catch {
    // fall back to default
  }
  return { config: DEFAULT_FIREBASE_CONFIG, workspaceId: DEFAULT_WORKSPACE_ID };
}

export function saveFirebaseSettings(config: FirebaseConfig, workspaceId: string): void {
  localStorage.setItem(
    FB_CONFIG_STORAGE_KEY,
    JSON.stringify({ config, workspaceId: workspaceId.trim() || DEFAULT_WORKSPACE_ID })
  );
}
