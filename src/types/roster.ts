export type ShiftCategory = 'DAY' | 'NIGHT' | 'SUPPORT';
export type ShiftColor = 'blue' | 'indigo' | 'sky' | 'amber' | 'teal' | 'purple';

export type LeaveCode = 'DO' | 'AL' | 'SL' | 'SICK';

export type FlexPattern =
  | 'ALL'
  | 'DAY_ONLY'
  | 'NIGHT_ONLY'
  | 'SHORT_SHIFTS_ONLY'
  | 'LONG_SHIFTS_ONLY'
  | 'EARLY_ONLY';

export type CompetencyCode = 'NIC' | 'IV' | 'ALS' | 'TRACH' | 'CATH';

export type TabId = 'roster' | 'staff' | 'swaps' | 'requests' | 'gaps' | 'shifts' | 'reports';

export type WeekFilter = 'all' | '0-1' | '2-3' | '0' | '1' | '2' | '3';

export type RosterSort =
  | 'BAND_DESC'
  | 'BAND_ASC'
  | 'NAME_ASC'
  | 'HOURS_DESC'
  | 'CORE_FIRST';

export interface ShiftPattern {
  code: string;
  name: string;
  start: string;
  end: string;
  hours: number;
  category: ShiftCategory;
  color: ShiftColor;
}

export interface FlexAgreement {
  pattern: FlexPattern;
  unavailableDays: number[];
  maxConsecutive: number;
  note: string;
}

export interface StaffMember {
  id: string;
  name: string;
  band: string;
  role: string;
  weeklyHours: number;
  annualLeaveAllowance: number;
  isCore: boolean;
  competencies: CompetencyCode[];
  flex: FlexAgreement;
}

export interface LeaveRequest {
  staffId: string;
  dateStr: string;
  type: LeaveCode;
  reason: string;
  urgent?: boolean;
}

export interface BankShift {
  id: string;
  dateStr: string;
  shiftCode: string;
  reason: string;
  claimedByStaffId: string | null;
}

export interface SwapHistoryEntry {
  id: string;
  timestamp: string;
  staffAName: string;
  dateA: string;
  shiftA: string;
  staffBName: string;
  dateB: string;
  shiftB: string;
}

export interface DayCoverageRule {
  day: number;
  night: number;
}

export interface CoverageRules {
  minDayCore: number;
  minNightCore: number;
  weekendDayCore: number;
  weekendNightCore: number;
  minSeniorDay: number;
  minSeniorNight: number;
  minRestHours: number;
  maxWtdWeeklyHours: number;
  perDay: Record<number, DayCoverageRule>;
}

export interface AcceptedGap {
  gapKey: string;
  acceptedAt: string;
  note?: string;
}

export interface CoverageGapPeriod {
  gapKey: string;
  dateStr: string;
  period: 'DAY' | 'NIGHT';
  blockIdx: number;
  weekIdx: number;
  coreHave: number;
  coreReq: number;
  coreShortfall: number;
  seniorHave: number;
  seniorReq: number;
  seniorShortfall: number;
  bankShiftCode: string;
  bankOpenCount: number;
  accepted: boolean;
  acceptedAt?: string;
  acceptedNote?: string;
}

/** Synced domain state (persisted locally & per-record in Firestore). */
export interface RosterData {
  horizonStartDate: string;
  lockedBlocks: Record<number, boolean>;
  coverageRules: CoverageRules;
  shifts: ShiftPattern[];
  staff: StaffMember[];
  requests: Record<string, LeaveRequest>;
  assignments: Record<string, string>;
  openBankShifts: BankShift[];
  swapHistory: SwapHistoryEntry[];
  acceptedGaps?: Record<string, AcceptedGap>;
}

/** Strictly local UI preferences (never synced to Firestore). */
export interface LocalUiPrefs {
  activeTab: TabId;
  currentBlock: number;
  weekFilter: WeekFilter;
  rosterSort: RosterSort;
  rosterBandFilter: string;
  focusMode?: boolean;
}

export interface ShiftConflict {
  type: 'COLLISION' | 'REST' | 'FLEX' | 'CONSEC';
  severity: 'error' | 'warn';
  message: string;
}

export interface CompatibilityResult {
  valid: boolean;
  hasHardCollision: boolean;
  conflicts: ShiftConflict[];
  reasons: string[];
}

export interface BlockIssue {
  staffId: string;
  staffName: string;
  band: string;
  dateStr: string;
  shiftCode: string;
  shiftTime: string;
  type: ShiftConflict['type'];
  severity: ShiftConflict['severity'];
  message: string;
}

export interface DailyCoverageSummary {
  dayCore: number;
  nightCore: number;
  seniorDay: number;
  seniorNight: number;
  nicDay: number;
  nicNight: number;
  ivDay: number;
  ivNight: number;
  reqDayCore: number;
  reqNightCore: number;
  reqSeniorDay: number;
  reqSeniorNight: number;
  supportCount: number;
  totalStaff: number;
  dayCoreOk: boolean;
  nightCoreOk: boolean;
  seniorDayOk: boolean;
  seniorNightOk: boolean;
  dayOk: boolean;
  nightOk: boolean;
  allOk: boolean;
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

export interface FirebaseStatus {
  initialized: boolean;
  connected: boolean;
  syncing: boolean;
  workspaceId: string;
  projectId: string | null;
  userEmail: string | null;
  isAnonymous: boolean;
  lastError: string | null;
  lastSyncedAt: string | null;
}

export type ToastType = 'info' | 'success' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}
