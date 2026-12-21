import { ShieldCheck, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { useRoster } from '../context/RosterContext';
import { getBandInfo } from '../lib/constants';
import { addDaysISO, formatDisplayDate } from '../lib/dates';
import { countDailyCoreCoverage, getStaffWeekHours, scanBlockCollisions } from '../lib/scheduler';

export function ReportsTab() {
  const { data, uiPrefs } = useRoster();
  const blockIdx = uiPrefs.currentBlock;
  const blockStart = addDaysISO(data.horizonStartDate, blockIdx * 28);

  const report = useMemo(() => {
    const issues = scanBlockCollisions(data, blockIdx);
    const hardCount = issues.filter((i) => i.severity === 'error').length;
    const warnCount = issues.filter((i) => i.severity === 'warn').length;

    const days = Array.from({ length: 28 }, (_, i) => {
      const dateStr = addDaysISO(blockStart, i);
      return { dateStr, cov: countDailyCoreCoverage(data, dateStr) };
    });
    const coveredDays = days.filter((d) => d.cov.allOk).length;
    const openBankCount = data.openBankShifts.filter((b) => !b.claimedByStaffId).length;

    const startWk = blockIdx * 4;
    const staffSummary = data.staff.map((st) => {
      const wkHrs = [0, 1, 2, 3].map((offset) => getStaffWeekHours(data, st.id, startWk + offset));
      const total = wkHrs.reduce((a, b) => a + b, 0);
      const target = st.weeklyHours * 4;
      const wtdBreach = wkHrs.some((h) => h > data.coverageRules.maxWtdWeeklyHours);
      return { st, wkHrs, total, target, delta: total - target, wtdBreach };
    });

    return { issues, hardCount, warnCount, days, coveredDays, openBankCount, staffSummary };
  }, [data, blockIdx, blockStart]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">Block {blockIdx + 1} Core Coverage</div>
          <div className="kpi-value">{report.coveredDays}/28</div>
          <div className="kpi-sub">{28 - report.coveredDays} day(s) below target</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Hard Collisions / WTD Rest</div>
          <div className="kpi-value" style={{ color: report.hardCount ? '#dc2626' : '#059669' }}>
            {report.hardCount}
          </div>
          <div className="kpi-sub">Min rest {data.coverageRules.minRestHours}h</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Flex / Consecutive Warnings</div>
          <div className="kpi-value" style={{ color: report.warnCount ? '#d97706' : '#059669' }}>
            {report.warnCount}
          </div>
          <div className="kpi-sub">Soft rule overrides</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Open Bank Shifts</div>
          <div className="kpi-value">{report.openBankCount}</div>
          <div className="kpi-sub">Unfilled NHSP requests</div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Block {blockIdx + 1} Collision &amp; WTD Audit Log</h2>
          {report.issues.length === 0 ? (
            <span className="pill pill-ok"><ShieldCheck size={13} /> 0 Issues Detected</span>
          ) : (
            <span className="pill pill-error"><TriangleAlert size={13} /> {report.issues.length} Issue(s)</span>
          )}
        </div>
        {report.issues.length === 0 ? (
          <div className="ok-box">Every shift in Block {blockIdx + 1} passes collision, WTD rest, and flex agreement checks.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
            {report.issues.map((iss, idx) => (
              <div key={idx} className={iss.severity === 'error' ? 'error-box' : 'warn-box'} style={{ padding: '8px 12px' }}>
                <strong>{iss.staffName}</strong> ({iss.band}) • {formatDisplayDate(iss.dateStr)} •{' '}
                <strong>{iss.shiftCode}</strong> ({iss.shiftTime}) — {iss.message}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" style={{ overflowX: 'auto' }}>
        <h2 className="panel-title" style={{ marginBottom: 10 }}>Staff Hours &amp; WTD Compliance (Block {blockIdx + 1})</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Band</th>
              <th>Wk 1</th>
              <th>Wk 2</th>
              <th>Wk 3</th>
              <th>Wk 4</th>
              <th>Total / Target</th>
              <th>Variance</th>
              <th>WTD ({data.coverageRules.maxWtdWeeklyHours}h)</th>
            </tr>
          </thead>
          <tbody>
            {report.staffSummary.map(({ st, wkHrs, total, target, delta, wtdBreach }) => (
              <tr key={st.id}>
                <td><strong>{st.name}</strong></td>
                <td>
                  <span className={`band-badge ${getBandInfo(st.band).toneClass}`}>
                    {getBandInfo(st.band).short}
                  </span>
                </td>
                {wkHrs.map((h, i) => (
                  <td key={i} style={{ color: h > data.coverageRules.maxWtdWeeklyHours ? '#dc2626' : undefined, fontWeight: h > data.coverageRules.maxWtdWeeklyHours ? 700 : 400 }}>
                    {h.toFixed(1)}h
                  </td>
                ))}
                <td><strong>{total.toFixed(1)}h</strong> / {target.toFixed(1)}h</td>
                <td style={{ color: Math.abs(delta) <= 4 ? '#059669' : '#d97706', fontWeight: 700 }}>
                  {delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}h
                </td>
                <td>
                  <span className={`pill ${wtdBreach ? 'pill-error' : 'pill-ok'}`}>
                    {wtdBreach ? 'Breach' : 'OK'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2 className="panel-title" style={{ marginBottom: 10 }}>Daily Coverage Matrix (28 Days)</h2>
        <div className="grid-7">
          {report.days.map(({ dateStr, cov }) => (
            <div
              key={dateStr}
              className={cov.allOk ? 'ok-box' : 'warn-box'}
              style={{ padding: 8, textAlign: 'center' }}
            >
              <div style={{ fontWeight: 700, fontSize: 11 }}>{formatDisplayDate(dateStr)}</div>
              <div style={{ fontSize: 11, marginTop: 2 }}>
                D: {cov.dayCore}/{cov.reqDayCore} • N: {cov.nightCore}/{cov.reqNightCore}
              </div>
              <div style={{ fontSize: 10, opacity: 0.85 }}>Sen D: {cov.seniorDay}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
