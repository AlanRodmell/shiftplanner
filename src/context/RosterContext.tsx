import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { addDaysISO, getBlockIndexForDate } from '../lib/dates';
import { firebaseSync, type WorkspacePatch } from '../lib/firebase';
import {
  countDailyCoreCoverage,
  getNormalizedCoverageRules,
  getShiftByCode,
  runAutoSuggestWeeks,
  scanCoverageGaps,
} from '../lib/scheduler';
import { createDefaultHospitalData } from '../lib/seed';
import {
  loadLocalRosterData,
  loadSavedFirebaseSettings,
  loadUiPrefs,
  normalizeRosterData,
  saveFirebaseSettings,
  saveLocalRosterData,
  saveUiPrefs,
} from '../lib/storage';
import type {
  BankShift,
  ConfirmDialogState,
  CoverageRules,
  FirebaseConfig,
  FirebaseStatus,
  LeaveCode,
  LocalUiPrefs,
  RosterData,
  ShiftPattern,
  StaffMember,
  ToastItem,
  ToastType,
} from '../types/roster';

interface RosterContextValue {
  data: RosterData;
  uiPrefs: LocalUiPrefs;
  firebaseStatus: FirebaseStatus;
  toasts: ToastItem[];
  confirmDialog: ConfirmDialogState | null;
  updateUiPrefs: (patch: Partial<LocalUiPrefs>) => void;
  showToast: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
  openConfirm: (dialog: ConfirmDialogState) => void;
  closeConfirm: () => void;

  // Roster mutations
  toggleBlockLock: (blockIdx: number) => void;
  updateHorizonStartDate: (dateStr: string) => void;
  updateCoverageRules: (rules: CoverageRules) => void;
  assignCell: (staffId: string, dateStr: string, shiftCode: string) => void;
  clearCell: (staffId: string, dateStr: string) => void;
  markCellSickAndBroadcast: (staffId: string, dateStr: string) => void;
  runAutoSuggest: (startWeekIdx: number, endWeekIdx: number, overwrite: boolean) => number;
  clearCurrentBlock: () => void;

  // Staff mutations
  saveStaff: (staff: StaffMember) => void;
  deleteStaff: (staffId: string) => void;

  // Requests mutations
  addLeaveRequests: (
    staffId: string,
    startStr: string,
    endStr: string,
    type: LeaveCode,
    reason: string,
    urgent?: boolean
  ) => number;
  toggleLeaveRequestUrgent: (staffId: string, dateStr: string) => void;
  removeLeaveRequest: (staffId: string, dateStr: string) => void;

  // Shifts mutations
  saveShiftPattern: (shift: ShiftPattern, originalCode?: string) => void;
  deleteShiftPattern: (code: string) => boolean;

  // Swaps & Bank mutations
  executeSwap: (staffAId: string, dateA: string, staffBId: string, dateB: string) => { ok: boolean; error?: string };
  scanBankShortfalls: () => number;
  postBankShiftForGap: (dateStr: string, shiftCode: string, reason: string, count?: number) => number;
  claimBankShift: (bankId: string) => void;
  removeBankShift: (bankId: string) => void;

  // Coverage Gap acceptance
  acceptCoverageGap: (gapKey: string, note?: string) => void;
  acceptAllCoverageGaps: (gapKeys: string[], note?: string) => void;
  reopenCoverageGap: (gapKey: string) => void;

  // Backup & reset
  importBackupJson: (jsonText: string) => boolean;
  resetDemoLocal: () => void;

  // Firebase actions
  connectFirebase: (config: FirebaseConfig, workspaceId: string) => Promise<void>;
  pushFullToCloud: () => Promise<void>;
  signInEmail: (email: string, password: string, mode: 'login' | 'register') => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInAnonymous: () => Promise<void>;
  signOutFirebase: () => Promise<void>;
}

const RosterContext = createContext<RosterContextValue | null>(null);

export function RosterProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<RosterData>(() => loadLocalRosterData());
  const [uiPrefs, setUiPrefs] = useState<LocalUiPrefs>(() => loadUiPrefs());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const initialFb = useMemo(() => loadSavedFirebaseSettings(), []);
  const [firebaseStatus, setFirebaseStatus] = useState<FirebaseStatus>({
    initialized: false,
    connected: false,
    syncing: false,
    workspaceId: initialFb.workspaceId,
    projectId: initialFb.config.projectId,
    userEmail: null,
    isAnonymous: false,
    lastError: null,
    lastSyncedAt: null,
  });

  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
    saveLocalRosterData(data);
  }, [data]);

  useEffect(() => {
    saveUiPrefs(uiPrefs);
  }, [uiPrefs]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const openConfirm = useCallback((dialog: ConfirmDialogState) => {
    setConfirmDialog(dialog);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  const updateUiPrefs = useCallback((patch: Partial<LocalUiPrefs>) => {
    setUiPrefs((prev) => ({ ...prev, ...patch }));
    if (patch.activeTab) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const pushPatchSafe = useCallback(
    (patch: WorkspacePatch) => {
      if (!firebaseSync.currentUser) return;
      setFirebaseStatus((prev) => ({ ...prev, syncing: true, lastError: null }));
      firebaseSync
        .pushPatch(patch)
        .then(() => {
          setFirebaseStatus((prev) => ({
            ...prev,
            syncing: false,
            lastSyncedAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          }));
        })
        .catch((err: Error) => {
          setFirebaseStatus((prev) => ({ ...prev, syncing: false, lastError: err.message }));
          showToast(`Cloud sync error: ${err.message}`, 'error');
        });
    },
    [showToast]
  );

  const connectFirebase = useCallback(
    async (config: FirebaseConfig, workspaceId: string) => {
      saveFirebaseSettings(config, workspaceId);
      setFirebaseStatus((prev) => ({
        ...prev,
        workspaceId: workspaceId.trim() || 'acute-ward-4b',
        projectId: config.projectId,
        lastError: null,
      }));
      await firebaseSync.connect(config, workspaceId, {
        onAuthChange: (user) => {
          setFirebaseStatus((prev) => ({
            ...prev,
            initialized: true,
            connected: Boolean(user),
            userEmail: user?.email || (user?.isAnonymous ? 'Anonymous' : null),
            isAnonymous: Boolean(user?.isAnonymous),
            lastError: null,
          }));
        },
        onRemoteData: (updater, updatedByEmail) => {
          setData((prev) => updater(prev));
          if (updatedByEmail) {
            showToast(`Synced update from ${updatedByEmail}`, 'info');
          }
        },
        onSyncError: (msg) => {
          setFirebaseStatus((prev) => ({ ...prev, lastError: msg, syncing: false }));
        },
        onSynced: () => {
          setFirebaseStatus((prev) => ({
            ...prev,
            lastSyncedAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
            syncing: false,
          }));
        },
      });
    },
    [showToast]
  );

  useEffect(() => {
    const saved = loadSavedFirebaseSettings();
    connectFirebase(saved.config, saved.workspaceId).catch((err: Error) => {
      setFirebaseStatus((prev) => ({ ...prev, lastError: err.message }));
    });
  }, [connectFirebase]);

  const pushFullToCloud = useCallback(async () => {
    setFirebaseStatus((prev) => ({ ...prev, syncing: true, lastError: null }));
    try {
      await firebaseSync.pushFullState(dataRef.current);
      setFirebaseStatus((prev) => ({
        ...prev,
        syncing: false,
        lastSyncedAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      }));
      showToast(`Pushed roster to workspace "${firebaseSync.currentWorkspaceId}"`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud push failed';
      setFirebaseStatus((prev) => ({ ...prev, syncing: false, lastError: msg }));
      showToast(msg, 'error');
    }
  }, [showToast]);

  const signInEmail = useCallback(
    async (email: string, password: string, mode: 'login' | 'register') => {
      await firebaseSync.signInEmail(email, password, mode);
      showToast(`Signed in as ${email}`, 'success');
    },
    [showToast]
  );

  const signInGoogle = useCallback(async () => {
    const res = await firebaseSync.signInGoogle();
    showToast(`Signed in (${res.user.email || 'Google'})`, 'success');
  }, [showToast]);

  const signInAnonymous = useCallback(async () => {
    await firebaseSync.signInAnonymous();
    showToast('Signed in anonymously to Cloud Firestore', 'success');
  }, [showToast]);

  const signOutFirebase = useCallback(async () => {
    await firebaseSync.signOutUser();
    showToast('Signed out of Firebase', 'info');
  }, [showToast]);

  // --- Domain Mutations ---
  const toggleBlockLock = useCallback(
    (blockIdx: number) => {
      setData((prev) => {
        const lockedBlocks = { ...prev.lockedBlocks, [blockIdx]: !prev.lockedBlocks[blockIdx] };
        pushPatchSafe({ meta: { lockedBlocks } });
        showToast(
          lockedBlocks[blockIdx]
            ? `Block ${blockIdx + 1} locked (read-only)`
            : `Block ${blockIdx + 1} unlocked for editing`,
          'info'
        );
        return { ...prev, lockedBlocks };
      });
    },
    [pushPatchSafe, showToast]
  );

  const updateHorizonStartDate = useCallback(
    (dateStr: string) => {
      if (!dateStr) return;
      setData((prev) => ({ ...prev, horizonStartDate: dateStr }));
      pushPatchSafe({ meta: { horizonStartDate: dateStr } });
      showToast('Horizon start date updated', 'info');
    },
    [pushPatchSafe, showToast]
  );

  const updateCoverageRules = useCallback(
    (rules: CoverageRules) => {
      const normalized = getNormalizedCoverageRules(rules);
      setData((prev) => ({ ...prev, coverageRules: normalized }));
      pushPatchSafe({ meta: { coverageRules: normalized } });
      showToast('Coverage & WTD rules updated', 'success');
    },
    [pushPatchSafe, showToast]
  );

  const assignCell = useCallback(
    (staffId: string, dateStr: string, shiftCode: string) => {
      const key = `${staffId}_${dateStr}`;
      setData((prev) => {
        const nextAssignments = { ...prev.assignments, [key]: shiftCode };
        const nextRequests = { ...prev.requests };
        const reqExisted = Boolean(nextRequests[key]);
        if (reqExisted) delete nextRequests[key];
        pushPatchSafe({
          assignmentsUpsert: { [key]: shiftCode },
          requestsDelete: reqExisted ? [key] : undefined,
        });
        return { ...prev, assignments: nextAssignments, requests: nextRequests };
      });
      showToast(`Assigned ${shiftCode} on ${dateStr}`, 'success');
    },
    [pushPatchSafe, showToast]
  );

  const clearCell = useCallback(
    (staffId: string, dateStr: string) => {
      const key = `${staffId}_${dateStr}`;
      setData((prev) => {
        const nextAssignments = { ...prev.assignments };
        const nextRequests = { ...prev.requests };
        delete nextAssignments[key];
        delete nextRequests[key];
        pushPatchSafe({ assignmentsDelete: [key], requestsDelete: [key] });
        return { ...prev, assignments: nextAssignments, requests: nextRequests };
      });
      showToast('Cleared cell entry', 'info');
    },
    [pushPatchSafe, showToast]
  );

  const markCellSickAndBroadcast = useCallback(
    (staffId: string, dateStr: string) => {
      const key = `${staffId}_${dateStr}`;
      setData((prev) => {
        const prevShift = prev.assignments[key];
        const nextAssignments = { ...prev.assignments };
        delete nextAssignments[key];
        const req = { staffId, dateStr, type: 'SICK' as LeaveCode, reason: 'Unplanned Sickness' };
        const nextRequests = { ...prev.requests, [key]: req };
        let nextBank = prev.openBankShifts;
        let bankItem: BankShift | undefined;
        if (prevShift) {
          bankItem = {
            id: `bank-sick-${Date.now()}`,
            dateStr,
            shiftCode: prevShift,
            reason: `Sickness Backfill (${prevShift})`,
            claimedByStaffId: null,
          };
          nextBank = [bankItem, ...prev.openBankShifts];
        }
        pushPatchSafe({
          assignmentsDelete: [key],
          requestsUpsert: { [key]: req },
          bankUpsert: bankItem ? [bankItem] : undefined,
        });
        return { ...prev, assignments: nextAssignments, requests: nextRequests, openBankShifts: nextBank };
      });
      showToast('Logged sickness and broadcast bank backfill', 'success');
    },
    [pushPatchSafe, showToast]
  );

  const runAutoSuggest = useCallback(
    (startWeekIdx: number, endWeekIdx: number, overwrite: boolean) => {
      const current = dataRef.current;
      const { assignments, shiftsAssignedCount } = runAutoSuggestWeeks(
        current,
        startWeekIdx,
        endWeekIdx,
        overwrite
      );

      const upsert: Record<string, string> = {};
      const del: string[] = [];
      for (const [k, v] of Object.entries(assignments)) {
        if (current.assignments[k] !== v) upsert[k] = v;
      }
      for (const k of Object.keys(current.assignments)) {
        if (!(k in assignments)) del.push(k);
      }

      setData((prev) => ({ ...prev, assignments }));
      if (Object.keys(upsert).length > 0 || del.length > 0) {
        pushPatchSafe({ assignmentsUpsert: upsert, assignmentsDelete: del });
      }
      const nextData = { ...current, assignments };
      const unresolvedGaps = scanCoverageGaps(nextData, startWeekIdx, endWeekIdx).filter(
        (g) => !g.accepted
      );
      if (unresolvedGaps.length > 0) {
        showToast(
          `Auto-scheduled ${shiftsAssignedCount} shifts — ${unresolvedGaps.length} coverage gap(s) need attention.`,
          'error'
        );
        updateUiPrefs({ activeTab: 'gaps' });
      } else {
        showToast(`Auto-scheduled ${shiftsAssignedCount} shifts — all coverage targets met!`, 'success');
      }
      return shiftsAssignedCount;
    },
    [pushPatchSafe, showToast, updateUiPrefs]
  );

  const clearCurrentBlock = useCallback(() => {
    const blockIdx = uiPrefs.currentBlock;
    const current = dataRef.current;
    if (current.lockedBlocks[blockIdx]) {
      showToast(`Block ${blockIdx + 1} is locked. Unlock before clearing.`, 'error');
      return;
    }
    const blockStart = addDaysISO(current.horizonStartDate, blockIdx * 28);
    const delKeys: string[] = [];
    const nextAssignments = { ...current.assignments };
    for (let i = 0; i < 28; i++) {
      const dStr = addDaysISO(blockStart, i);
      for (const st of current.staff) {
        const key = `${st.id}_${dStr}`;
        if (key in nextAssignments) {
          delete nextAssignments[key];
          delKeys.push(key);
        }
      }
    }
    setData((prev) => ({ ...prev, assignments: nextAssignments }));
    if (delKeys.length > 0) pushPatchSafe({ assignmentsDelete: delKeys });
    showToast(`Cleared ${delKeys.length} shift(s) from Block ${blockIdx + 1}`, 'info');
  }, [pushPatchSafe, showToast, uiPrefs.currentBlock]);

  const saveStaff = useCallback(
    (staff: StaffMember) => {
      setData((prev) => {
        const idx = prev.staff.findIndex((s) => s.id === staff.id);
        const nextStaff =
          idx >= 0 ? prev.staff.map((s) => (s.id === staff.id ? staff : s)) : [...prev.staff, staff];
        return { ...prev, staff: nextStaff };
      });
      pushPatchSafe({ staffUpsert: [staff] });
      showToast(`Saved ${staff.name}`, 'success');
    },
    [pushPatchSafe, showToast]
  );

  const deleteStaff = useCallback(
    (staffId: string) => {
      const current = dataRef.current;
      const st = current.staff.find((s) => s.id === staffId);
      if (!st) return;
      const assignmentsDelete = Object.keys(current.assignments).filter((k) => k.startsWith(`${staffId}_`));
      const requestsDelete = Object.keys(current.requests).filter((k) => k.startsWith(`${staffId}_`));
      setData((prev) => {
        const nextAssignments = { ...prev.assignments };
        const nextRequests = { ...prev.requests };
        for (const k of assignmentsDelete) delete nextAssignments[k];
        for (const k of requestsDelete) delete nextRequests[k];
        return {
          ...prev,
          staff: prev.staff.filter((s) => s.id !== staffId),
          assignments: nextAssignments,
          requests: nextRequests,
        };
      });
      pushPatchSafe({ staffDelete: [staffId], assignmentsDelete, requestsDelete });
      showToast(`Removed ${st.name}`, 'info');
    },
    [pushPatchSafe, showToast]
  );

  const addLeaveRequests = useCallback(
    (
      staffId: string,
      startStr: string,
      endStr: string,
      type: LeaveCode,
      reason: string,
      urgent = false
    ) => {
      const current = dataRef.current;
      const nextAssignments = { ...current.assignments };
      const nextRequests = { ...current.requests };
      const reqUpsert: Record<string, (typeof current.requests)[string]> = {};
      const assignDel: string[] = [];
      const newBanks: BankShift[] = [];

      let curr = startStr;
      let count = 0;
      const cleanReason = reason.trim() || (type === 'SICK' ? 'Reported Sick' : 'Requested Leave');
      const isUrgent = Boolean(urgent);
      while (curr <= endStr && count < 28) {
        const key = `${staffId}_${curr}`;
        const prevShift = nextAssignments[key];
        if (prevShift) {
          delete nextAssignments[key];
          assignDel.push(key);
        }
        const entry = { staffId, dateStr: curr, type, reason: cleanReason, urgent: isUrgent };
        nextRequests[key] = entry;
        reqUpsert[key] = entry;
        if (type === 'SICK' && prevShift) {
          newBanks.push({
            id: `bank-sick-${Date.now()}-${count}`,
            dateStr: curr,
            shiftCode: prevShift,
            reason: `Sickness Backfill (${prevShift})`,
            claimedByStaffId: null,
          });
        }
        curr = addDaysISO(curr, 1);
        count++;
      }

      setData((prev) => ({
        ...prev,
        assignments: nextAssignments,
        requests: nextRequests,
        openBankShifts: [...newBanks, ...prev.openBankShifts],
      }));
      pushPatchSafe({
        requestsUpsert: reqUpsert,
        assignmentsDelete: assignDel.length ? assignDel : undefined,
        bankUpsert: newBanks.length ? newBanks : undefined,
      });
      showToast(
        isUrgent
          ? `Added ${count} day(s) of ${type} (Urgent / Red Request)`
          : `Added ${count} day(s) of ${type}`,
        'success'
      );
      return count;
    },
    [pushPatchSafe, showToast]
  );

  const toggleLeaveRequestUrgent = useCallback(
    (staffId: string, dateStr: string) => {
      const key = `${staffId}_${dateStr}`;
      const existing = dataRef.current.requests[key];
      if (!existing) return;
      const updated = { ...existing, urgent: !existing.urgent };
      setData((prev) => ({
        ...prev,
        requests: { ...prev.requests, [key]: updated },
      }));
      pushPatchSafe({ requestsUpsert: { [key]: updated } });
      showToast(
        updated.urgent ? 'Flagged request as Urgent (Red Request)' : 'Removed Urgent flag from request',
        'info'
      );
    },
    [pushPatchSafe, showToast]
  );

  const removeLeaveRequest = useCallback(
    (staffId: string, dateStr: string) => {
      const key = `${staffId}_${dateStr}`;
      setData((prev) => {
        const nextRequests = { ...prev.requests };
        delete nextRequests[key];
        return { ...prev, requests: nextRequests };
      });
      pushPatchSafe({ requestsDelete: [key] });
      showToast('Removed absence/leave record', 'info');
    },
    [pushPatchSafe, showToast]
  );

  const saveShiftPattern = useCallback(
    (shift: ShiftPattern, originalCode?: string) => {
      const current = dataRef.current;
      let nextShifts = [...current.shifts];
      const nextAssignments = { ...current.assignments };
      let nextBank = [...current.openBankShifts];

      const assignUpsert: Record<string, string> = {};
      const bankUpsert: BankShift[] = [];
      const shiftsDelete: string[] = [];

      if (originalCode) {
        const idx = nextShifts.findIndex((s) => s.code === originalCode);
        if (idx >= 0) nextShifts[idx] = shift;
        else nextShifts.push(shift);

        if (originalCode !== shift.code) {
          shiftsDelete.push(originalCode);
          nextShifts = nextShifts.filter((s, i) => !(s.code === shift.code && i !== idx));
          for (const [k, v] of Object.entries(nextAssignments)) {
            if (v === originalCode) {
              nextAssignments[k] = shift.code;
              assignUpsert[k] = shift.code;
            }
          }
          nextBank = nextBank.map((b) => {
            if (b.shiftCode === originalCode) {
              const updated = { ...b, shiftCode: shift.code };
              bankUpsert.push(updated);
              return updated;
            }
            return b;
          });
        }
      } else {
        const existingIdx = nextShifts.findIndex((s) => s.code === shift.code);
        if (existingIdx >= 0) nextShifts[existingIdx] = shift;
        else nextShifts.push(shift);
      }

      setData((prev) => ({
        ...prev,
        shifts: nextShifts,
        assignments: nextAssignments,
        openBankShifts: nextBank,
      }));
      pushPatchSafe({
        shiftsUpsert: [shift],
        shiftsDelete: shiftsDelete.length ? shiftsDelete : undefined,
        assignmentsUpsert: Object.keys(assignUpsert).length ? assignUpsert : undefined,
        bankUpsert: bankUpsert.length ? bankUpsert : undefined,
      });
      showToast(`Saved shift pattern ${shift.code}`, 'success');
    },
    [pushPatchSafe, showToast]
  );

  const deleteShiftPattern = useCallback(
    (code: string) => {
      const current = dataRef.current;
      if (current.shifts.length <= 2) {
        showToast('At least 2 shift definitions must remain', 'error');
        return false;
      }
      const nextAssignments = { ...current.assignments };
      const assignDel: string[] = [];
      for (const [k, v] of Object.entries(nextAssignments)) {
        if (v === code) {
          delete nextAssignments[k];
          assignDel.push(k);
        }
      }
      const bankDelete = current.openBankShifts.filter((b) => b.shiftCode === code).map((b) => b.id);
      const nextBank = current.openBankShifts.filter((b) => b.shiftCode !== code);

      setData((prev) => ({
        ...prev,
        shifts: prev.shifts.filter((s) => s.code !== code),
        assignments: nextAssignments,
        openBankShifts: nextBank,
      }));
      pushPatchSafe({
        shiftsDelete: [code],
        assignmentsDelete: assignDel.length ? assignDel : undefined,
        bankDelete: bankDelete.length ? bankDelete : undefined,
      });
      showToast(`Deleted shift pattern ${code}`, 'info');
      return true;
    },
    [pushPatchSafe, showToast]
  );

  const executeSwap = useCallback(
    (staffAId: string, dateA: string, staffBId: string, dateB: string) => {
      const current = dataRef.current;
      if (staffAId === staffBId) return { ok: false, error: 'Select two different staff members.' };
      const stA = current.staff.find((s) => s.id === staffAId);
      const stB = current.staff.find((s) => s.id === staffBId);
      if (!stA || !stB) return { ok: false, error: 'Selected staff member no longer exists.' };

      const blockA = getBlockIndexForDate(current.horizonStartDate, dateA);
      const blockB = getBlockIndexForDate(current.horizonStartDate, dateB);
      if ((blockA >= 0 && current.lockedBlocks[blockA]) || (blockB >= 0 && current.lockedBlocks[blockB])) {
        return { ok: false, error: 'Cannot swap shifts inside a locked roster block.' };
      }

      const keyA = `${staffAId}_${dateA}`;
      const keyB = `${staffBId}_${dateB}`;
      if (current.requests[keyA] || current.requests[keyB]) {
        return { ok: false, error: 'Cannot swap across a protected leave/sickness entry.' };
      }

      const codeA = current.assignments[keyA] || null;
      const codeB = current.assignments[keyB] || null;
      const nextAssignments = { ...current.assignments };
      const assignUpsert: Record<string, string> = {};
      const assignDelete: string[] = [];

      delete nextAssignments[keyA];
      delete nextAssignments[keyB];
      const newKeyA = `${staffBId}_${dateA}`;
      const newKeyB = `${staffAId}_${dateB}`;

      if (codeA) {
        nextAssignments[newKeyA] = codeA;
        assignUpsert[newKeyA] = codeA;
      } else {
        assignDelete.push(newKeyA);
      }
      if (codeB) {
        nextAssignments[newKeyB] = codeB;
        assignUpsert[newKeyB] = codeB;
      } else {
        assignDelete.push(newKeyB);
      }
      if (!assignUpsert[keyA]) assignDelete.push(keyA);
      if (!assignUpsert[keyB]) assignDelete.push(keyB);

      const historyEntry = {
        id: `sw-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        staffAName: stA.name,
        dateA,
        shiftA: codeA || 'OFF',
        staffBName: stB.name,
        dateB,
        shiftB: codeB || 'OFF',
      };

      setData((prev) => ({
        ...prev,
        assignments: nextAssignments,
        swapHistory: [historyEntry, ...prev.swapHistory],
      }));
      pushPatchSafe({
        assignmentsUpsert: Object.keys(assignUpsert).length ? assignUpsert : undefined,
        assignmentsDelete: assignDelete.length ? assignDelete : undefined,
        swapsUpsert: [historyEntry],
      });
      showToast(`Swapped shifts between ${stA.name} and ${stB.name}`, 'success');
      return { ok: true };
    },
    [pushPatchSafe, showToast]
  );

  const scanBankShortfalls = useCallback(() => {
    const current = dataRef.current;
    const blockIdx = uiPrefs.currentBlock;
    const blockStart = addDaysISO(current.horizonStartDate, blockIdx * 28);
    const addedBanks: BankShift[] = [];

    for (let i = 0; i < 28; i++) {
      const dStr = addDaysISO(blockStart, i);
      const cov = countDailyCoreCoverage(current, dStr);
      const dayGap = Math.max(0, cov.reqDayCore - cov.dayCore);
      const nightGap = Math.max(0, cov.reqNightCore - cov.nightCore);

      for (let g = 0; g < dayGap; g++) {
        const exists = current.openBankShifts.some(
          (b) => b.dateStr === dStr && b.shiftCode === 'LD' && b.reason.includes('Day Shortfall')
        );
        if (!exists && getShiftByCode(current.shifts, 'LD')) {
          addedBanks.push({
            id: `bank-day-${dStr}-${g}-${Date.now()}`,
            dateStr: dStr,
            shiftCode: 'LD',
            reason: `Day Shortfall Backfill (Block ${blockIdx + 1})`,
            claimedByStaffId: null,
          });
        }
      }
      for (let g = 0; g < nightGap; g++) {
        const exists = current.openBankShifts.some(
          (b) => b.dateStr === dStr && b.shiftCode === 'N' && b.reason.includes('Night Shortfall')
        );
        if (!exists && getShiftByCode(current.shifts, 'N')) {
          addedBanks.push({
            id: `bank-night-${dStr}-${g}-${Date.now()}`,
            dateStr: dStr,
            shiftCode: 'N',
            reason: `Night Shortfall Backfill (Block ${blockIdx + 1})`,
            claimedByStaffId: null,
          });
        }
      }
    }

    if (addedBanks.length > 0) {
      setData((prev) => ({
        ...prev,
        openBankShifts: [...addedBanks, ...prev.openBankShifts],
      }));
      pushPatchSafe({ bankUpsert: addedBanks });
      showToast(`Created ${addedBanks.length} bank shift(s) from shortfalls`, 'success');
    } else {
      showToast('No new shortfall bank shifts needed in this block', 'info');
    }
    return addedBanks.length;
  }, [pushPatchSafe, showToast, uiPrefs.currentBlock]);

  const postBankShiftForGap = useCallback(
    (dateStr: string, shiftCode: string, reason: string, count = 1) => {
      const current = dataRef.current;
      const existingOpen = current.openBankShifts.filter(
        (b) => b.dateStr === dateStr && !b.claimedByStaffId && b.shiftCode === shiftCode
      ).length;
      const needed = Math.max(0, count - existingOpen);
      if (needed === 0) {
        showToast('Bank shift(s) already posted for this period', 'info');
        return 0;
      }
      const addedBanks: BankShift[] = [];
      for (let i = 0; i < needed; i++) {
        addedBanks.push({
          id: `bank-gap-${dateStr}-${shiftCode}-${Date.now()}-${i}`,
          dateStr,
          shiftCode,
          reason,
          claimedByStaffId: null,
        });
      }
      setData((prev) => ({
        ...prev,
        openBankShifts: [...addedBanks, ...prev.openBankShifts],
      }));
      pushPatchSafe({ bankUpsert: addedBanks });
      showToast(`Posted ${needed} open bank shift(s) for ${dateStr}`, 'success');
      return needed;
    },
    [pushPatchSafe, showToast]
  );

  const acceptCoverageGap = useCallback(
    (gapKey: string, note?: string) => {
      const acceptedAt = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      setData((prev) => ({
        ...prev,
        acceptedGaps: {
          ...(prev.acceptedGaps ?? {}),
          [gapKey]: { gapKey, acceptedAt, note: note?.trim() || undefined },
        },
      }));
      showToast('Marked coverage gap as accepted as-is', 'info');
    },
    [showToast]
  );

  const acceptAllCoverageGaps = useCallback(
    (gapKeys: string[], note?: string) => {
      if (gapKeys.length === 0) return;
      const acceptedAt = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      setData((prev) => {
        const next = { ...(prev.acceptedGaps ?? {}) };
        for (const k of gapKeys) {
          next[k] = { gapKey: k, acceptedAt, note: note?.trim() || undefined };
        }
        return { ...prev, acceptedGaps: next };
      });
      showToast(`Accepted ${gapKeys.length} coverage gap(s) as-is`, 'info');
    },
    [showToast]
  );

  const reopenCoverageGap = useCallback(
    (gapKey: string) => {
      setData((prev) => {
        const next = { ...(prev.acceptedGaps ?? {}) };
        delete next[gapKey];
        return { ...prev, acceptedGaps: next };
      });
      showToast('Reopened coverage gap', 'info');
    },
    [showToast]
  );

  const claimBankShift = useCallback(
    (bankId: string) => {
      const current = dataRef.current;
      const target = current.openBankShifts.find((b) => b.id === bankId);
      if (!target) return;
      const nextStatus = target.claimedByStaffId ? null : 'NHSP-BANK';
      const updated = { ...target, claimedByStaffId: nextStatus };
      setData((prev) => ({
        ...prev,
        openBankShifts: prev.openBankShifts.map((b) => (b.id === bankId ? updated : b)),
      }));
      pushPatchSafe({ bankUpsert: [updated] });
      showToast(nextStatus ? 'Bank shift marked as claimed/filled' : 'Bank shift reopened', 'info');
    },
    [pushPatchSafe, showToast]
  );

  const removeBankShift = useCallback(
    (bankId: string) => {
      setData((prev) => ({
        ...prev,
        openBankShifts: prev.openBankShifts.filter((b) => b.id !== bankId),
      }));
      pushPatchSafe({ bankDelete: [bankId] });
      showToast('Removed bank shift', 'info');
    },
    [pushPatchSafe, showToast]
  );

  const importBackupJson = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText);
        const normalized = normalizeRosterData(parsed);
        if (!normalized) {
          showToast('Invalid backup file: missing staff or shifts arrays.', 'error');
          return false;
        }
        setData(normalized);
        showToast('Restored roster data from JSON backup (local)', 'success');
        return true;
      } catch {
        showToast('Error parsing JSON backup file.', 'error');
        return false;
      }
    },
    [showToast]
  );

  const resetDemoLocal = useCallback(() => {
    const fresh = createDefaultHospitalData();
    setData(fresh);
    setUiPrefs((prev) => ({ ...prev, currentBlock: 0, weekFilter: 'all' }));
    showToast(
      firebaseSync.currentUser
        ? 'Reset local view to demo data (cloud workspace untouched — use Push to overwrite cloud).'
        : 'Reset to fresh hospital demo data',
      'success'
    );
  }, [showToast]);

  const value = useMemo<RosterContextValue>(
    () => ({
      data,
      uiPrefs,
      firebaseStatus,
      toasts,
      confirmDialog,
      updateUiPrefs,
      showToast,
      dismissToast,
      openConfirm,
      closeConfirm,
      toggleBlockLock,
      updateHorizonStartDate,
      updateCoverageRules,
      assignCell,
      clearCell,
      markCellSickAndBroadcast,
      runAutoSuggest,
      clearCurrentBlock,
      saveStaff,
      deleteStaff,
      addLeaveRequests,
      toggleLeaveRequestUrgent,
      removeLeaveRequest,
      saveShiftPattern,
      deleteShiftPattern,
      executeSwap,
      scanBankShortfalls,
      postBankShiftForGap,
      claimBankShift,
      removeBankShift,
      acceptCoverageGap,
      acceptAllCoverageGaps,
      reopenCoverageGap,
      importBackupJson,
      resetDemoLocal,
      connectFirebase,
      pushFullToCloud,
      signInEmail,
      signInGoogle,
      signInAnonymous,
      signOutFirebase,
    }),
    [
      data,
      uiPrefs,
      firebaseStatus,
      toasts,
      confirmDialog,
      updateUiPrefs,
      showToast,
      dismissToast,
      openConfirm,
      closeConfirm,
      toggleBlockLock,
      updateHorizonStartDate,
      updateCoverageRules,
      assignCell,
      clearCell,
      markCellSickAndBroadcast,
      runAutoSuggest,
      clearCurrentBlock,
      saveStaff,
      deleteStaff,
      addLeaveRequests,
      toggleLeaveRequestUrgent,
      removeLeaveRequest,
      saveShiftPattern,
      deleteShiftPattern,
      executeSwap,
      scanBankShortfalls,
      postBankShiftForGap,
      claimBankShift,
      removeBankShift,
      acceptCoverageGap,
      acceptAllCoverageGaps,
      reopenCoverageGap,
      importBackupJson,
      resetDemoLocal,
      connectFirebase,
      pushFullToCloud,
      signInEmail,
      signInGoogle,
      signInAnonymous,
      signOutFirebase,
    ]
  );

  return <RosterContext.Provider value={value}>{children}</RosterContext.Provider>;
}

export function useRoster(): RosterContextValue {
  const ctx = useContext(RosterContext);
  if (!ctx) throw new Error('useRoster must be used inside <RosterProvider>');
  return ctx;
}
