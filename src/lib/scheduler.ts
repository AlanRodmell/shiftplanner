import { DAY_NAMES_SHORT, LEAVE_TYPES, getBandInfo } from './constants';
import { addDaysISO, getShiftTimeWindow, parseISODate } from './dates';
import type {
  BlockIssue,
  CompatibilityResult,
  CoverageGapPeriod,
  CoverageRules,
  DailyCoverageSummary,
  RosterData,
  RosterSort,
  ShiftCategory,
  ShiftConflict,
  ShiftPattern,
  StaffMember,
  WeekFilter,
} from '../types/roster';

export function getShiftByCode(shifts: ShiftPattern[], code: string): ShiftPattern | null {
  return shifts.find((s) => s.code === code) || null;
}

export function getNormalizedCoverageRules(rules?: Partial<CoverageRules>): CoverageRules {
  const minDayCore = Number.isFinite(rules?.minDayCore) ? Number(rules!.minDayCore) : 3;
  const minNightCore = Number.isFinite(rules?.minNightCore) ? Number(rules!.minNightCore) : 2;
  const weekendDayCore = Number.isFinite(rules?.weekendDayCore)
    ? Number(rules!.weekendDayCore)
    : minDayCore;
  const weekendNightCore = Number.isFinite(rules?.weekendNightCore)
    ? Number(rules!.weekendNightCore)
    : minNightCore;
  const minSeniorDay = Number.isFinite(rules?.minSeniorDay) ? Number(rules!.minSeniorDay) : 1;
  const minSeniorNight = Number.isFinite(rules?.minSeniorNight) ? Number(rules!.minSeniorNight) : 0;
  const minRestHours = Number.isFinite(rules?.minRestHours) ? Number(rules!.minRestHours) : 11;
  const maxWtdWeeklyHours = Number.isFinite(rules?.maxWtdWeeklyHours)
    ? Number(rules!.maxWtdWeeklyHours)
    : 48;

  const perDay: CoverageRules['perDay'] = {};
  for (let d = 0; d <= 6; d++) {
    const existing = rules?.perDay?.[d];
    const isWknd = d === 0 || d === 6;
    perDay[d] = {
      day: Number.isFinite(existing?.day)
        ? Number(existing!.day)
        : isWknd
          ? weekendDayCore
          : minDayCore,
      night: Number.isFinite(existing?.night)
        ? Number(existing!.night)
        : isWknd
          ? weekendNightCore
          : minNightCore,
    };
  }

  return {
    minDayCore,
    minNightCore,
    weekendDayCore,
    weekendNightCore,
    minSeniorDay,
    minSeniorNight,
    minRestHours,
    maxWtdWeeklyHours,
    perDay,
  };
}

export function getRequiredCoverageForDate(data: RosterData, dateStr: string) {
  const rules = getNormalizedCoverageRules(data.coverageRules);
  const dow = parseISODate(dateStr).getDay();
  const daySpec = rules.perDay[dow] ?? { day: rules.minDayCore, night: rules.minNightCore };
  return {
    // Preserve intentional 0 values instead of coercing 0 -> 1.
    reqDayCore: Number.isFinite(daySpec.day) ? Math.max(0, Number(daySpec.day)) : 0,
    reqNightCore: Number.isFinite(daySpec.night) ? Math.max(0, Number(daySpec.night)) : 0,
    reqSeniorDay: Math.max(0, rules.minSeniorDay),
    reqSeniorNight: Math.max(0, rules.minSeniorNight),
  };
}

export function checkShiftCompatibility(
  data: RosterData,
  staffObj: StaffMember,
  shiftObj: ShiftPattern,
  dateStr: string,
  checkConsecutiveAndNightRest = true,
  customAssignmentsMap?: Record<string, string>
): CompatibilityResult {
  const assignMap = customAssignmentsMap ?? data.assignments;
  const conflicts: ShiftConflict[] = [];
  const dow = parseISODate(dateStr).getDay();

  const req = data.requests[`${staffObj.id}_${dateStr}`];
  if (req) {
    const urgentPrefix = req.urgent ? '[URGENT RED REQUEST] ' : '';
    conflicts.push({
      type: 'COLLISION',
      severity: 'error',
      message: `${urgentPrefix}Absence Collision: Logged ${req.type} (${req.reason || 'Protected'})`,
    });
  }

  if (staffObj.flex.unavailableDays?.includes(dow)) {
    conflicts.push({
      type: 'FLEX',
      severity: 'warn',
      message: `Flex Agreement: Unavailable on ${DAY_NAMES_SHORT[dow]}s`,
    });
  }

  const pat = staffObj.flex.pattern;
  if (pat === 'DAY_ONLY' && shiftObj.category === 'NIGHT') {
    conflicts.push({ type: 'FLEX', severity: 'warn', message: 'Flex Agreement: Day Shifts Only' });
  } else if (pat === 'NIGHT_ONLY' && shiftObj.category !== 'NIGHT') {
    conflicts.push({ type: 'FLEX', severity: 'warn', message: 'Flex Agreement: Night Shifts Only' });
  } else if (pat === 'SHORT_SHIFTS_ONLY' && shiftObj.hours > 8.5) {
    conflicts.push({
      type: 'FLEX',
      severity: 'warn',
      message: 'Flex Agreement: Short Shifts (≤8h) Only',
    });
  } else if (pat === 'LONG_SHIFTS_ONLY' && shiftObj.hours < 10) {
    conflicts.push({
      type: 'FLEX',
      severity: 'warn',
      message: 'Flex Agreement: Long Shifts (11.5h) Only',
    });
  } else if (pat === 'EARLY_ONLY' && shiftObj.code !== 'E') {
    conflicts.push({
      type: 'FLEX',
      severity: 'warn',
      message: 'Flex Agreement: Early (E) Shifts Only',
    });
  }

  if (checkConsecutiveAndNightRest) {
    const minRestHrs = Number.isFinite(data.coverageRules?.minRestHours)
      ? Math.max(0, Number(data.coverageRules.minRestHours))
      : 11;
    const currWin = getShiftTimeWindow(shiftObj, 0);

    const prevDate = addDaysISO(dateStr, -1);
    const prevCode = assignMap[`${staffObj.id}_${prevDate}`];
    if (prevCode) {
      const prevShift = getShiftByCode(data.shifts, prevCode);
      if (prevShift) {
        const prevWin = getShiftTimeWindow(prevShift, -1);
        const gapMinutes = currWin.startAbs - prevWin.endAbs;
        const gapHours = gapMinutes / 60;
        if (gapMinutes < 0) {
          conflicts.push({
            type: 'COLLISION',
            severity: 'error',
            message: `Shift Collision: Overlaps ${prevDate} ${prevShift.code} (ends ${prevShift.end}, starts ${shiftObj.start})`,
          });
        } else if (gapHours < minRestHrs) {
          conflicts.push({
            type: 'REST',
            severity: 'error',
            message: `WTD Rest Breach: ${gapHours.toFixed(1)}h rest after ${prevShift.code} (${prevShift.end}→${shiftObj.start}, min ${minRestHrs}h)`,
          });
        }
      }
    }

    const nextDate = addDaysISO(dateStr, 1);
    const nextCode = assignMap[`${staffObj.id}_${nextDate}`];
    if (nextCode) {
      const nextShift = getShiftByCode(data.shifts, nextCode);
      if (nextShift) {
        const nextWin = getShiftTimeWindow(nextShift, 1);
        const gapMinutes = nextWin.startAbs - currWin.endAbs;
        const gapHours = gapMinutes / 60;
        if (gapMinutes < 0) {
          conflicts.push({
            type: 'COLLISION',
            severity: 'error',
            message: `Shift Collision: Overlaps ${nextDate} ${nextShift.code} (ends ${shiftObj.end} next day, starts ${nextShift.start})`,
          });
        } else if (gapHours < minRestHrs) {
          conflicts.push({
            type: 'REST',
            severity: 'error',
            message: `WTD Rest Breach: ${gapHours.toFixed(1)}h rest before ${nextDate} ${nextShift.code} (${shiftObj.end}→${nextShift.start}, min ${minRestHrs}h)`,
          });
        }
      }
    }

    const maxConsec = staffObj.flex.maxConsecutive || 4;
    let streakBefore = 0;
    for (let i = 1; i <= 7; i++) {
      if (assignMap[`${staffObj.id}_${addDaysISO(dateStr, -i)}`]) streakBefore++;
      else break;
    }
    let streakAfter = 0;
    for (let i = 1; i <= 7; i++) {
      if (assignMap[`${staffObj.id}_${addDaysISO(dateStr, i)}`]) streakAfter++;
      else break;
    }
    if (streakBefore + 1 + streakAfter > maxConsec) {
      conflicts.push({
        type: 'CONSEC',
        severity: 'warn',
        message: `Consecutive Limit: ${streakBefore + 1 + streakAfter} shifts in a row (max ${maxConsec})`,
      });
    }
  }

  return {
    valid: conflicts.length === 0,
    hasHardCollision: conflicts.some((c) => c.severity === 'error'),
    conflicts,
    reasons: conflicts.map((c) => c.message),
  };
}

export function scanBlockCollisions(data: RosterData, blockIdx: number): BlockIssue[] {
  const blockStart = addDaysISO(data.horizonStartDate, blockIdx * 28);
  const issues: BlockIssue[] = [];
  for (const st of data.staff) {
    for (let i = 0; i < 28; i++) {
      const dStr = addDaysISO(blockStart, i);
      const code = data.assignments[`${st.id}_${dStr}`];
      if (!code) continue;
      const sh = getShiftByCode(data.shifts, code);
      if (!sh) continue;
      const check = checkShiftCompatibility(data, st, sh, dStr, true);
      if (!check.valid) {
        for (const c of check.conflicts) {
          issues.push({
            staffId: st.id,
            staffName: st.name,
            band: st.band || 'Band 5',
            dateStr: dStr,
            shiftCode: sh.code,
            shiftTime: `${sh.start}–${sh.end}`,
            type: c.type,
            severity: c.severity,
            message: c.message,
          });
        }
      }
    }
  }
  return issues;
}

export function getStaffWeekHours(data: RosterData, staffId: string, weekIndex: number): number {
  const weekStart = addDaysISO(data.horizonStartDate, weekIndex * 7);
  let total = 0;
  for (let d = 0; d < 7; d++) {
    const dateStr = addDaysISO(weekStart, d);
    const req = data.requests[`${staffId}_${dateStr}`];
    if (req && LEAVE_TYPES[req.type]) {
      total += LEAVE_TYPES[req.type].hours;
      continue;
    }
    const code = data.assignments[`${staffId}_${dateStr}`];
    if (code) {
      const sh = getShiftByCode(data.shifts, code);
      if (sh) total += Number(sh.hours);
    }
  }
  return total;
}

export function countDailyCoreCoverage(data: RosterData, dateStr: string): DailyCoverageSummary {
  let dayCore = 0;
  let nightCore = 0;
  let seniorDay = 0;
  let seniorNight = 0;
  let nicDay = 0;
  let nicNight = 0;
  let ivDay = 0;
  let ivNight = 0;
  let supportCount = 0;
  let totalStaff = 0;

  for (const st of data.staff) {
    const code = data.assignments[`${st.id}_${dateStr}`];
    if (!code) continue;
    const sh = getShiftByCode(data.shifts, code);
    if (!sh) continue;
    totalStaff++;
    const isSen = getBandInfo(st.band).isSenior;
    const skills = st.competencies || [];
    if (sh.category === 'DAY') {
      if (st.isCore) dayCore++;
      else supportCount++;
      if (isSen) seniorDay++;
      if (skills.includes('NIC')) nicDay++;
      if (skills.includes('IV')) ivDay++;
    } else if (sh.category === 'NIGHT') {
      if (st.isCore) nightCore++;
      else supportCount++;
      if (isSen) seniorNight++;
      if (skills.includes('NIC')) nicNight++;
      if (skills.includes('IV')) ivNight++;
    } else {
      supportCount++;
    }
  }

  const req = getRequiredCoverageForDate(data, dateStr);
  const dayCoreOk = dayCore >= req.reqDayCore;
  const nightCoreOk = nightCore >= req.reqNightCore;
  const seniorDayOk = seniorDay >= req.reqSeniorDay;
  const seniorNightOk = seniorNight >= req.reqSeniorNight;
  const dayOk = dayCoreOk && seniorDayOk;
  const nightOk = nightCoreOk && seniorNightOk;

  return {
    dayCore,
    nightCore,
    seniorDay,
    seniorNight,
    nicDay,
    nicNight,
    ivDay,
    ivNight,
    reqDayCore: req.reqDayCore,
    reqNightCore: req.reqNightCore,
    reqSeniorDay: req.reqSeniorDay,
    reqSeniorNight: req.reqSeniorNight,
    supportCount,
    totalStaff,
    dayCoreOk,
    nightCoreOk,
    seniorDayOk,
    seniorNightOk,
    dayOk,
    nightOk,
    allOk: dayOk && nightOk,
  };
}

export function getSortedAndFilteredStaff(
  staff: StaffMember[],
  sortMode: RosterSort,
  bandFilter: string,
  applyBandFilter = true
): StaffMember[] {
  let list = [...staff];
  if (applyBandFilter && bandFilter && bandFilter !== 'ALL') {
    if (bandFilter === 'SENIOR') {
      list = list.filter((s) => getBandInfo(s.band).isSenior);
    } else if (bandFilter.startsWith('SKILL_')) {
      const sk = bandFilter.replace('SKILL_', '');
      list = list.filter((s) => (s.competencies || []).includes(sk as never));
    } else {
      list = list.filter((s) => s.band === bandFilter);
    }
  }

  list.sort((a, b) => {
    const rankA = getBandInfo(a.band).rank;
    const rankB = getBandInfo(b.band).rank;
    if (sortMode === 'BAND_DESC') return rankB !== rankA ? rankB - rankA : a.name.localeCompare(b.name);
    if (sortMode === 'BAND_ASC') return rankA !== rankB ? rankA - rankB : a.name.localeCompare(b.name);
    if (sortMode === 'NAME_ASC') return a.name.localeCompare(b.name);
    if (sortMode === 'HOURS_DESC')
      return b.weeklyHours !== a.weeklyHours ? b.weeklyHours - a.weeklyHours : rankB - rankA;
    if (sortMode === 'CORE_FIRST')
      return a.isCore !== b.isCore ? (a.isCore ? -1 : 1) : rankB - rankA;
    return 0;
  });
  return list;
}

export function getVisibleRosterDates(
  horizonStartDate: string,
  currentBlock: number,
  weekFilter: WeekFilter
): string[] {
  const blockStart = addDaysISO(horizonStartDate, currentBlock * 28);
  const dates: string[] = [];
  if (weekFilter === 'all') {
    for (let i = 0; i < 28; i++) dates.push(addDaysISO(blockStart, i));
  } else if (weekFilter === '0-1') {
    for (let i = 0; i < 14; i++) dates.push(addDaysISO(blockStart, i));
  } else if (weekFilter === '2-3') {
    for (let i = 14; i < 28; i++) dates.push(addDaysISO(blockStart, i));
  } else {
    const wkOffset = Number(weekFilter) * 7;
    for (let i = 0; i < 7; i++) dates.push(addDaysISO(blockStart, wkOffset + i));
  }
  return dates;
}

function choosePreferredShiftForStaff(
  data: RosterData,
  staffObj: StaffMember,
  categoryNeeded: ShiftCategory,
  remainingWeeklyHours: number,
  dateStr: string | null = null
): ShiftPattern | null {
  const candidates = data.shifts.filter((s) => s.category === categoryNeeded);
  if (candidates.length === 0) return null;

  const compatible = candidates.filter((sh) => {
    const pat = staffObj.flex.pattern;
    if (pat === 'DAY_ONLY' && sh.category === 'NIGHT') return false;
    if (pat === 'NIGHT_ONLY' && sh.category !== 'NIGHT') return false;
    if (pat === 'SHORT_SHIFTS_ONLY' && sh.hours > 8.5) return false;
    if (pat === 'LONG_SHIFTS_ONLY' && sh.hours < 10) return false;
    if (pat === 'EARLY_ONLY' && sh.code !== 'E') return false;
    if (dateStr) {
      const check = checkShiftCompatibility(data, staffObj, sh, dateStr, true);
      if (!check.valid) return false;
    }
    return true;
  });

  if (compatible.length === 0) return null;
  compatible.sort(
    (a, b) => Math.abs(remainingWeeklyHours - a.hours) - Math.abs(remainingWeeklyHours - b.hours)
  );
  if (compatible.length > 1 && compatible[0].hours === compatible[1].hours) {
    return Math.random() < 0.55 ? compatible[0] : compatible[1];
  }
  return compatible[0];
}

/** Pure auto-suggest engine: returns new assignments map + count assigned. */
export function runAutoSuggestWeeks(
  inputData: RosterData,
  startWeekIdx: number,
  endWeekIdx: number,
  overwriteExisting = true
): { assignments: Record<string, string>; shiftsAssignedCount: number } {
  const working: RosterData = {
    ...inputData,
    assignments: { ...inputData.assignments },
  };
  let shiftsAssignedCount = 0;

  for (let wk = startWeekIdx; wk <= endWeekIdx; wk++) {
    const weekStart = addDaysISO(working.horizonStartDate, wk * 7);

    if (overwriteExisting) {
      for (let d = 0; d < 7; d++) {
        const dateStr = addDaysISO(weekStart, d);
        for (const st of working.staff) {
          delete working.assignments[`${st.id}_${dateStr}`];
        }
      }
    }

    // Pass 1: Night core coverage
    for (let d = 0; d < 7; d++) {
      const dateStr = addDaysISO(weekStart, d);
      const reqCov = getRequiredCoverageForDate(working, dateStr);
      let covNow = countDailyCoreCoverage(working, dateStr);

      while (covNow.nightCore < reqCov.reqNightCore) {
        const needSenior = covNow.seniorNight < reqCov.reqSeniorNight;
        const needNic = covNow.nicNight === 0;
        const candidates = working.staff
          .filter((st) => st.isCore && !working.assignments[`${st.id}_${dateStr}`])
          .map((st) => {
            const usedHrs = getStaffWeekHours(working, st.id, wk);
            const remHrs = st.weeklyHours - usedHrs;
            const shift = choosePreferredShiftForStaff(working, st, 'NIGHT', remHrs, dateStr);
            if (!shift || usedHrs + shift.hours > st.weeklyHours + 4.0) return null;
            const workedNightYesterday =
              working.assignments[`${st.id}_${addDaysISO(dateStr, -1)}`] === shift.code ? 1 : 0;
            const isNightOnly = st.flex.pattern === 'NIGHT_ONLY' ? 1 : 0;
            const isSenior = getBandInfo(st.band).isSenior ? 1 : 0;
            const hasNic = (st.competencies || []).includes('NIC') ? 1 : 0;
            const bonus = (needSenior && isSenior ? 80 : 0) + (needNic && hasNic ? 40 : 0);
            return {
              st,
              shift,
              score: bonus + isNightOnly * 50 + workedNightYesterday * 30 + remHrs,
            };
          })
          .filter((x): x is { st: StaffMember; shift: ShiftPattern; score: number } => x !== null)
          .sort((a, b) => b.score - a.score);

        if (candidates.length === 0) break;
        const chosen = candidates[0];
        working.assignments[`${chosen.st.id}_${dateStr}`] = chosen.shift.code;
        shiftsAssignedCount++;
        covNow = countDailyCoreCoverage(working, dateStr);
      }
    }

    // Pass 2: Day core coverage
    for (let d = 0; d < 7; d++) {
      const dateStr = addDaysISO(weekStart, d);
      const reqCov = getRequiredCoverageForDate(working, dateStr);
      let covNow = countDailyCoreCoverage(working, dateStr);

      while (covNow.dayCore < reqCov.reqDayCore) {
        const needSenior = covNow.seniorDay < reqCov.reqSeniorDay;
        const needNic = covNow.nicDay === 0;
        const candidates = working.staff
          .filter((st) => st.isCore && !working.assignments[`${st.id}_${dateStr}`])
          .map((st) => {
            const usedHrs = getStaffWeekHours(working, st.id, wk);
            const remHrs = st.weeklyHours - usedHrs;
            const shift = choosePreferredShiftForStaff(working, st, 'DAY', remHrs, dateStr);
            if (!shift || usedHrs + shift.hours > st.weeklyHours + 4.0) return null;
            const isSenior = getBandInfo(st.band).isSenior ? 1 : 0;
            const hasNic = (st.competencies || []).includes('NIC') ? 1 : 0;
            const bonus = (needSenior && isSenior ? 80 : 0) + (needNic && hasNic ? 40 : 0);
            return { st, shift, score: bonus + remHrs };
          })
          .filter((x): x is { st: StaffMember; shift: ShiftPattern; score: number } => x !== null)
          .sort((a, b) => b.score - a.score);

        if (candidates.length === 0) break;
        const chosen = candidates[0];
        working.assignments[`${chosen.st.id}_${dateStr}`] = chosen.shift.code;
        shiftsAssignedCount++;
        covNow = countDailyCoreCoverage(working, dateStr);
      }
    }

    // Pass 3: Top up remaining contracted hours
    for (const st of working.staff) {
      const dayOrder = [0, 1, 2, 3, 4, 5, 6].sort(
        (a, b) =>
          countDailyCoreCoverage(working, addDaysISO(weekStart, a)).totalStaff -
          countDailyCoreCoverage(working, addDaysISO(weekStart, b)).totalStaff
      );

      for (const d of dayOrder) {
        const usedHrs = getStaffWeekHours(working, st.id, wk);
        const remHrs = st.weeklyHours - usedHrs;
        if (remHrs < 5.5) break;
        const dateStr = addDaysISO(weekStart, d);
        if (working.assignments[`${st.id}_${dateStr}`]) continue;

        const preferredCat: ShiftCategory =
          st.flex.pattern === 'NIGHT_ONLY' ? 'NIGHT' : 'DAY';
        let shift = choosePreferredShiftForStaff(working, st, preferredCat, remHrs, dateStr);
        if (!shift && st.flex.pattern === 'ALL') {
          shift = choosePreferredShiftForStaff(working, st, 'NIGHT', remHrs, dateStr);
        }
        if (!shift) continue;

        if (usedHrs + shift.hours <= st.weeklyHours + 2.0) {
          working.assignments[`${st.id}_${dateStr}`] = shift.code;
          shiftsAssignedCount++;
        }
      }
    }
  }

  return { assignments: working.assignments, shiftsAssignedCount };
}

export function scanCoverageGaps(
  data: RosterData,
  startWeekIdx = 0,
  endWeekIdx = 11
): CoverageGapPeriod[] {
  const gaps: CoverageGapPeriod[] = [];
  const acceptedMap = data.acceptedGaps ?? {};
  const dayFallback =
    data.shifts.find((s) => s.code === 'LD')?.code ??
    data.shifts.find((s) => s.category === 'DAY')?.code ??
    'LD';
  const nightFallback =
    data.shifts.find((s) => s.code === 'N')?.code ??
    data.shifts.find((s) => s.category === 'NIGHT')?.code ??
    'N';

  for (let wk = startWeekIdx; wk <= endWeekIdx; wk++) {
    const weekStart = addDaysISO(data.horizonStartDate, wk * 7);
    const blockIdx = Math.floor(wk / 4);
    for (let d = 0; d < 7; d++) {
      const dateStr = addDaysISO(weekStart, d);
      const cov = countDailyCoreCoverage(data, dateStr);

      const dayCoreShortfall = Math.max(0, cov.reqDayCore - cov.dayCore);
      const seniorDayShortfall = Math.max(0, cov.reqSeniorDay - cov.seniorDay);
      if (dayCoreShortfall > 0 || seniorDayShortfall > 0) {
        const gapKey = `${dateStr}_DAY`;
        const acc = acceptedMap[gapKey];
        const bankOpenCount = data.openBankShifts.filter(
          (b) => b.dateStr === dateStr && !b.claimedByStaffId && b.shiftCode === dayFallback
        ).length;
        gaps.push({
          gapKey,
          dateStr,
          period: 'DAY',
          blockIdx,
          weekIdx: wk,
          coreHave: cov.dayCore,
          coreReq: cov.reqDayCore,
          coreShortfall: dayCoreShortfall,
          seniorHave: cov.seniorDay,
          seniorReq: cov.reqSeniorDay,
          seniorShortfall: seniorDayShortfall,
          bankShiftCode: dayFallback,
          bankOpenCount,
          accepted: Boolean(acc),
          acceptedAt: acc?.acceptedAt,
          acceptedNote: acc?.note,
        });
      }

      const nightCoreShortfall = Math.max(0, cov.reqNightCore - cov.nightCore);
      const seniorNightShortfall = Math.max(0, cov.reqSeniorNight - cov.seniorNight);
      if (nightCoreShortfall > 0 || seniorNightShortfall > 0) {
        const gapKey = `${dateStr}_NIGHT`;
        const acc = acceptedMap[gapKey];
        const bankOpenCount = data.openBankShifts.filter(
          (b) => b.dateStr === dateStr && !b.claimedByStaffId && b.shiftCode === nightFallback
        ).length;
        gaps.push({
          gapKey,
          dateStr,
          period: 'NIGHT',
          blockIdx,
          weekIdx: wk,
          coreHave: cov.nightCore,
          coreReq: cov.reqNightCore,
          coreShortfall: nightCoreShortfall,
          seniorHave: cov.seniorNight,
          seniorReq: cov.reqSeniorNight,
          seniorShortfall: seniorNightShortfall,
          bankShiftCode: nightFallback,
          bankOpenCount,
          accepted: Boolean(acc),
          acceptedAt: acc?.acceptedAt,
          acceptedNote: acc?.note,
        });
      }
    }
  }

  return gaps;
}

export function formatFlexShortSummary(flex: StaffMember['flex']): string {
  const parts: string[] = [];
  if (flex.pattern === 'DAY_ONLY') parts.push('Days only');
  else if (flex.pattern === 'NIGHT_ONLY') parts.push('Nights only');
  else if (flex.pattern === 'SHORT_SHIFTS_ONLY') parts.push('Short shifts');
  else if (flex.pattern === 'LONG_SHIFTS_ONLY') parts.push('Long shifts');
  else if (flex.pattern === 'EARLY_ONLY') parts.push('Early only');
  else parts.push('Full rotation');

  if (flex.unavailableDays?.length) {
    parts.push(`No ${flex.unavailableDays.map((d) => DAY_NAMES_SHORT[d]).join('/')}`);
  }
  return parts.join(' • ');
}
