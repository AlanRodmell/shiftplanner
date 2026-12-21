import {
  CheckCircle2,
  ExternalLink,
  Megaphone,
  RotateCcw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRoster } from '../context/RosterContext';
import { getBandInfo } from '../lib/constants';
import { formatDisplayDate } from '../lib/dates';
import { checkShiftCompatibility, scanCoverageGaps } from '../lib/scheduler';
import type { CoverageGapPeriod, StaffMember } from '../types/roster';

interface CoverageGapsTabProps {
  onOpenCell: (staffId: string, dateStr: string) => void;
}

export function CoverageGapsTab({ onOpenCell }: CoverageGapsTabProps) {
  const {
    data,
    uiPrefs,
    updateUiPrefs,
    assignCell,
    postBankShiftForGap,
    acceptCoverageGap,
    acceptAllCoverageGaps,
    reopenCoverageGap,
    openConfirm,
    showToast,
  } = useRoster();

  const [scope, setScope] = useState<'block' | 'all'>('block');
  const [statusFilter, setStatusFilter] = useState<'unresolved' | 'accepted' | 'all'>('unresolved');
  const [assigningGapKey, setAssigningGapKey] = useState<string | null>(null);
  const [acceptNotes, setAcceptNotes] = useState<Record<string, string>>({});

  const allGaps = useMemo(() => {
    const startWk = scope === 'block' ? uiPrefs.currentBlock * 4 : 0;
    const endWk = scope === 'block' ? startWk + 3 : 11;
    return scanCoverageGaps(data, startWk, endWk);
  }, [data, scope, uiPrefs.currentBlock]);

  const unresolvedGaps = useMemo(() => allGaps.filter((g) => !g.accepted), [allGaps]);
  const acceptedGaps = useMemo(() => allGaps.filter((g) => g.accepted), [allGaps]);

  const visibleGaps = useMemo(() => {
    if (statusFilter === 'unresolved') return unresolvedGaps;
    if (statusFilter === 'accepted') return acceptedGaps;
    return allGaps;
  }, [statusFilter, unresolvedGaps, acceptedGaps, allGaps]);

  const jumpToDate = (gap: CoverageGapPeriod) => {
    const wkInBlock = String(gap.weekIdx % 4) as '0' | '1' | '2' | '3';
    updateUiPrefs({
      activeTab: 'roster',
      currentBlock: gap.blockIdx,
      weekFilter: wkInBlock,
    });
  };

  const handlePostBank = (gap: CoverageGapPeriod) => {
    const neededCount = Math.max(1, gap.coreShortfall);
    const label = gap.period === 'DAY' ? 'Day' : 'Night';
    postBankShiftForGap(
      gap.dateStr,
      gap.bankShiftCode,
      `${label} Shortfall Backfill (Block ${gap.blockIdx + 1})`,
      neededCount
    );
  };

  const handlePostAllBank = () => {
    let totalPosted = 0;
    for (const gap of unresolvedGaps) {
      const neededCount = Math.max(1, gap.coreShortfall);
      const label = gap.period === 'DAY' ? 'Day' : 'Night';
      totalPosted += postBankShiftForGap(
        gap.dateStr,
        gap.bankShiftCode,
        `${label} Shortfall Backfill (Block ${gap.blockIdx + 1})`,
        neededCount
      );
    }
    if (totalPosted === 0) {
      showToast('All unresolved gaps already have open bank shifts posted.', 'info');
    }
  };

  const getCandidatesForGap = (gap: CoverageGapPeriod) => {
    const shiftObj = data.shifts.find((s) => s.code === gap.bankShiftCode);
    if (!shiftObj) return [] as { staff: StaffMember; hasHardCollision: boolean; warnings: string[] }[];
    return data.staff
      .filter((st) => !data.assignments[`${st.id}_${gap.dateStr}`] && !data.requests[`${st.id}_${gap.dateStr}`])
      .map((st) => {
        const compat = checkShiftCompatibility(data, st, shiftObj, gap.dateStr, true);
        return {
          staff: st,
          hasHardCollision: compat.hasHardCollision,
          warnings: compat.reasons,
        };
      })
      .sort((a, b) => {
        if (a.hasHardCollision !== b.hasHardCollision) return a.hasHardCollision ? 1 : -1;
        if (a.warnings.length !== b.warnings.length) return a.warnings.length - b.warnings.length;
        if (gap.seniorShortfall > 0) {
          const senA = getBandInfo(a.staff.band).isSenior ? 1 : 0;
          const senB = getBandInfo(b.staff.band).isSenior ? 1 : 0;
          if (senA !== senB) return senB - senA;
        }
        if (a.staff.isCore !== b.staff.isCore) return a.staff.isCore ? -1 : 1;
        return a.staff.name.localeCompare(b.staff.name);
      });
  };

  const totalCoreMissing = unresolvedGaps.reduce((sum, g) => sum + g.coreShortfall, 0);
  const totalSeniorMissing = unresolvedGaps.reduce((sum, g) => sum + g.seniorShortfall, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">Periods to fill</div>
          <div className="kpi-value" style={{ color: unresolvedGaps.length > 0 ? '#dc2626' : '#059669' }}>
            {unresolvedGaps.length}
          </div>
          <div className="kpi-sub">
            {scope === 'block' ? `Block ${uiPrefs.currentBlock + 1}` : 'All 12 weeks'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Core staff short</div>
          <div className="kpi-value" style={{ color: totalCoreMissing > 0 ? '#d97706' : '#059669' }}>
            {totalCoreMissing}
          </div>
          <div className="kpi-sub">Total day &amp; night shifts</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Senior cover short</div>
          <div className="kpi-value" style={{ color: totalSeniorMissing > 0 ? '#d97706' : '#059669' }}>
            {totalSeniorMissing}
          </div>
          <div className="kpi-sub">Band 6 or above</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Accepted as-is</div>
          <div className="kpi-value" style={{ color: '#475569' }}>{acceptedGaps.length}</div>
          <div className="kpi-sub">Left as planned</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <div className="segmented" role="group" aria-label="Coverage gaps scope">
            <button
              type="button"
              className={`seg-btn ${scope === 'block' ? 'active' : ''}`}
              onClick={() => setScope('block')}
            >
              Block {uiPrefs.currentBlock + 1}
            </button>
            <button
              type="button"
              className={`seg-btn ${scope === 'all' ? 'active' : ''}`}
              onClick={() => setScope('all')}
            >
              All 12 Weeks
            </button>
          </div>

          <div className="segmented" role="group" aria-label="Coverage gap status filter">
            <button
              type="button"
              className={`seg-btn ${statusFilter === 'unresolved' ? 'active' : ''}`}
              onClick={() => setStatusFilter('unresolved')}
            >
              Unresolved ({unresolvedGaps.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${statusFilter === 'accepted' ? 'active' : ''}`}
              onClick={() => setStatusFilter('accepted')}
            >
              Accepted ({acceptedGaps.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              All ({allGaps.length})
            </button>
          </div>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn"
            disabled={unresolvedGaps.length === 0}
            onClick={handlePostAllBank}
          >
            <Megaphone size={14} /> Post All to Bank
          </button>
          <button
            type="button"
            className="btn"
            disabled={unresolvedGaps.length === 0}
            onClick={() =>
              openConfirm({
                title: 'Accept All Unresolved Gaps As-Is?',
                message: `This will mark ${unresolvedGaps.length} unresolved coverage gap period(s) as accepted as-is. You can reopen them at any time.`,
                confirmLabel: 'Accept All As-Is',
                onConfirm: () => acceptAllCoverageGaps(unresolvedGaps.map((g) => g.gapKey)),
              })
            }
          >
            <CheckCircle2 size={14} /> Accept All As-Is
          </button>
        </div>
      </div>

      <section className="panel" style={{ overflowX: 'auto' }}>
        <div className="panel-header">
          <h2 className="panel-title">
            {statusFilter === 'accepted'
              ? 'Accepted gaps'
              : statusFilter === 'unresolved'
                ? 'Understaffed shifts'
                : 'All gaps'}
          </h2>
          {unresolvedGaps.length === 0 && (
            <span className="pill pill-ok">
              <ShieldCheck size={13} /> All covered or accepted
            </span>
          )}
        </div>

        {visibleGaps.length === 0 ? (
          <div className="ok-box">
            {statusFilter === 'accepted'
              ? 'Nothing has been accepted as-is in this range.'
              : 'Every day and night shift in this range meets target cover.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {visibleGaps.map((gap) => {
              const isPickerOpen = assigningGapKey === gap.gapKey;
              const candidates = isPickerOpen ? getCandidatesForGap(gap) : [];
              const bankCovered = gap.bankOpenCount >= Math.max(1, gap.coreShortfall);
              const isLocked = Boolean(data.lockedBlocks[gap.blockIdx]);

              return (
                <div
                  key={gap.gapKey}
                  className={gap.accepted ? 'muted-box' : 'error-box'}
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>{formatDisplayDate(gap.dateStr)}</strong>
                      <span
                        className={`legend-chip ${gap.period === 'NIGHT' ? 'shift-indigo' : 'shift-blue'}`}
                        style={{ padding: '2px 8px' }}
                      >
                        {gap.period === 'NIGHT' ? 'Night Shift' : 'Day Shift'}
                      </span>
                      <span style={{ fontSize: 11, opacity: 0.85 }}>
                        Block {gap.blockIdx + 1} • Wk {gap.weekIdx + 1}
                      </span>
                      {gap.coreShortfall > 0 && (
                        <span className="pill pill-error">
                          Core {gap.coreHave}/{gap.coreReq}
                        </span>
                      )}
                      {gap.seniorShortfall > 0 && (
                        <span className="pill pill-warn">
                          Senior {gap.seniorHave}/{gap.seniorReq}
                        </span>
                      )}
                      {bankCovered && (
                        <span className="pill pill-ok">
                          {gap.bankOpenCount} on Bank
                        </span>
                      )}
                      {gap.accepted && (
                        <span className="pill pill-info">
                          Accepted {gap.acceptedAt ? `• ${gap.acceptedAt}` : ''}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      {!gap.accepted ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={isLocked}
                            title={isLocked ? `Block ${gap.blockIdx + 1} is locked` : 'Assign someone to this shift'}
                            onClick={() => setAssigningGapKey(isPickerOpen ? null : gap.gapKey)}
                          >
                            <UserPlus size={12} /> {isPickerOpen ? 'Hide Staff' : 'Assign'}
                          </button>
                          {!bankCovered && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handlePostBank(gap)}
                            >
                              <Megaphone size={12} /> Post to Bank
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => jumpToDate(gap)}
                          >
                            <ExternalLink size={12} /> Roster
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => acceptCoverageGap(gap.gapKey, acceptNotes[gap.gapKey])}
                          >
                            <CheckCircle2 size={12} /> Accept As-Is
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => jumpToDate(gap)}
                          >
                            <ExternalLink size={12} /> Roster
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => reopenCoverageGap(gap.gapKey)}
                          >
                            <RotateCcw size={12} /> Reopen
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {!gap.accepted && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="text"
                        className="input"
                        style={{ flex: 1, maxWidth: 420, background: '#fff' }}
                        placeholder="Optional note if accepting as-is (e.g., low ward acuity, agency booked externally)"
                        value={acceptNotes[gap.gapKey] ?? ''}
                        onChange={(e) =>
                          setAcceptNotes((prev) => ({ ...prev, [gap.gapKey]: e.target.value }))
                        }
                      />
                    </div>
                  )}

                  {gap.accepted && gap.acceptedNote && (
                    <div style={{ fontSize: 12, color: '#334155' }}>
                      <strong>Accepted note:</strong> {gap.acceptedNote}
                    </div>
                  )}

                  {isPickerOpen && (
                    <div
                      style={{
                        background: '#fff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 8,
                        padding: 10,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                        Available Staff to Assign ({gap.bankShiftCode}) on {formatDisplayDate(gap.dateStr)}:
                      </div>
                      {candidates.length === 0 ? (
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          No unassigned staff available on this date. Consider posting to Bank or accepting as-is.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {candidates.slice(0, 12).map(({ staff, hasHardCollision, warnings }) => (
                            <div
                              key={staff.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                border: `1px solid ${hasHardCollision ? '#fca5a5' : warnings.length > 0 ? '#fcd34d' : '#cbd5e1'}`,
                                background: hasHardCollision ? '#fef2f2' : warnings.length > 0 ? '#fffbeb' : '#f8fafc',
                                borderRadius: 8,
                                padding: '5px 8px',
                                fontSize: 11,
                              }}
                              title={warnings.length > 0 ? warnings.join('\n') : 'No conflicts detected'}
                            >
                              <span className={`band-badge ${getBandInfo(staff.band).toneClass}`}>
                                {getBandInfo(staff.band).short}
                              </span>
                              <strong>{staff.name}</strong>
                              <span style={{ color: '#64748b' }}>
                                ({staff.isCore ? 'Core' : 'Support'})
                                {warnings.length > 0 ? (hasHardCollision ? ' • Rest/Overlap' : ' • Flex warn') : ''}
                              </span>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                style={{ padding: '2px 7px', fontSize: 10 }}
                                onClick={() => {
                                  assignCell(staff.id, gap.dateStr, gap.bankShiftCode);
                                  setAssigningGapKey(null);
                                }}
                              >
                                + {gap.bankShiftCode}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ padding: '2px 6px', fontSize: 10 }}
                                onClick={() => onOpenCell(staff.id, gap.dateStr)}
                              >
                                Other
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
