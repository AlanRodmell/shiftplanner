import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { getNormalizedCoverageRules } from './scheduler';
import type {
  BankShift,
  CoverageRules,
  FirebaseConfig,
  LeaveRequest,
  RosterData,
  ShiftPattern,
  StaffMember,
  SwapHistoryEntry,
} from '../types/roster';

const APP_NAME = 'mediroster-app';
const CLIENT_INSTANCE_ID = 'client-' + Math.random().toString(36).slice(2, 10);

export interface WorkspacePatch {
  meta?: Partial<Pick<RosterData, 'horizonStartDate' | 'lockedBlocks' | 'coverageRules'>>;
  shiftsUpsert?: ShiftPattern[];
  shiftsDelete?: string[];
  staffUpsert?: StaffMember[];
  staffDelete?: string[];
  assignmentsUpsert?: Record<string, string>;
  assignmentsDelete?: string[];
  requestsUpsert?: Record<string, LeaveRequest>;
  requestsDelete?: string[];
  bankUpsert?: BankShift[];
  bankDelete?: string[];
  swapsUpsert?: SwapHistoryEntry[];
  swapsDelete?: string[];
}

export interface FirebaseCallbacks {
  onAuthChange: (user: User | null) => void;
  onRemoteData: (updater: (prev: RosterData) => RosterData, updatedByEmail?: string) => void;
  onSyncError: (message: string) => void;
  onSynced: () => void;
}

class FirebaseSyncService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private user: User | null = null;
  private workspaceId = 'acute-ward-4b';
  private projectId: string | null = null;
  private unsubAuth: Unsubscribe | null = null;
  private unsubSnapshots: Unsubscribe[] = [];

  get isInitialized() {
    return Boolean(this.app && this.auth && this.db);
  }

  get currentUser() {
    return this.user;
  }

  get currentWorkspaceId() {
    return this.workspaceId;
  }

  get currentProjectId() {
    return this.projectId;
  }

  parseConfigInput(rawInput: string): FirebaseConfig {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      throw new Error('Firebase config JSON cannot be empty.');
    }
    const normalized = trimmed
      .replace(/[\u00A0\u2000-\u200B]/g, ' ')
      .replace(/^(const|let|var)\s+\w+\s*=\s*/, '')
      .replace(/;$/, '')
      .trim();

    const parsed = JSON.parse(normalized) as Partial<FirebaseConfig>;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Config must be a valid JSON object.');
    }
    if (!parsed.apiKey || !parsed.projectId || !parsed.authDomain || !parsed.appId) {
      throw new Error('Config must include apiKey, authDomain, projectId, and appId.');
    }
    return parsed as FirebaseConfig;
  }

  async connect(
    config: FirebaseConfig,
    workspaceId: string,
    callbacks: FirebaseCallbacks
  ): Promise<void> {
    this.unsubscribeSnapshots();
    if (this.unsubAuth) {
      this.unsubAuth();
      this.unsubAuth = null;
    }

    const existing = getApps().find((a) => a.name === APP_NAME);
    const sameProject = existing && this.projectId === config.projectId;

    if (!sameProject && existing) {
      await deleteApp(existing);
      this.app = null;
      this.auth = null;
      this.db = null;
      this.user = null;
    }

    this.app = sameProject && existing ? existing : initializeApp(config, APP_NAME);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
    this.projectId = config.projectId;
    this.workspaceId = workspaceId.trim() || 'acute-ward-4b';

    this.unsubAuth = onAuthStateChanged(this.auth, (user) => {
      this.user = user;
      callbacks.onAuthChange(user);
      if (user) {
        this.subscribeWorkspace(this.workspaceId, callbacks);
      } else {
        this.unsubscribeSnapshots();
      }
    });
  }

  private unsubscribeSnapshots(): void {
    for (const unsub of this.unsubSnapshots) {
      try {
        unsub();
      } catch {
        // ignore unsubscribe errors
      }
    }
    this.unsubSnapshots = [];
  }

  private workspaceDocRef(workspaceId: string) {
    if (!this.db) throw new Error('Firestore not initialized');
    return doc(this.db, 'workspaces', workspaceId);
  }

  private subscribeWorkspace(workspaceId: string, callbacks: FirebaseCallbacks): void {
    if (!this.db || !this.user) return;
    this.unsubscribeSnapshots();

    const wsRef = this.workspaceDocRef(workspaceId);
    const handleErr = (err: Error) => {
      callbacks.onSyncError(err.message || 'Firestore sync error');
    };

    // 1. Workspace metadata (horizon, locked blocks, coverage rules)
    this.unsubSnapshots.push(
      onSnapshot(
        wsRef,
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data() as {
            horizonStartDate?: string;
            lockedBlocks?: Record<number, boolean>;
            coverageRules?: CoverageRules;
            updatedByClient?: string;
            updatedByEmail?: string;
          };
          if (d.updatedByClient === CLIENT_INSTANCE_ID) return;
          callbacks.onRemoteData(
            (prev) => ({
              ...prev,
              horizonStartDate: d.horizonStartDate ?? prev.horizonStartDate,
              lockedBlocks: d.lockedBlocks ?? prev.lockedBlocks,
              coverageRules: d.coverageRules
                ? getNormalizedCoverageRules(d.coverageRules)
                : prev.coverageRules,
            }),
            d.updatedByEmail
          );
          callbacks.onSynced();
        },
        handleErr
      )
    );

    // 2. Shifts subcollection
    this.unsubSnapshots.push(
      onSnapshot(
        collection(wsRef, 'shifts'),
        (snap) => {
          if (snap.empty || snap.metadata.hasPendingWrites) return;
          const shifts = snap.docs
            .map((docSnap) => docSnap.data() as ShiftPattern)
            .filter((s) => Boolean(s.code));
          if (shifts.length > 0) {
            callbacks.onRemoteData((prev) => ({ ...prev, shifts }));
            callbacks.onSynced();
          }
        },
        handleErr
      )
    );

    // 3. Staff subcollection
    this.unsubSnapshots.push(
      onSnapshot(
        collection(wsRef, 'staff'),
        (snap) => {
          if (snap.empty || snap.metadata.hasPendingWrites) return;
          const staff = snap.docs
            .map((docSnap) => docSnap.data() as StaffMember)
            .filter((s) => Boolean(s.id));
          callbacks.onRemoteData((prev) => ({ ...prev, staff }));
          callbacks.onSynced();
        },
        handleErr
      )
    );

    // 4. Assignments subcollection (per-cell docs prevent concurrent edit clobbering)
    this.unsubSnapshots.push(
      onSnapshot(
        collection(wsRef, 'assignments'),
        (snap) => {
          if (snap.metadata.hasPendingWrites) return;
          const changes = snap.docChanges();
          if (changes.length === 0) return;
          callbacks.onRemoteData((prev) => {
            const next = { ...prev.assignments };
            for (const ch of changes) {
              const key = ch.doc.id;
              if (ch.type === 'removed') {
                delete next[key];
              } else {
                const payload = ch.doc.data() as { shiftCode?: string };
                if (payload.shiftCode) next[key] = payload.shiftCode;
              }
            }
            return { ...prev, assignments: next };
          });
          callbacks.onSynced();
        },
        handleErr
      )
    );

    // 5. Leave/sickness requests subcollection
    this.unsubSnapshots.push(
      onSnapshot(
        collection(wsRef, 'requests'),
        (snap) => {
          if (snap.metadata.hasPendingWrites) return;
          const changes = snap.docChanges();
          if (changes.length === 0) return;
          callbacks.onRemoteData((prev) => {
            const next = { ...prev.requests };
            for (const ch of changes) {
              if (ch.type === 'removed') delete next[ch.doc.id];
              else next[ch.doc.id] = ch.doc.data() as LeaveRequest;
            }
            return { ...prev, requests: next };
          });
          callbacks.onSynced();
        },
        handleErr
      )
    );

    // 6. Bank shifts subcollection
    this.unsubSnapshots.push(
      onSnapshot(
        collection(wsRef, 'bankShifts'),
        (snap) => {
          if (snap.metadata.hasPendingWrites) return;
          const openBankShifts = snap.docs
            .map((d) => d.data() as BankShift)
            .filter((b) => Boolean(b.id));
          callbacks.onRemoteData((prev) => ({ ...prev, openBankShifts }));
          callbacks.onSynced();
        },
        handleErr
      )
    );

    // 7. Swap history subcollection
    this.unsubSnapshots.push(
      onSnapshot(
        collection(wsRef, 'swapHistory'),
        (snap) => {
          if (snap.metadata.hasPendingWrites) return;
          const swapHistory = snap.docs
            .map((d) => d.data() as SwapHistoryEntry)
            .sort((a, b) => (b.id > a.id ? 1 : -1));
          callbacks.onRemoteData((prev) => ({ ...prev, swapHistory }));
          callbacks.onSynced();
        },
        handleErr
      )
    );
  }

  /** Pushes an atomic patch of only changed records to Firestore. */
  async pushPatch(patch: WorkspacePatch): Promise<void> {
    if (!this.db || !this.user) return;
    const wsRef = this.workspaceDocRef(this.workspaceId);
    const metaFields = {
      updatedAt: serverTimestamp(),
      updatedByUid: this.user.uid,
      updatedByEmail: this.user.email || (this.user.isAnonymous ? 'Anonymous' : 'Staff'),
      updatedByClient: CLIENT_INSTANCE_ID,
    };

    type Op = () => ReturnType<typeof writeBatch> | void;
    const ops: Array<{ type: 'set' | 'delete'; ref: ReturnType<typeof doc>; data?: Record<string, unknown> }> = [];
    void (null as unknown as Op);

    if (patch.meta) {
      ops.push({ type: 'set', ref: wsRef, data: { ...patch.meta, ...metaFields } });
    }
    for (const sh of patch.shiftsUpsert ?? []) {
      ops.push({ type: 'set', ref: doc(wsRef, 'shifts', sh.code), data: { ...sh, ...metaFields } });
    }
    for (const code of patch.shiftsDelete ?? []) {
      ops.push({ type: 'delete', ref: doc(wsRef, 'shifts', code) });
    }
    for (const st of patch.staffUpsert ?? []) {
      ops.push({ type: 'set', ref: doc(wsRef, 'staff', st.id), data: { ...st, ...metaFields } });
    }
    for (const id of patch.staffDelete ?? []) {
      ops.push({ type: 'delete', ref: doc(wsRef, 'staff', id) });
    }
    for (const [key, shiftCode] of Object.entries(patch.assignmentsUpsert ?? {})) {
      ops.push({
        type: 'set',
        ref: doc(wsRef, 'assignments', key),
        data: { shiftCode, ...metaFields },
      });
    }
    for (const key of patch.assignmentsDelete ?? []) {
      ops.push({ type: 'delete', ref: doc(wsRef, 'assignments', key) });
    }
    for (const [key, req] of Object.entries(patch.requestsUpsert ?? {})) {
      ops.push({ type: 'set', ref: doc(wsRef, 'requests', key), data: { ...req, ...metaFields } });
    }
    for (const key of patch.requestsDelete ?? []) {
      ops.push({ type: 'delete', ref: doc(wsRef, 'requests', key) });
    }
    for (const b of patch.bankUpsert ?? []) {
      ops.push({ type: 'set', ref: doc(wsRef, 'bankShifts', b.id), data: { ...b, ...metaFields } });
    }
    for (const id of patch.bankDelete ?? []) {
      ops.push({ type: 'delete', ref: doc(wsRef, 'bankShifts', id) });
    }
    for (const sw of patch.swapsUpsert ?? []) {
      ops.push({ type: 'set', ref: doc(wsRef, 'swapHistory', sw.id), data: { ...sw, ...metaFields } });
    }
    for (const id of patch.swapsDelete ?? []) {
      ops.push({ type: 'delete', ref: doc(wsRef, 'swapHistory', id) });
    }

    // Firestore writeBatch limit is 500 ops; chunk at 400.
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(this.db);
      for (const op of ops.slice(i, i + 400)) {
        if (op.type === 'set' && op.data) {
          batch.set(op.ref, op.data, { merge: true });
        } else if (op.type === 'delete') {
          batch.delete(op.ref);
        }
      }
      await batch.commit();
    }
  }

  /** Full workspace seed/upload (explicit manual push). */
  async pushFullState(data: RosterData): Promise<void> {
    if (!this.db || !this.user) {
      throw new Error('Sign in to Firebase before pushing to the cloud.');
    }
    await this.pushPatch({
      meta: {
        horizonStartDate: data.horizonStartDate,
        lockedBlocks: data.lockedBlocks,
        coverageRules: data.coverageRules,
      },
      shiftsUpsert: data.shifts,
      staffUpsert: data.staff,
      assignmentsUpsert: data.assignments,
      requestsUpsert: data.requests,
      bankUpsert: data.openBankShifts,
      swapsUpsert: data.swapHistory,
    });
  }

  /** Pulls meta check to see if workspace exists in cloud. */
  async workspaceExists(workspaceId: string): Promise<boolean> {
    if (!this.db || !this.user) return false;
    const snap = await getDoc(this.workspaceDocRef(workspaceId));
    return snap.exists();
  }

  async signInEmail(email: string, password: string, mode: 'login' | 'register') {
    if (!this.auth) throw new Error('Firebase is not connected.');
    return mode === 'register'
      ? createUserWithEmailAndPassword(this.auth, email, password)
      : signInWithEmailAndPassword(this.auth, email, password);
  }

  async signInGoogle() {
    if (!this.auth) throw new Error('Firebase is not connected.');
    return signInWithPopup(this.auth, new GoogleAuthProvider());
  }

  async signInAnonymous() {
    if (!this.auth) throw new Error('Firebase is not connected.');
    return signInAnonymously(this.auth);
  }

  async signOutUser() {
    if (!this.auth) return;
    this.unsubscribeSnapshots();
    await signOut(this.auth);
  }

  async deleteAssignment(key: string) {
    if (!this.db || !this.user) return;
    await deleteDoc(doc(this.workspaceDocRef(this.workspaceId), 'assignments', key));
  }

  async setAssignment(key: string, shiftCode: string) {
    if (!this.db || !this.user) return;
    await setDoc(
      doc(this.workspaceDocRef(this.workspaceId), 'assignments', key),
      {
        shiftCode,
        updatedAt: serverTimestamp(),
        updatedByUid: this.user.uid,
        updatedByEmail: this.user.email || (this.user.isAnonymous ? 'Anonymous' : 'Staff'),
        updatedByClient: CLIENT_INSTANCE_ID,
      },
      { merge: true }
    );
  }
}

export const firebaseSync = new FirebaseSyncService();
