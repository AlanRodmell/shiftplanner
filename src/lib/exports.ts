import * as XLSX from 'xlsx';
import { addDaysISO, formatDisplayDate, getShiftTimeWindow } from './dates';
import {
  countDailyCoreCoverage,
  formatFlexShortSummary,
  getShiftByCode,
  getStaffWeekHours,
  scanBlockCollisions,
} from './scheduler';
import type { RosterData } from '../types/roster';

export function exportJsonBackup(data: RosterData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mediroster_backup_${data.horizonStartDate}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadStaffIcsFile(data: RosterData, staffId: string): boolean {
  const st = data.staff.find((s) => s.id === staffId);
  if (!st) return false;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MediRoster//Acute Ward e-Rostering//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (let i = 0; i < 84; i++) {
    const dStr = addDaysISO(data.horizonStartDate, i);
    const code = data.assignments[`${st.id}_${dStr}`];
    if (!code) continue;
    const sh = getShiftByCode(data.shifts, code);
    if (!sh) continue;
    const win = getShiftTimeWindow(sh, 0);
    const endDateStr = win.spansMidnight ? addDaysISO(dStr, 1) : dStr;
    const dtStart = `${dStr.replace(/-/g, '')}T${sh.start.replace(':', '')}00`;
    const dtEnd = `${endDateStr.replace(/-/g, '')}T${sh.end.replace(':', '')}00`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:mediroster-${st.id}-${dStr}@nhs.roster`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:Ward Shift: ${sh.name} (${sh.code})`,
      `DESCRIPTION:${st.name} (${st.band}) - ${sh.name} (${sh.hours}h paid)`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${st.name.replace(/\s+/g, '_')}_Shifts.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

export function exportToExcelWorkbook(data: RosterData): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Config & Rules
  const configRows: (string | number)[][] = [
    ['MediRoster Hospital e-Rostering Export'],
    ['Horizon Start Date', data.horizonStartDate],
    ['Min Rest Hours (WTD)', data.coverageRules.minRestHours],
    ['Max Weekly Hours (WTD)', data.coverageRules.maxWtdWeeklyHours],
    ['Min Senior Day', data.coverageRules.minSeniorDay],
    ['Min Senior Night', data.coverageRules.minSeniorNight],
    [],
    ['Shift Code', 'Name', 'Start', 'End', 'Paid Hours', 'Category'],
    ...data.shifts.map((s) => [s.code, s.name, s.start, s.end, s.hours, s.category]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(configRows), '1_Config_Rules');

  // Sheet 2: Staff & Flex Agreements
  const staffRows: (string | number)[][] = [
    ['ID', 'Name', 'Band', 'Role', 'Core Staff', 'Weekly Hours', 'AL Allowance', 'Competencies', 'Flex Summary', 'Notes'],
    ...data.staff.map((st) => [
      st.id,
      st.name,
      st.band,
      st.role,
      st.isCore ? 'Yes' : 'No',
      st.weeklyHours,
      st.annualLeaveAllowance,
      st.competencies.join(', '),
      formatFlexShortSummary(st.flex),
      st.flex.note,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(staffRows), '2_Staff_Flex');

  // Sheets 3–5: 4-week roster blocks
  for (let b = 0; b < 3; b++) {
    const blockStart = addDaysISO(data.horizonStartDate, b * 28);
    const dates = Array.from({ length: 28 }, (_, i) => addDaysISO(blockStart, i));
    const header = ['Name', 'Band', 'Contract Hrs', ...dates.map((d) => formatDisplayDate(d)), 'Block Total Hrs'];
    const rows: (string | number)[][] = [header];

    for (const st of data.staff) {
      let totalHrs = 0;
      const cells = dates.map((d) => {
        const req = data.requests[`${st.id}_${d}`];
        if (req) return req.urgent ? `${req.type} (URGENT)` : req.type;
        const code = data.assignments[`${st.id}_${d}`];
        if (code) {
          const sh = getShiftByCode(data.shifts, code);
          if (sh) totalHrs += sh.hours;
          return code;
        }
        return '';
      });
      rows.push([st.name, st.band, st.weeklyHours, ...cells, Number(totalHrs.toFixed(1))]);
    }

    rows.push([]);
    rows.push(['Day Core Coverage', '', '', ...dates.map((d) => countDailyCoreCoverage(data, d).dayCore)]);
    rows.push(['Night Core Coverage', '', '', ...dates.map((d) => countDailyCoreCoverage(data, d).nightCore)]);
    rows.push(['Senior Day Coverage', '', '', ...dates.map((d) => countDailyCoreCoverage(data, d).seniorDay)]);

    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), `${b + 3}_Block_${b + 1}`);
  }

  // Sheet 6: 12-week summary
  const weekHeaders = Array.from({ length: 12 }, (_, w) => `Wk ${w + 1}`);
  const summaryRows: (string | number)[][] = [
    ['Name', 'Band', 'Contract Hrs/Wk', ...weekHeaders, '12-Wk Total', 'Target (12 Wk)', 'Variance'],
  ];
  for (const st of data.staff) {
    const wkHrs = Array.from({ length: 12 }, (_, w) => Number(getStaffWeekHours(data, st.id, w).toFixed(1)));
    const total = Number(wkHrs.reduce((a, b) => a + b, 0).toFixed(1));
    const target = Number((st.weeklyHours * 12).toFixed(1));
    summaryRows.push([st.name, st.band, st.weeklyHours, ...wkHrs, total, target, Number((total - target).toFixed(1))]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), '6_12Wk_Summary');

  // Sheet 7: Collision & WTD Audit
  const auditRows: (string | number)[][] = [['Block', 'Severity', 'Type', 'Staff', 'Band', 'Date', 'Shift', 'Message']];
  for (let b = 0; b < 3; b++) {
    for (const iss of scanBlockCollisions(data, b)) {
      auditRows.push([
        `Block ${b + 1}`,
        iss.severity.toUpperCase(),
        iss.type,
        iss.staffName,
        iss.band,
        iss.dateStr,
        iss.shiftCode,
        iss.message,
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(auditRows), '7_WTD_Audit');

  XLSX.writeFile(wb, `MediRoster_Export_${data.horizonStartDate}.xlsx`);
}
