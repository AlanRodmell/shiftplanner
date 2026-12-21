import { ArrowLeftRight, CheckCircle2, Search, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRoster } from '../context/RosterContext';
import { formatDisplayDate, getBlockIndexForDate } from '../lib/dates';
import { checkShiftCompatibility, getShiftByCode } from '../lib/scheduler';

export function SwapsBankTab() {
  const {
    data,
    executeSwap,
    scanBankShortfalls,
    claimBankShift,
    removeBankShift,
    showToast,
  } = useRoster();

  const [staffAId, setStaffAId] = useState(data.staff[0]?.id ?? '');
  const [staffBId, setStaffBId] = useState(data.staff[1]?.id ?? '');
  const [dateA, setDateA] = useState(data.horizonStartDate);
  const [dateB, setDateB] = useState(data.horizonStartDate);

  const preview = useMemo(() => {
    if (!staffAId || !staffBId || staffAId === staffBId) {
      return { ready: false, message: 'Select two different staff members to validate a swap.', issues: [] as string[], codeA: null, codeB: null };
    }
    const stA = data.staff.find((s) => s.id === staffAId);
    const stB = data.staff.find((s) => s.id === staffBId);
    if (!stA || !stB) {
      return { ready: false, message: 'Selected staff member not found.', issues: [] as string[], codeA: null, codeB: null };
    }

    const blockA = getBlockIndexForDate(data.horizonStartDate, dateA);
    const blockB = getBlockIndexForDate(data.horizonStartDate, dateB);
    if ((blockA >= 0 && data.lockedBlocks[blockA]) || (blockB >= 0 && data.lockedBlocks[blockB])) {
      return { ready: false, message: 'One or both dates fall inside a locked roster block.', issues: ['Block is locked (read-only)'], codeA: null, codeB: null };
    }

    const keyA = `${staffAId}_${dateA}`;
    const keyB = `${staffBId}_${dateB}`;
    if (data.requests[keyA] || data.requests[keyB]) {
      return { ready: false, message: 'Cannot swap across a protected leave/sickness record.', issues: ['Protected leave collision'], codeA: null, codeB: null };
    }

    const codeA = data.assignments[keyA] ?? null;
    const codeB = data.assignments[keyB] ?? null;
    if (!codeA && !codeB) {
      return { ready: false, message: 'Neither staff member has a working shift on the selected dates.', issues: [], codeA, codeB };
    }

    const simMap = { ...data.assignments };
    delete simMap[keyA];
    delete simMap[keyB];
    if (codeA) simMap[`${staffBId}_${dateA}`] = codeA;
    if (codeB) simMap[`${staffAId}_${dateB}`] = codeB;

    const issues: string[] = [];
    if (codeA) {
      const shA = getShiftByCode(data.shifts, codeA);
      if (shA) {
        const res = checkShiftCompatibility(data, stB, shA, dateA, true, simMap);
        res.reasons.forEach((r) => issues.push(`${stB.name} (${dateA} ${codeA}): ${r}`));
      }
    }
    if (codeB) {
      const shB = getShiftByCode(data.shifts, codeB);
      if (shB) {
        const res = checkShiftCompatibility(data, stA, shB, dateB, true, simMap);
        res.reasons.forEach((r) => issues.push(`${stA.name} (${dateB} ${codeB}): ${r}`));
      }
    }

    return { ready: true, message: '', issues, codeA, codeB };
  }, [data, staffAId, staffBId, dateA, dateB]);

  const handleSwap = () => {
    const res = executeSwap(staffAId, dateA, staffBId, dateB);
    if (!res.ok && res.error) showToast(res.error, 'error');
  };

  return (
    <div className="grid-2">
      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <h2 className="panel-title">
            <ArrowLeftRight size={16} /> Peer-to-Peer Shift Swap Validator
          </h2>
          <p className="panel-subtitle">
            Pre-validates WTD rest, overlaps, flex agreements, leave, and locked blocks before swapping.
          </p>
        </div>

        <div className="form-row">
          <div>
            <label className="label" htmlFor="swap-staff-a">Staff Member A</label>
            <select id="swap-staff-a" className="select" style={{ width: '100%' }} value={staffAId} onChange={(e) => setStaffAId(e.target.value)}>
              {data.staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.band})</option>
              ))}
            </select>
            <label className="label" htmlFor="swap-date-a" style={{ marginTop: 8 }}>Date A</label>
            <input id="swap-date-a" type="date" className="input" style={{ width: '100%' }} value={dateA} onChange={(e) => setDateA(e.target.value)} />
            <div style={{ fontSize: 11, fontWeight: 600, marginTop: 4, color: '#475569' }}>
              Current: {data.assignments[`${staffAId}_${dateA}`] || data.requests[`${staffAId}_${dateA}`]?.type || 'OFF'}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="swap-staff-b">Staff Member B</label>
            <select id="swap-staff-b" className="select" style={{ width: '100%' }} value={staffBId} onChange={(e) => setStaffBId(e.target.value)}>
              {data.staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.band})</option>
              ))}
            </select>
            <label className="label" htmlFor="swap-date-b" style={{ marginTop: 8 }}>Date B</label>
            <input id="swap-date-b" type="date" className="input" style={{ width: '100%' }} value={dateB} onChange={(e) => setDateB(e.target.value)} />
            <div style={{ fontSize: 11, fontWeight: 600, marginTop: 4, color: '#475569' }}>
              Current: {data.assignments[`${staffBId}_${dateB}`] || data.requests[`${staffBId}_${dateB}`]?.type || 'OFF'}
            </div>
          </div>
        </div>

        {!preview.ready ? (
          <div className={preview.issues.length ? 'error-box' : 'muted-box'}>{preview.message}</div>
        ) : preview.issues.length === 0 ? (
          <div className="ok-box">
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={14} /> Swap Pre-Validated: 100% Collision &amp; WTD Compliant
            </strong>
          </div>
        ) : (
          <div className="error-box">
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <TriangleAlert size={14} /> {preview.issues.length} Warning(s) Detected
            </strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {preview.issues.map((iss, idx) => (
                <li key={idx}>{iss}</li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          disabled={!preview.ready}
          onClick={handleSwap}
        >
          <ArrowLeftRight size={14} /> Execute Shift Swap
        </button>

        <div>
          <div className="label">Recent Swap History</div>
          {data.swapHistory.length === 0 ? (
            <div className="muted-box">No shift swaps executed yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
              {data.swapHistory.slice(0, 10).map((h) => (
                <div key={h.id} className="muted-box" style={{ padding: '7px 10px', fontSize: 11 }}>
                  <strong>{h.timestamp}</strong> — {h.staffAName} ({h.shiftA}, {h.dateA}) ⇄ {h.staffBName} ({h.shiftB}, {h.dateB})
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="panel-title">Open NHSP / Bank Shifts</h2>
            <p className="panel-subtitle">Broadcast sickness backfills or unfilled shortfall shifts.</p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={scanBankShortfalls}>
            <Search size={13} /> Scan Shortfalls
          </button>
        </div>

        {data.openBankShifts.length === 0 ? (
          <div className="muted-box">No open bank shifts. Click “Scan Shortfalls” to generate backfill shifts.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 500, overflowY: 'auto' }}>
            {data.openBankShifts.map((bs) => {
              const sh = getShiftByCode(data.shifts, bs.shiftCode);
              const claimed = Boolean(bs.claimedByStaffId);
              return (
                <div
                  key={bs.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    background: claimed ? '#f0fdf4' : '#fff',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`legend-chip shift-${sh?.color ?? 'blue'}`} style={{ padding: '2px 7px' }}>
                        {bs.shiftCode}
                      </span>
                      <strong style={{ fontSize: 12 }}>{formatDisplayDate(bs.dateStr)}</strong>
                      {claimed && <span className="pill pill-ok">Filled</span>}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>{bs.reason}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${claimed ? '' : 'btn-success'}`}
                      onClick={() => claimBankShift(bs.id)}
                    >
                      <CheckCircle2 size={12} /> {claimed ? 'Reopen' : 'Mark Filled'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      aria-label="Remove bank shift"
                      onClick={() => removeBankShift(bs.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
