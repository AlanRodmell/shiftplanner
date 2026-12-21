import { Cloud, Flag, LogOut, Sparkles, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { useRoster } from '../context/RosterContext';
import {
  BAND_OPTIONS,
  COMPETENCY_LIST,
  COMPETENCY_META,
  DAY_NAMES_SHORT,
  DAY_ORDER_MON_FIRST,
  FLEX_PATTERN_OPTIONS,
} from '../lib/constants';
import { addDaysISO, formatDisplayDate } from '../lib/dates';
import { downloadStaffIcsFile } from '../lib/exports';
import { firebaseSync } from '../lib/firebase';
import { checkShiftCompatibility, formatFlexShortSummary } from '../lib/scheduler';
import { loadSavedFirebaseSettings } from '../lib/storage';
import type { CompetencyCode, CoverageRules, FlexPattern, StaffMember } from '../types/roster';

function ModalFrame({
  title,
  onClose,
  wide,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`modal-card ${wide ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal() {
  const { confirmDialog, closeConfirm } = useRoster();
  if (!confirmDialog) return null;

  return (
    <ModalFrame
      title={confirmDialog.title}
      onClose={closeConfirm}
      footer={
        <>
          <button type="button" className="btn" onClick={closeConfirm}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${confirmDialog.danger ? 'btn-danger-solid' : 'btn-primary'}`}
            onClick={() => {
              confirmDialog.onConfirm();
              closeConfirm();
            }}
          >
            {confirmDialog.confirmLabel ?? 'Confirm'}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, color: '#334155', fontSize: 13 }}>{confirmDialog.message}</p>
    </ModalFrame>
  );
}

export function CellAssignModal({
  staffId,
  dateStr,
  onClose,
}: {
  staffId: string;
  dateStr: string;
  onClose: () => void;
}) {
  const { data, assignCell, clearCell, markCellSickAndBroadcast, toggleLeaveRequestUrgent } = useRoster();
  const st = data.staff.find((s) => s.id === staffId);
  if (!st) return null;

  const existingReq = data.requests[`${st.id}_${dateStr}`];
  const prevDate = addDaysISO(dateStr, -1);
  const nextDate = addDaysISO(dateStr, 1);
  const prevCode = data.assignments[`${st.id}_${prevDate}`] ?? data.requests[`${st.id}_${prevDate}`]?.type ?? 'OFF';
  const nextCode = data.assignments[`${st.id}_${nextDate}`] ?? data.requests[`${st.id}_${nextDate}`]?.type ?? 'OFF';

  return (
    <ModalFrame
      title={`${st.name} — ${formatDisplayDate(dateStr)}`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              markCellSickAndBroadcast(st.id, dateStr);
              onClose();
            }}
          >
            Mark Sick &amp; Broadcast Bank
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              clearCell(st.id, dateStr);
              onClose();
            }}
          >
            Clear Cell
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div className="muted-box">
        <strong>Adjacent shifts:</strong> Prev ({formatDisplayDate(prevDate)}): <strong>{prevCode}</strong> • Next ({formatDisplayDate(nextDate)}): <strong>{nextCode}</strong>
      </div>
      <div className="muted-box" style={{ background: '#eff6ff', borderColor: '#bfdbfe', color: '#1e3a8a' }}>
        <strong>Flex agreement:</strong> {formatFlexShortSummary(st.flex)} (Max {st.flex.maxConsecutive} consec)
      </div>
      {existingReq && (
        <div
          className={existingReq.urgent ? 'error-box' : 'warn-box'}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 12px' }}
        >
          <span>
            <strong>{existingReq.urgent ? 'URGENT (Red Request) — ' : ''}Logged {existingReq.type}:</strong>{' '}
            {existingReq.reason}
          </span>
          <button
            type="button"
            className={`btn btn-sm ${existingReq.urgent ? '' : 'btn-danger'}`}
            onClick={() => toggleLeaveRequestUrgent(st.id, dateStr)}
          >
            <Flag size={12} /> {existingReq.urgent ? 'Remove Urgent' : 'Flag Urgent'}
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {data.shifts.map((sh) => {
          const check = checkShiftCompatibility(data, st, sh, dateStr, true);
          return (
            <button
              key={sh.code}
              type="button"
              onClick={() => {
                assignCell(st.id, dateStr, sh.code);
                onClose();
              }}
              style={{
                textAlign: 'left',
                border: `1px solid ${check.hasHardCollision ? '#fca5a5' : check.valid ? '#e2e8f0' : '#fcd34d'}`,
                borderRadius: 10,
                padding: '10px 12px',
                background: check.hasHardCollision ? '#fef2f2' : check.valid ? '#fff' : '#fffbeb',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`legend-chip shift-${sh.color}`} style={{ padding: '2px 8px' }}>
                    {sh.code}
                  </span>
                  <strong>{sh.name}</strong>
                </div>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  {sh.start}–{sh.end} ({sh.hours}h)
                </span>
              </div>
              {check.reasons.length > 0 && (
                <div style={{ fontSize: 11, color: check.hasHardCollision ? '#991b1b' : '#92400e' }}>
                  {check.reasons.join(' • ')}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </ModalFrame>
  );
}

export function StaffEditorModal({
  staffId,
  onClose,
}: {
  staffId?: string;
  onClose: () => void;
}) {
  const { data, saveStaff } = useRoster();
  const existing = staffId ? data.staff.find((s) => s.id === staffId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [band, setBand] = useState(existing?.band ?? 'Band 5');
  const [role, setRole] = useState(existing?.role ?? 'Registered Staff Nurse');
  const [weeklyHours, setWeeklyHours] = useState(existing?.weeklyHours ?? 34.5);
  const [annualLeaveAllowance, setAnnualLeaveAllowance] = useState(existing?.annualLeaveAllowance ?? 202.5);
  const [isCore, setIsCore] = useState(existing?.isCore ?? true);
  const [competencies, setCompetencies] = useState<CompetencyCode[]>(existing?.competencies ?? ['IV']);
  const [pattern, setPattern] = useState<FlexPattern>(existing?.flex.pattern ?? 'ALL');
  const [unavailableDays, setUnavailableDays] = useState<number[]>(existing?.flex.unavailableDays ?? []);
  const [maxConsecutive, setMaxConsecutive] = useState(existing?.flex.maxConsecutive ?? 4);
  const [note, setNote] = useState(existing?.flex.note ?? '');

  const toggleSkill = (sk: CompetencyCode) => {
    setCompetencies((prev) => (prev.includes(sk) ? prev.filter((x) => x !== sk) : [...prev, sk]));
  };
  const toggleDay = (dow: number) => {
    setUnavailableDays((prev) => (prev.includes(dow) ? prev.filter((x) => x !== dow) : [...prev, dow]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const member: StaffMember = {
      id: existing?.id ?? `st-${Date.now()}`,
      name: name.trim(),
      band,
      role: role.trim() || 'Registered Nurse',
      weeklyHours: Number(weeklyHours) || 37.5,
      annualLeaveAllowance: Number(annualLeaveAllowance) || 202.5,
      isCore,
      competencies,
      flex: {
        pattern,
        unavailableDays,
        maxConsecutive: Math.max(1, Number(maxConsecutive) || 4),
        note: note.trim(),
      },
    };
    saveStaff(member);
    onClose();
  };

  return (
    <ModalFrame title={existing ? `Edit ${existing.name}` : 'Add Staff Member'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="form-row">
          <div>
            <label className="label" htmlFor="st-name">Full Name</label>
            <input id="st-name" className="input" style={{ width: '100%' }} value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="st-band">Agenda for Change Band</label>
            <select id="st-band" className="select" style={{ width: '100%' }} value={band} onChange={(e) => setBand(e.target.value)}>
              {BAND_OPTIONS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="st-role">Role Title</label>
            <input id="st-role" className="input" style={{ width: '100%' }} value={role} onChange={(e) => setRole(e.target.value)} />
          </div>
        </div>

        <div className="form-row">
          <div>
            <label className="label" htmlFor="st-hours">Contract Hrs/Week</label>
            <input id="st-hours" type="number" step="0.5" min="0" max="60" className="input" style={{ width: '100%' }} value={weeklyHours} onChange={(e) => setWeeklyHours(Number(e.target.value))} />
          </div>
          <div>
            <label className="label" htmlFor="st-al">Annual Leave Allowance (h)</label>
            <input id="st-al" type="number" step="0.5" min="0" className="input" style={{ width: '100%' }} value={annualLeaveAllowance} onChange={(e) => setAnnualLeaveAllowance(Number(e.target.value))} />
          </div>
          <div>
            <label className="label" htmlFor="st-maxc">Max Consecutive Shifts</label>
            <input id="st-maxc" type="number" min="1" max="7" className="input" style={{ width: '100%' }} value={maxConsecutive} onChange={(e) => setMaxConsecutive(Number(e.target.value))} />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 6 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
              <input type="checkbox" checked={isCore} onChange={(e) => setIsCore(e.target.checked)} />
              Counts as Core Ward Staff
            </label>
          </div>
        </div>

        <div>
          <span className="label">Clinical Competencies</span>
          <div className="check-pills">
            {COMPETENCY_LIST.map((sk) => (
              <button
                key={sk}
                type="button"
                className={`check-pill ${competencies.includes(sk) ? 'selected' : ''}`}
                onClick={() => toggleSkill(sk)}
              >
                {sk} — {COMPETENCY_META[sk].label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-row">
          <div>
            <label className="label" htmlFor="st-pattern">Flex Shift Pattern</label>
            <select id="st-pattern" className="select" style={{ width: '100%' }} value={pattern} onChange={(e) => setPattern(e.target.value as FlexPattern)}>
              {FLEX_PATTERN_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <span className="label">Fixed Unavailable Days</span>
            <div className="check-pills">
              {[1, 2, 3, 4, 5, 6, 0].map((dow) => (
                <button
                  key={dow}
                  type="button"
                  className={`check-pill ${unavailableDays.includes(dow) ? 'selected' : ''}`}
                  onClick={() => toggleDay(dow)}
                >
                  {DAY_NAMES_SHORT[dow]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="st-note">Flex Agreement Note</label>
          <input id="st-note" className="input" style={{ width: '100%' }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional occupational health or childcare note" />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Staff Member</button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function AutoScheduleModal({ onClose }: { onClose: () => void }) {
  const { data, uiPrefs, runAutoSuggest } = useRoster();
  const [scope, setScope] = useState<'block' | 'all'>('block');
  const [overwrite, setOverwrite] = useState(true);

  const handleRun = () => {
    const startWk = scope === 'block' ? uiPrefs.currentBlock * 4 : 0;
    const endWk = scope === 'block' ? startWk + 3 : 11;
    runAutoSuggest(startWk, endWk, overwrite);
    onClose();
  };

  return (
    <ModalFrame
      title="Auto-Suggest Roster Engine"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={handleRun}>
            <Sparkles size={14} /> Run Auto-Suggest
          </button>
        </>
      }
    >
      <div className="muted-box">
        Targets: <strong>Day Core {data.coverageRules.minDayCore}</strong> •{' '}
        <strong>Night Core {data.coverageRules.minNightCore}</strong> •{' '}
        <strong>Min Rest {data.coverageRules.minRestHours}h</strong>
      </div>
      <div>
        <span className="label">Scope</span>
        <div className="check-pills">
          <button type="button" className={`check-pill ${scope === 'block' ? 'selected' : ''}`} onClick={() => setScope('block')}>
            Current Block (Block {uiPrefs.currentBlock + 1}, 4 wks)
          </button>
          <button type="button" className={`check-pill ${scope === 'all' ? 'selected' : ''}`} onClick={() => setScope('all')}>
            Full 12-Week Horizon
          </button>
        </div>
      </div>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
        <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
        Overwrite existing shifts in selected range (approved leave is always respected)
      </label>
    </ModalFrame>
  );
}

export function CoverageRulesModal({ onClose }: { onClose: () => void }) {
  const { data, updateCoverageRules } = useRoster();
  const [rules, setRules] = useState<CoverageRules>(() => JSON.parse(JSON.stringify(data.coverageRules)));

  const applyDefaults = () => {
    const perDay: CoverageRules['perDay'] = {};
    for (let d = 0; d <= 6; d++) {
      const isWknd = d === 0 || d === 6;
      perDay[d] = {
        day: isWknd ? rules.weekendDayCore : rules.minDayCore,
        night: isWknd ? rules.weekendNightCore : rules.minNightCore,
      };
    }
    setRules({ ...rules, perDay });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCoverageRules(rules);
    onClose();
  };

  return (
    <ModalFrame title="Coverage & WTD Rules" onClose={onClose} wide>
      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="form-row">
          <div>
            <label className="label">Weekday Day Core</label>
            <input type="number" min="0" className="input" style={{ width: '100%' }} value={rules.minDayCore} onChange={(e) => setRules({ ...rules, minDayCore: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Weekday Night Core</label>
            <input type="number" min="0" className="input" style={{ width: '100%' }} value={rules.minNightCore} onChange={(e) => setRules({ ...rules, minNightCore: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Weekend Day Core</label>
            <input type="number" min="0" className="input" style={{ width: '100%' }} value={rules.weekendDayCore} onChange={(e) => setRules({ ...rules, weekendDayCore: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Weekend Night Core</label>
            <input type="number" min="0" className="input" style={{ width: '100%' }} value={rules.weekendNightCore} onChange={(e) => setRules({ ...rules, weekendNightCore: Number(e.target.value) })} />
          </div>
        </div>

        <div className="form-row">
          <div>
            <label className="label">Min Senior Day (B6+)</label>
            <input type="number" min="0" className="input" style={{ width: '100%' }} value={rules.minSeniorDay} onChange={(e) => setRules({ ...rules, minSeniorDay: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Min Senior Night (B6+)</label>
            <input type="number" min="0" className="input" style={{ width: '100%' }} value={rules.minSeniorNight} onChange={(e) => setRules({ ...rules, minSeniorNight: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Min Rest Hours (WTD)</label>
            <input type="number" min="0" max="24" step="0.5" className="input" style={{ width: '100%' }} value={rules.minRestHours} onChange={(e) => setRules({ ...rules, minRestHours: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Max Weekly Hrs (WTD)</label>
            <input type="number" min="1" max="80" step="0.5" className="input" style={{ width: '100%' }} value={rules.maxWtdWeeklyHours} onChange={(e) => setRules({ ...rules, maxWtdWeeklyHours: Number(e.target.value) })} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="label" style={{ margin: 0 }}>Per-Day Overrides (0 allowed for closed days)</span>
          <button type="button" className="btn btn-sm" onClick={applyDefaults}>
            Apply Weekday/Weekend Defaults
          </button>
        </div>
        <div className="grid-7">
          {DAY_ORDER_MON_FIRST.map(({ dow, label }) => (
            <div key={dow} className="muted-box" style={{ padding: 8 }}>
              <div style={{ fontWeight: 700, marginBottom: 4, textAlign: 'center' }}>{label}</div>
              <label style={{ fontSize: 10, display: 'block' }}>Day</label>
              <input
                type="number"
                min="0"
                className="input"
                style={{ width: '100%', marginBottom: 4 }}
                value={rules.perDay[dow]?.day ?? 0}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    perDay: {
                      ...rules.perDay,
                      [dow]: { ...rules.perDay[dow], day: Number(e.target.value) },
                    },
                  })
                }
              />
              <label style={{ fontSize: 10, display: 'block' }}>Night</label>
              <input
                type="number"
                min="0"
                className="input"
                style={{ width: '100%' }}
                value={rules.perDay[dow]?.night ?? 0}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    perDay: {
                      ...rules.perDay,
                      [dow]: { ...rules.perDay[dow], night: Number(e.target.value) },
                    },
                  })
                }
              />
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Rules</button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function FirebaseModal({ onClose }: { onClose: () => void }) {
  const {
    firebaseStatus,
    connectFirebase,
    pushFullToCloud,
    signInEmail,
    signInGoogle,
    signInAnonymous,
    signOutFirebase,
    showToast,
  } = useRoster();

  const initial = loadSavedFirebaseSettings();
  const [workspaceId, setWorkspaceId] = useState(initial.workspaceId);
  const [configText, setConfigText] = useState(JSON.stringify(initial.config, null, 2));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleReconnect = async () => {
    setBusy(true);
    try {
      const parsed = firebaseSync.parseConfigInput(configText);
      await connectFirebase(parsed, workspaceId);
      setConfigText(JSON.stringify(parsed, null, 2));
      showToast(`Connected to Firebase project "${parsed.projectId}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid Firebase config', 'error');
    } finally {
      setBusy(false);
    }
  };

  const runAuth = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Firebase Cloud Sync (Per-Record Firestore)" onClose={onClose} wide>
      <div className={firebaseStatus.connected ? 'ok-box' : firebaseStatus.lastError ? 'error-box' : 'warn-box'}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <strong>
              {firebaseStatus.connected
                ? `Connected as ${firebaseStatus.userEmail}`
                : firebaseStatus.initialized
                  ? `Firebase ready (${firebaseStatus.projectId}) — Sign in to sync`
                  : 'Local Browser Storage Mode'}
            </strong>
            <div style={{ fontSize: 11, marginTop: 2 }}>
              Collection: <code>workspaces/{firebaseStatus.workspaceId}/&#123;shifts,staff,assignments,requests,bankShifts,swapHistory&#125;</code>
              {firebaseStatus.lastSyncedAt ? ` • Last sync ${firebaseStatus.lastSyncedAt}` : ''}
            </div>
            {firebaseStatus.lastError && (
              <div style={{ fontSize: 11, marginTop: 4 }}>{firebaseStatus.lastError}</div>
            )}
          </div>
          {firebaseStatus.connected && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void pushFullToCloud()}>
                <Upload size={12} /> Push All Local
              </button>
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void signOutFirebase()}>
                <LogOut size={12} /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label className="label" htmlFor="fb-ws">Step 1: Workspace ID</label>
          <input id="fb-ws" className="input" value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)} />
          <label className="label" htmlFor="fb-cfg">Firebase Web Config (JSON)</label>
          <textarea
            id="fb-cfg"
            className="textarea"
            rows={8}
            style={{ fontFamily: 'monospace', fontSize: 11 }}
            value={configText}
            onChange={(e) => setConfigText(e.target.value)}
          />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleReconnect()}>
            <Cloud size={14} /> Save &amp; Connect Workspace
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="label">Step 2: Sign In</span>
          <input
            type="email"
            className="input"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            className="input"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={busy || !email || !password}
              onClick={() => void runAuth(() => signInEmail(email, password, 'login'))}
            >
              Sign In
            </button>
            <button
              type="button"
              className="btn"
              style={{ flex: 1 }}
              disabled={busy || !email || !password}
              onClick={() => void runAuth(() => signInEmail(email, password, 'register'))}
            >
              Register
            </button>
          </div>
          <button type="button" className="btn" disabled={busy} onClick={() => void runAuth(signInGoogle)}>
            Continue with Google
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void runAuth(signInAnonymous)}>
            Anonymous Sign-In (Demo)
          </button>
          <div className="muted-box" style={{ fontSize: 11 }}>
            <strong>Security note:</strong> Unlike the legacy single-blob version, this app stores each shift, staff member, and assignment as its own Firestore document so concurrent edits don&apos;t overwrite each other. Local filters and block tabs are never pushed to the cloud.
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

export function IcsExportModal({ onClose }: { onClose: () => void }) {
  const { data, showToast } = useRoster();
  const [staffId, setStaffId] = useState(data.staff[0]?.id ?? '');

  return (
    <ModalFrame
      title="Export Staff Calendar (.ICS)"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (downloadStaffIcsFile(data, staffId)) {
                showToast('Downloaded .ics calendar file', 'success');
                onClose();
              }
            }}
          >
            Download .ICS
          </button>
        </>
      }
    >
      <label className="label" htmlFor="ics-staff">Select Staff Member</label>
      <select id="ics-staff" className="select" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
        {data.staff.map((s) => (
          <option key={s.id} value={s.id}>{s.name} ({s.band})</option>
        ))}
      </select>
      <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
        Exports 12 weeks (84 days) of shifts starting from {formatDisplayDate(data.horizonStartDate)} for Apple Calendar, Google Calendar, or Outlook.
      </p>
    </ModalFrame>
  );
}
