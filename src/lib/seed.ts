import { addDaysISO, getNextMondayStr } from './dates';
import { runAutoSuggestWeeks } from './scheduler';
import type { LeaveCode, RosterData } from '../types/roster';

export function createDefaultHospitalData(): RosterData {
  const startMon = getNextMondayStr();

  const base: RosterData = {
    horizonStartDate: startMon,
    lockedBlocks: { 0: false, 1: false, 2: false },
    coverageRules: {
      minDayCore: 3,
      minNightCore: 2,
      weekendDayCore: 3,
      weekendNightCore: 2,
      minSeniorDay: 1,
      minSeniorNight: 0,
      minRestHours: 11,
      maxWtdWeeklyHours: 48,
      perDay: {
        1: { day: 3, night: 2 },
        2: { day: 3, night: 2 },
        3: { day: 3, night: 2 },
        4: { day: 3, night: 2 },
        5: { day: 3, night: 2 },
        6: { day: 3, night: 2 },
        0: { day: 3, night: 2 },
      },
    },
    shifts: [
      { code: 'LD', name: 'Long Day', start: '07:00', end: '19:30', hours: 11.5, category: 'DAY', color: 'blue' },
      { code: 'N', name: 'Night Shift', start: '19:00', end: '07:30', hours: 11.5, category: 'NIGHT', color: 'indigo' },
      { code: 'E', name: 'Early Shift', start: '07:00', end: '15:00', hours: 7.5, category: 'DAY', color: 'sky' },
      { code: 'L', name: 'Late Shift', start: '13:30', end: '21:30', hours: 7.5, category: 'DAY', color: 'amber' },
      { code: 'TW', name: 'Twilight Support', start: '16:00', end: '22:00', hours: 6.0, category: 'SUPPORT', color: 'teal' },
    ],
    staff: [
      {
        id: 'st-1',
        name: 'Sr. Eleanor Vance',
        band: 'Band 7',
        role: 'Ward Sister / Charge Nurse',
        weeklyHours: 37.5,
        annualLeaveAllowance: 210,
        isCore: true,
        competencies: ['NIC', 'IV', 'ALS', 'TRACH', 'CATH'],
        flex: { pattern: 'DAY_ONLY', unavailableDays: [0, 6], maxConsecutive: 4, note: 'Clinical leadership Day Shifts Mon-Fri only' },
      },
      {
        id: 'st-2',
        name: 'Marcus Thorne',
        band: 'Band 6',
        role: 'Junior Sister / Deputy Charge Nurse',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: true,
        competencies: ['NIC', 'IV', 'ALS', 'CATH'],
        flex: { pattern: 'LONG_SHIFTS_ONLY', unavailableDays: [], maxConsecutive: 3, note: '3x 11.5h Long Shifts (LD/N) per week' },
      },
      {
        id: 'st-3',
        name: 'Priya Patel',
        band: 'Band 6',
        role: 'Junior Sister / Deputy Charge Nurse',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: true,
        competencies: ['NIC', 'IV', 'ALS', 'TRACH'],
        flex: { pattern: 'ALL', unavailableDays: [3], maxConsecutive: 3, note: 'Childcare agreement: Fixed off every Wednesday' },
      },
      {
        id: 'st-4',
        name: 'David Okafor',
        band: 'Band 5',
        role: 'Senior Staff Nurse',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: true,
        competencies: ['NIC', 'IV', 'ALS'],
        flex: { pattern: 'NIGHT_ONLY', unavailableDays: [], maxConsecutive: 3, note: 'Permanent Night Shift agreement (3x 11.5h Nights/wk)' },
      },
      {
        id: 'st-5',
        name: 'Hannah Abbott',
        band: 'Band 5',
        role: 'Registered Staff Nurse',
        weeklyHours: 30.0,
        annualLeaveAllowance: 162,
        isCore: true,
        competencies: ['IV', 'CATH'],
        flex: { pattern: 'SHORT_SHIFTS_ONLY', unavailableDays: [0], maxConsecutive: 4, note: 'Occupational Health: 7.5h Early/Late shifts only, no Sundays' },
      },
      {
        id: 'st-6',
        name: "Liam O'Connor",
        band: 'Band 5',
        role: 'Registered Staff Nurse',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: true,
        competencies: ['NIC', 'IV', 'TRACH'],
        flex: { pattern: 'ALL', unavailableDays: [], maxConsecutive: 4, note: 'Standard full rotational contract' },
      },
      {
        id: 'st-7',
        name: 'Chloe Zhao',
        band: 'Band 5',
        role: 'Registered Staff Nurse',
        weeklyHours: 23.0,
        annualLeaveAllowance: 135,
        isCore: true,
        competencies: ['IV'],
        flex: { pattern: 'LONG_SHIFTS_ONLY', unavailableDays: [1, 2], maxConsecutive: 2, note: 'Part-time 2x 11.5h shifts; University study Mon & Tue' },
      },
      {
        id: 'st-8',
        name: 'Amira Al-Mansoor',
        band: 'Band 5',
        role: 'Registered Staff Nurse',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: true,
        competencies: ['NIC', 'IV', 'ALS'],
        flex: { pattern: 'NIGHT_ONLY', unavailableDays: [5], maxConsecutive: 3, note: 'Night core rotation (Unavailable Fridays)' },
      },
      {
        id: 'st-9',
        name: 'Benjy Lukaku',
        band: 'Band 5',
        role: 'Registered Staff Nurse',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: true,
        competencies: ['IV', 'CATH'],
        flex: { pattern: 'ALL', unavailableDays: [], maxConsecutive: 4, note: 'Full rotational contract' },
      },
      {
        id: 'st-10',
        name: 'Grace Galloway',
        band: 'Band 4',
        role: 'Registered Nursing Associate',
        weeklyHours: 37.5,
        annualLeaveAllowance: 202.5,
        isCore: false,
        competencies: ['CATH'],
        flex: { pattern: 'DAY_ONLY', unavailableDays: [], maxConsecutive: 5, note: 'Day support shifts only' },
      },
      {
        id: 'st-11',
        name: 'Tomasz Kowalski',
        band: 'Band 3',
        role: 'Senior Healthcare Assistant',
        weeklyHours: 34.5,
        annualLeaveAllowance: 202.5,
        isCore: false,
        competencies: [],
        flex: { pattern: 'ALL', unavailableDays: [6], maxConsecutive: 4, note: 'Carer agreement: Cannot work Saturdays' },
      },
    ],
    requests: {},
    assignments: {},
    openBankShifts: [
      {
        id: 'bank-demo-1',
        dateStr: addDaysISO(startMon, 5),
        shiftCode: 'LD',
        reason: 'Weekend Acuity Extra Support (NHSP)',
        claimedByStaffId: null,
      },
    ],
    swapHistory: [],
  };

  const sampleReqs: { staffId: string; offset: number; type: LeaveCode; reason: string }[] = [
    { staffId: 'st-2', offset: 4, type: 'DO', reason: 'Family Anniversary' },
    { staffId: 'st-2', offset: 5, type: 'DO', reason: 'Family Anniversary Weekend' },
    { staffId: 'st-6', offset: 7, type: 'AL', reason: 'Annual Leave Week 2' },
    { staffId: 'st-6', offset: 8, type: 'AL', reason: 'Annual Leave Week 2' },
    { staffId: 'st-6', offset: 9, type: 'AL', reason: 'Annual Leave Week 2' },
    { staffId: 'st-5', offset: 16, type: 'SL', reason: 'IV Cannulation Workshop' },
    { staffId: 'st-9', offset: 22, type: 'DO', reason: 'Dental Appointment' },
    { staffId: 'st-4', offset: 31, type: 'DO', reason: 'Requested Rota Rest (Block 2)' },
  ];

  for (const r of sampleReqs) {
    const dStr = addDaysISO(startMon, r.offset);
    base.requests[`${r.staffId}_${dStr}`] = {
      staffId: r.staffId,
      dateStr: dStr,
      type: r.type,
      reason: r.reason,
    };
  }

  const { assignments } = runAutoSuggestWeeks(base, 0, 7, true);
  base.assignments = assignments;
  return base;
}
