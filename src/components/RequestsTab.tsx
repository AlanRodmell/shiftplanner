import { Flag, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRoster } from '../context/RosterContext';
import { LEAVE_TYPES } from '../lib/constants';
import { formatDisplayDate } from '../lib/dates';
import type { LeaveCode } from '../types/roster';

export function RequestsTab() {
  const { data, addLeaveRequests, toggleLeaveRequestUrgent, removeLeaveRequest, showToast } = useRoster();
  const [staffId, setStaffId] = useState(data.staff[0]?.id ?? '');
  const [startDate, setStartDate] = useState(data.horizonStartDate);
  const [endDate, setEndDate] = useState(data.horizonStartDate);
  const [leaveType, setLeaveType] = useState<LeaveCode>('AL');
  const [reason, setReason] = useState('');
  const [urgent, setUrgent] = useState(false);

  const rows = useMemo(() => {
    return Object.values(data.requests).sort((a, b) => {
      const urgA = a.urgent ? 1 : 0;
      const urgB = b.urgent ? 1 : 0;
      if (urgA !== urgB) return urgB - urgA;
      return a.dateStr.localeCompare(b.dateStr);
    });
  }, [data.requests]);

  const urgentCount = useMemo(() => rows.filter((r) => r.urgent).length, [rows]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffId) return;
    if (endDate < startDate) {
      showToast('End date cannot be earlier than start date', 'error');
      return;
    }
    addLeaveRequests(staffId, startDate, endDate, leaveType, reason, urgent);
    setReason('');
    setUrgent(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <form className="panel" onSubmit={handleSubmit}>
        <h2 className="panel-title" style={{ marginBottom: 10 }}>
          Log Leave or Absence
        </h2>
        <div className="form-row">
          <div>
            <label className="label" htmlFor="req-staff">Staff Member</label>
            <select id="req-staff" className="select" style={{ width: '100%' }} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              {data.staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.band})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="req-type">Absence Type</label>
            <select id="req-type" className="select" style={{ width: '100%' }} value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveCode)}>
              {Object.values(LEAVE_TYPES).map((lt) => (
                <option key={lt.code} value={lt.code}>{lt.code} — {lt.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="req-start">Start Date</label>
            <input id="req-start" type="date" className="input" style={{ width: '100%' }} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="req-end">End Date</label>
            <input id="req-end" type="date" className="input" style={{ width: '100%' }} value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="req-reason">Reason / Notes</label>
            <input id="req-reason" type="text" className="input" style={{ width: '100%' }} placeholder="Optional reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <label className={`urgent-toggle ${urgent ? 'active' : ''}`} htmlFor="req-urgent">
            <input
              id="req-urgent"
              type="checkbox"
              checked={urgent}
              onChange={(e) => setUrgent(e.target.checked)}
            />
            <Flag size={13} />
            <span>Mark as urgent — prioritise where possible</span>
          </label>
          <button type="submit" className="btn btn-primary">
            <Plus size={14} /> Log Absence
          </button>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 11, color: '#64748b' }}>
          Logging sickness automatically posts the missed shift to Bank.
        </p>
      </form>

      <div className="panel" style={{ overflowX: 'auto' }}>
        <div className="panel-header">
          <h2 className="panel-title">
            Logged Leave &amp; Absences ({rows.length})
          </h2>
          {urgentCount > 0 && (
            <span className="pill pill-error">
              <Flag size={12} /> {urgentCount} Urgent
            </span>
          )}
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Staff Member</th>
              <th>Band</th>
              <th>Type</th>
              <th>Priority</th>
              <th>Reason</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                  No leave or sickness records logged.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const st = data.staff.find((s) => s.id === r.staffId);
                const lt = LEAVE_TYPES[r.type];
                return (
                  <tr key={`${r.staffId}_${r.dateStr}`} className={r.urgent ? 'urgent-request-row' : undefined}>
                    <td><strong>{formatDisplayDate(r.dateStr)}</strong></td>
                    <td>{st?.name ?? r.staffId}</td>
                    <td>{st?.band ?? '—'}</td>
                    <td>
                      <span className={`legend-chip ${lt?.toneClass ?? ''}`} style={{ padding: '2px 8px' }}>
                        {r.type}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`pill ${r.urgent ? 'pill-error' : ''}`}
                        style={
                          r.urgent
                            ? { cursor: 'pointer' }
                            : { cursor: 'pointer', background: '#f8fafc', color: '#475569', borderColor: '#cbd5e1' }
                        }
                        title={r.urgent ? 'Click to mark as standard priority' : 'Click to flag as Urgent (Red Request)'}
                        onClick={() => toggleLeaveRequestUrgent(r.staffId, r.dateStr)}
                      >
                        <Flag size={11} />
                        {r.urgent ? 'Urgent' : 'Standard'}
                      </button>
                    </td>
                    <td>{r.reason}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => removeLeaveRequest(r.staffId, r.dateStr)}
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
