/**
 * Core Day-Based Attendance Calculation & Holiday Calendar Logic
 * Strictly tracks Working Days Conducted (W) and Days Present (P)
 * Pre-configured for 93 Total Working Days (70 days minimum for 75%)
 */

export const ATTENDANCE_THRESHOLD = 0.75

export const DEFAULT_SEMESTER_CONFIG = {
  semesterName: 'III Year - II Sem',
  totalDays: 93,
  baseWorkingDays: 0,
  basePresentDays: 0,
  events: []
}

/**
 * Fixed public holidays & Pongal break (Jan 10-16, 2027)
 */
const FIXED_HOLIDAYS_MM_DD = {
  '01-01': "New Year's Day",
  '01-26': 'Republic Day',
  '05-01': 'May Day',
  '08-15': 'Independence Day',
  '10-02': 'Gandhi Jayanti',
  '12-25': 'Christmas'
}

const SPECIFIC_HOLIDAYS = {
  '2026-10-20': 'Dussehra',
  '2026-11-08': 'Diwali',
  '2027-01-10': 'Pongal Break',
  '2027-01-11': 'Pongal Break',
  '2027-01-12': 'Pongal Break',
  '2027-01-13': 'Pongal Break (Bhogi)',
  '2027-01-14': 'Pongal',
  '2027-01-15': 'Pongal (Kanuma)',
  '2027-01-16': 'Pongal Break',
  '2027-03-22': 'Holi',
  '2027-04-14': 'Ambedkar Jayanti'
}

export function parseYmdLocal(dateStr) {
  if (dateStr instanceof Date) {
    const d = new Date(dateStr)
    d.setHours(0, 0, 0, 0)
    return d
  }
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const dt = new Date(dateStr)
  dt.setHours(0, 0, 0, 0)
  return dt
}

/**
 * Check if a date (YYYY-MM-DD) is a pre-marked holiday:
 * - Sundays
 * - 2nd Saturdays
 * - Pongal (Jan 10–16, 2027)
 * - Public holidays
 * @returns {string|null} Holiday name or null
 */
export function getPreMarkedHoliday(dateStr) {
  if (!dateStr) return null
  if (SPECIFIC_HOLIDAYS[dateStr]) return SPECIFIC_HOLIDAYS[dateStr]

  const dt = parseYmdLocal(dateStr)
  const dayOfWeek = dt.getDay()
  const dayOfMonth = dt.getDate()

  if (dayOfWeek === 0) return 'Sunday'
  if (dayOfWeek === 6 && dayOfMonth >= 8 && dayOfMonth <= 14) return '2nd Saturday'

  const mmdd = dateStr.slice(5)
  if (FIXED_HOLIDAYS_MM_DD[mmdd]) return FIXED_HOLIDAYS_MM_DD[mmdd]

  return null
}

/**
 * Resolve date metadata combining pre-marked holidays and global Admin calendar overrides
 * @param {string} dateStr - YYYY-MM-DD
 * @param {Array} sharedEvents - Global config/semester.events array
 */
export function getDateMetadata(dateStr, sharedEvents = []) {
  const preHoliday = getPreMarkedHoliday(dateStr)
  const dayEvents = (sharedEvents || []).filter(e => e && e.date === dateStr)
  const extraWorking = dayEvents.find(e => e.type === 'extra_working') || null
  const declaredHoliday = dayEvents.find(e => e.type === 'holiday') || null
  const exams = dayEvents.filter(e => e.type === 'exam')
  const notices = dayEvents.filter(e => e.type === 'notice')

  // Extra working day overrides pre-marked Sunday/2nd Sat; declared holiday marks date as holiday
  const effectiveHolidayName = declaredHoliday
    ? (declaredHoliday.title || 'Declared Holiday')
    : extraWorking
    ? null
    : preHoliday

  return {
    preHoliday,
    extraWorking,
    declaredHoliday,
    exams,
    notices,
    effectiveHolidayName
  }
}

/**
 * Round to 2 decimal places
 */
export function round2(val) {
  return Math.round(val * 100) / 100
}

/**
 * Calculate current attendance percentage: (P / W) * 100
 */
export function calculatePercentage(presentDays, workingDays) {
  if (workingDays <= 0) return 100
  return Math.min(100, round2((presentDays / workingDays) * 100))
}

/**
 * Safe leaves remaining while staying >= 75%:
 * floor((P - 0.75 * W) / 0.75)
 */
export function calculateSafeBunks(presentDays, workingDays) {
  if (workingDays <= 0) return 0
  const percentage = calculatePercentage(presentDays, workingDays)
  if (percentage < 75) return 0
  return Math.max(0, Math.floor((presentDays - ATTENDANCE_THRESHOLD * workingDays) / ATTENDANCE_THRESHOLD))
}

/**
 * Consecutive working days needed to reach 75%:
 * ceil((0.75 * W - P) / 0.25)
 */
export function calculateRecoveryClasses(presentDays, workingDays) {
  if (workingDays <= 0) return 0
  const percentage = calculatePercentage(presentDays, workingDays)
  if (percentage >= 75) return 0
  return Math.max(0, Math.ceil((ATTENDANCE_THRESHOLD * workingDays - presentDays) / (1 - ATTENDANCE_THRESHOLD)))
}

export function calculateSafeBunkDays(presentDays, workingDays) {
  return calculateSafeBunks(presentDays, workingDays)
}

export function calculateRecoveryDays(presentDays, workingDays) {
  return calculateRecoveryClasses(presentDays, workingDays)
}

/**
 * Core Strict Day-Based Semester & Tomorrow's Impact Calculation
 */
export function calculateDayBasedStats(dailyRecords = [], semesterConfig = {}) {
  const config = { ...DEFAULT_SEMESTER_CONFIG, ...semesterConfig }
  const extraWorkingDays = (config.events || []).filter(e => e && e.type === 'extra_working').length
  const totalSemesterDays = Math.max(1, (Number(config.totalDays) || 93) + extraWorkingDays)
  const baseW = Math.max(0, Number(config.baseWorkingDays) || 0)
  const baseP = Math.max(0, Math.min(baseW, Number(config.basePresentDays) || 0))

  // Count 'present' (+1 P, +1 W), 'half' (+0.5 P, +1 W), and 'absent' (0 P, +1 W); 'holiday' makes no change
  let rawLoggedW = 0
  let rawLoggedP = 0
  for (const rec of dailyRecords) {
    if (!rec?.date) continue
    if (rec.status === 'present') {
      rawLoggedW += 1
      rawLoggedP += 1
    } else if (rec.status === 'half' || rec.status === 'half_day') {
      rawLoggedW += 1
      rawLoggedP += 0.5
    } else if (rec.status === 'absent') {
      rawLoggedW += 1
    }
  }

  const cleanCount = (val) => Math.round(val * 10) / 10
  const loggedW = cleanCount(rawLoggedW)
  const loggedP = cleanCount(rawLoggedP)

  const workingDays = cleanCount(baseW + loggedW) // W
  const presentDays = cleanCount(Math.min(workingDays, baseP + loggedP)) // P
  const absentDays = cleanCount(Math.max(0, workingDays - presentDays))

  const percentage = calculatePercentage(presentDays, workingDays)

  // Semester Cap Mode (default 93 -> ceil(93 * 0.75) = 70, max absences = 23)
  const minDaysNeeded = Math.ceil(totalSemesterDays * ATTENDANCE_THRESHOLD)
  const maxAllowedLeaves = Math.max(0, totalSemesterDays - minDaysNeeded)
  const remainingWorkingDays = cleanCount(Math.max(0, totalSemesterDays - workingDays))
  const remainingLeavesAllowed = cleanCount(maxAllowedLeaves - absentDays)
  const daysRemainingToMin = cleanCount(Math.max(0, minDaysNeeded - presentDays))

  // Live "Tomorrow's Impact"
  const ifPresentPct = round2(((presentDays + 1) / (workingDays + 1)) * 100)
  const ifAbsentPct = round2((presentDays / (workingDays + 1)) * 100)
  const gainIfPresent = round2(ifPresentPct - percentage)
  const dropIfAbsent = round2(ifAbsentPct - percentage)

  // 75% Safe-Zone & Condonation Recovery
  const safeLeaves = workingDays > 0
    ? calculateSafeBunks(presentDays, workingDays)
    : maxAllowedLeaves
  const recoveryDays = calculateRecoveryClasses(presentDays, workingDays)

  const status = getAttendanceStatus(percentage)

  return {
    workingDays,
    presentDays,
    absentDays,
    loggedWorkingDays: loggedW,
    loggedPresentDays: loggedP,
    baseWorkingDays: baseW,
    basePresentDays: baseP,
    percentage,
    totalSemesterDays,
    minDaysNeeded,
    maxAllowedLeaves,
    remainingWorkingDays,
    remainingLeavesAllowed,
    daysRemainingToMin,
    ifPresentPct,
    ifAbsentPct,
    gainIfPresent,
    dropIfAbsent,
    safeLeaves,
    recoveryDays,
    status,
    // Compatibility aliases
    attendedDays: presentDays,
    conductedDays: workingDays,
    totalAttended: presentDays,
    totalConducted: workingDays,
    safeBunks: safeLeaves,
    safeBunkDays: safeLeaves,
    recoveryClasses: recoveryDays
  }
}

/**
 * Simulate attending/missing future working days
 */
export function simulateAttendance(presentDays, workingDays, futureAttend = 0, futureMiss = 0) {
  const newP = presentDays + futureAttend
  const newW = workingDays + futureAttend + futureMiss
  const percentage = calculatePercentage(newP, newW)
  const safeLeaves = newW > 0 ? calculateSafeBunks(newP, newW) : 0
  const recoveryDays = calculateRecoveryClasses(newP, newW)

  return {
    presentDays: newP,
    workingDays: newW,
    percentage,
    safeLeaves,
    safeBunks: safeLeaves,
    safeBunkDays: safeLeaves,
    recoveryDays,
    recoveryClasses: recoveryDays,
    status: getAttendanceStatus(percentage)
  }
}

/**
 * Status badges matching exact thresholds:
 * 90%+: Safe Legend (Gold)
 * 80% - 89.9%: Chill Zone (Green)
 * 75% - 79.9%: Borderline (1 Absent = -3% Danger!) (Amber)
 * < 75%: Condonation Zone (Red)
 */
export function getAttendanceStatus(percentage) {
  if (percentage >= 90) {
    return {
      level: 'legend',
      label: 'Safe Legend',
      shortLabel: 'Safe Legend',
      color: 'gold',
      bgColor: 'bg-gradient-to-r from-warning-400 to-warning-600',
      textColor: 'text-white',
      borderColor: 'border-warning-400',
      icon: '👑',
      description: '90%+ Elite attendance!'
    }
  }
  if (percentage >= 80) {
    return {
      level: 'chill',
      label: 'Chill Zone',
      shortLabel: 'Chill Zone',
      color: 'success',
      bgColor: 'bg-primary-100 dark:bg-primary-900/30',
      textColor: 'text-primary-800 dark:text-primary-400',
      borderColor: 'border-primary-400',
      icon: '😎',
      description: 'Comfortable buffer above 75%'
    }
  }
  if (percentage >= 75) {
    return {
      level: 'borderline',
      label: 'Borderline (1 Absent = -3% Danger!)',
      shortLabel: 'Borderline',
      color: 'warning',
      bgColor: 'bg-warning-100 dark:bg-warning-900/30',
      textColor: 'text-warning-800 dark:text-warning-400',
      borderColor: 'border-warning-400',
      icon: '⚠️',
      description: '1 Absent = -3% Danger!'
    }
  }
  return {
    level: 'danger',
    label: 'Condonation Zone',
    shortLabel: 'Condonation Zone',
    color: 'danger',
    bgColor: 'bg-danger-100 dark:bg-danger-900/30',
    textColor: 'text-danger-800 dark:text-danger-400',
    borderColor: 'border-danger-400',
    icon: '🚨',
    description: 'Below 75% - Condonation / Fine Risk!'
  }
}

/**
 * Calculate current consecutive working-days-present streak
 * Holidays are skipped (they do not break the streak!)
 */
export function calculateStreak(dailyRecords = []) {
  if (!dailyRecords || dailyRecords.length === 0) return 0

  const dayMap = new Map()
  for (const r of dailyRecords) {
    if (!r?.date) continue
    if (r.status === 'present' || r.status === 'half' || r.status === 'half_day' || r.status === 'absent') {
      dayMap.set(r.date, r.status)
    }
  }

  const sortedDates = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a))
  let streak = 0

  for (const dateStr of sortedDates) {
    const st = dayMap.get(dateStr)
    if (st === 'present') {
      streak++
    } else if (st === 'half' || st === 'half_day') {
      // Half day keeps streak intact without breaking it
      continue
    } else {
      break
    }
  }

  return streak
}

/**
 * Calculate longest consecutive days present streak
 */
export function calculateLongestStreak(dailyRecords = []) {
  if (!dailyRecords || dailyRecords.length === 0) return 0

  const dayMap = new Map()
  for (const r of dailyRecords) {
    if (!r?.date) continue
    if (r.status === 'present' || r.status === 'half' || r.status === 'half_day' || r.status === 'absent') {
      dayMap.set(r.date, r.status)
    }
  }

  const sortedDates = Array.from(dayMap.keys()).sort((a, b) => a.localeCompare(b))
  let maxStreak = 0
  let currentStreak = 0

  for (const dateStr of sortedDates) {
    const st = dayMap.get(dateStr)
    if (st === 'present') {
      currentStreak++
      maxStreak = Math.max(maxStreak, currentStreak)
    } else if (st === 'half' || st === 'half_day') {
      continue
    } else {
      currentStreak = 0
    }
  }

  return maxStreak
}

/**
 * Format number with compact notation
 */
export function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
  return num.toString()
}

/**
 * Individual & Squad Semester Challenges
 */
export function getChallenges(userStats, squadMembers = []) {
  const { percentage = 100, streak = 0, presentDays = 0, minDaysNeeded = 70, totalSemesterDays = 93 } = userStats
  const squadSafeCount = squadMembers.filter(m => (m.stats?.percentage ?? 0) >= 75).length
  const squadTotal = squadMembers.length

  const challenges = [
    {
      id: 'streak-7',
      name: '7-Day Present Streak',
      description: 'Attend 7 consecutive working days',
      icon: '🔥',
      target: 7,
      current: streak,
      completed: streak >= 7,
      progress: Math.min(100, (streak / 7) * 100),
      reward: 'Flame Badge'
    },
    {
      id: 'streak-15',
      name: '15-Day Consistency Streak',
      description: 'Attend 15 consecutive working days',
      icon: '⚡',
      target: 15,
      current: streak,
      completed: streak >= 15,
      progress: Math.min(100, (streak / 15) * 100),
      reward: 'Bolt Badge'
    },
    {
      id: 'sem-70',
      name: `${minDaysNeeded}/${totalSemesterDays} Day Target`,
      description: `Reach ${minDaysNeeded} present days out of ${totalSemesterDays} working days`,
      icon: '🎯',
      target: minDaysNeeded,
      current: presentDays,
      completed: presentDays >= minDaysNeeded,
      progress: Math.min(100, (presentDays / minDaysNeeded) * 100),
      reward: 'Target Badge'
    },
    {
      id: 'safe-zone',
      name: 'Chill Zone (80%+)',
      description: 'Maintain 80%+ attendance',
      icon: '😎',
      target: 80,
      current: percentage,
      completed: percentage >= 80,
      progress: Math.min(100, (percentage / 80) * 100),
      reward: 'Chill Badge'
    },
    {
      id: 'legend',
      name: 'Safe Legend (90%+)',
      description: 'Reach 90%+ attendance',
      icon: '👑',
      target: 90,
      current: percentage,
      completed: percentage >= 90,
      progress: Math.min(100, (percentage / 90) * 100),
      reward: 'Crown Badge'
    }
  ]

  if (squadTotal > 0) {
    challenges.unshift({
      id: 'zero-condonation-squad',
      name: 'Zero Condonation Squad',
      description: `Keep everyone ≥ 75% (on track for ${minDaysNeeded}/${totalSemesterDays} days)`,
      icon: '🛡️',
      target: squadTotal,
      current: squadSafeCount,
      completed: squadSafeCount === squadTotal,
      progress: Math.min(100, (squadSafeCount / squadTotal) * 100),
      reward: 'Squad Shield'
    })
  }

  return challenges
}

/**
 * Generate invite code (6 digits)
 */
export function generateInviteCode() {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

/**
 * Validate invite code format
 */
export function validateInviteCode(code) {
  return /^\d{6}$/.test(code)
}
