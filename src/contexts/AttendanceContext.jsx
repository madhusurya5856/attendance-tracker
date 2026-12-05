import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from './AuthContext'
import {
  DEFAULT_SEMESTER_CONFIG,
  calculatePercentage,
  calculateDayBasedStats,
  simulateAttendance,
  calculateSafeBunks,
  calculateRecoveryClasses,
  getAttendanceStatus,
  calculateStreak,
  calculateLongestStreak,
  getChallenges
} from '../lib/attendance'
import { toLocalDateString } from '../lib/utils'

const DEFAULT_PERIOD_TIMES = {
  1: '9:30 TO 10:30 AM',
  2: '10:30 TO 11:30 AM',
  3: '11:30 TO 12:30 PM',
  4: '1:30 TO 2:30 PM',
  5: '2:30 TO 3:30 PM',
  6: '3:30 TO 4:30 PM',
  7: '4:30 TO 5:30 PM',
  8: '5:30 TO 6:30 PM'
}

const DEFAULT_TIMETABLE = {
  periodsPerDay: 6,
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  lunchAfterPeriod: 3,
  periodTimes: DEFAULT_PERIOD_TIMES,
  schedule: {}
}

const AttendanceContext = createContext(null)

export function AttendanceProvider({ children }) {
  const { user, userProfile } = useAuth()
  const [loading, setLoading] = useState(true)
  const [subjects, setSubjects] = useState([])
  const [timetable, setTimetable] = useState(DEFAULT_TIMETABLE)
  const [semesterConfig, setSemesterConfig] = useState(DEFAULT_SEMESTER_CONFIG)
  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [semesterHistory, setSemesterHistory] = useState([])
  const [groupMembers, setGroupMembers] = useState([])
  const [error, setError] = useState(null)

  // Daily check-in records (strict day-based: present | absent | holiday)
  const dailyRecords = useMemo(() => {
    return attendanceRecords.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
  }, [attendanceRecords])

  // Sync current user's day-based stats to their squad member summary doc
  const syncSquadMemberStats = useCallback(async (nextDailyRecords, nextSemConfig) => {
    if (!user || !userProfile?.groupId) return
    try {
      const stats = calculateDayBasedStats(nextDailyRecords, nextSemConfig)
      const streak = calculateStreak(nextDailyRecords)
      const longestStreak = calculateLongestStreak(nextDailyRecords)

      await setDoc(
        doc(db, 'groups', userProfile.groupId, 'members', user.uid),
        {
          uid: user.uid,
          displayName: userProfile.displayName || user.displayName || user.email?.split('@')[0] || 'Student',
          photoURL: userProfile.photoURL || user.photoURL || '',
          branch: userProfile.branch || '',
          semester: userProfile.semester || '',
          rollNumber: userProfile.rollNumber || '',
          stats: {
            attended: stats.presentDays,
            conducted: stats.workingDays,
            presentDays: stats.presentDays,
            workingDays: stats.workingDays,
            percentage: stats.percentage,
            streak,
            longestStreak,
            leavesLeft: stats.remainingLeavesAllowed,
            totalSemesterDays: stats.totalSemesterDays,
            minDaysNeeded: stats.minDaysNeeded
          },
          updatedAt: serverTimestamp()
        },
        { merge: true }
      )
    } catch (err) {
      console.error('Error syncing squad stats:', err)
    }
  }, [user, userProfile])

  // Load all attendance data
  const loadData = useCallback(async (silent = false) => {
    if (!user) {
      setLoading(false)
      return
    }

    try {
      setError(null)
      if (!silent) setLoading(true)

      // Load subjects
      const subjectsRef = collection(db, 'users', user.uid, 'subjects')
      const subjectsSnap = await getDocs(query(subjectsRef, orderBy('name')))
      const subjectsData = subjectsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      setSubjects(subjectsData)

      // Load timetable (with localStorage backup)
      const timetableRef = doc(db, 'users', user.uid, 'settings', 'timetable')
      const timetableSnap = await getDoc(timetableRef)
      if (timetableSnap.exists()) {
        const data = timetableSnap.data()
        const merged = {
          ...DEFAULT_TIMETABLE,
          ...data,
          periodTimes: { ...DEFAULT_PERIOD_TIMES, ...(data.periodTimes || {}) },
          schedule: data.schedule || {}
        }
        setTimetable(merged)
        localStorage.setItem(`timetable_${user.uid}`, JSON.stringify(merged))
      } else {
        const cached = localStorage.getItem(`timetable_${user.uid}`)
        if (cached) {
          try {
            setTimetable({ ...DEFAULT_TIMETABLE, ...JSON.parse(cached) })
          } catch {
            setTimetable(DEFAULT_TIMETABLE)
          }
        } else {
          setTimetable(DEFAULT_TIMETABLE)
        }
      }

      // Load semester config (default 93 working days)
      let loadedSem = DEFAULT_SEMESTER_CONFIG
      const semesterRef = doc(db, 'users', user.uid, 'settings', 'semester')
      const semesterSnap = await getDoc(semesterRef)
      if (semesterSnap.exists()) {
        loadedSem = { ...DEFAULT_SEMESTER_CONFIG, ...semesterSnap.data() }
        setSemesterConfig(loadedSem)
        localStorage.setItem(`semester_${user.uid}`, JSON.stringify(loadedSem))
      } else {
        const cachedSem = localStorage.getItem(`semester_${user.uid}`)
        if (cachedSem) {
          try {
            loadedSem = { ...DEFAULT_SEMESTER_CONFIG, ...JSON.parse(cachedSem) }
          } catch {
            loadedSem = DEFAULT_SEMESTER_CONFIG
          }
        }
        setSemesterConfig(loadedSem)
      }

      // Load attendance records
      const recordsRef = collection(db, 'users', user.uid, 'attendance')
      const recordsSnap = await getDocs(query(recordsRef, orderBy('date', 'desc')))
      const recordsData = recordsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      setAttendanceRecords(recordsData)

      // Load semester history
      const historyRef = collection(db, 'users', user.uid, 'semesterHistory')
      const historySnap = await getDocs(query(historyRef, orderBy('startDate', 'desc')))
      const historyData = historySnap.docs.map(d => ({ id: d.id, ...d.data() }))
      setSemesterHistory(historyData)

      // Load squad members from /groups/{groupId}/members
      if (userProfile?.groupId) {
        const groupRef = doc(db, 'groups', userProfile.groupId)
        const groupSnap = await getDoc(groupRef)
        const groupMeta = groupSnap.exists() ? groupSnap.data() : {}

        // Ensure current user's summary is synced to the squad
        const currentDaily = recordsData.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
        const currentStats = calculateDayBasedStats(currentDaily, loadedSem)
        const currentStreak = calculateStreak(currentDaily)
        const currentLongest = calculateLongestStreak(currentDaily)

        await setDoc(
          doc(db, 'groups', userProfile.groupId, 'members', user.uid),
          {
            uid: user.uid,
            displayName: userProfile.displayName || user.displayName || user.email?.split('@')[0] || 'Student',
            photoURL: userProfile.photoURL || user.photoURL || '',
            branch: userProfile.branch || '',
            semester: userProfile.semester || '',
            rollNumber: userProfile.rollNumber || '',
            stats: {
              attended: currentStats.presentDays,
              conducted: currentStats.workingDays,
              presentDays: currentStats.presentDays,
              workingDays: currentStats.workingDays,
              percentage: currentStats.percentage,
              streak: currentStreak,
              longestStreak: currentLongest,
              leavesLeft: currentStats.remainingLeavesAllowed,
              totalSemesterDays: currentStats.totalSemesterDays,
              minDaysNeeded: currentStats.minDaysNeeded
            },
            updatedAt: serverTimestamp()
          },
          { merge: true }
        )

        const membersSnap = await getDocs(collection(db, 'groups', userProfile.groupId, 'members'))
        const membersData = membersSnap.docs.map(d => {
          const data = d.data()
          return {
            uid: d.id,
            ...data,
            userProfile: data,
            groupName: groupMeta.name || 'Squad',
            inviteCode: groupMeta.inviteCode || '',
            ownerId: groupMeta.ownerId || '',
            stats: data.stats || {
              attended: 0,
              conducted: 0,
              presentDays: 0,
              workingDays: 0,
              percentage: 100,
              streak: 0,
              longestStreak: 0,
              leavesLeft: 23,
              totalSemesterDays: 93,
              minDaysNeeded: 70
            }
          }
        })

        setGroupMembers(membersData)
      } else {
        setGroupMembers([])
      }
    } catch (err) {
      console.error('Error loading attendance data:', err)
      setError(err.message)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [user, userProfile])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Subject management
  const addSubject = async (subjectData) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      const subjectRef = doc(collection(db, 'users', user.uid, 'subjects'))
      const data = {
        ...subjectData,
        attended: 0,
        conducted: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }
      await setDoc(subjectRef, data)
      setSubjects(prev => [...prev, { id: subjectRef.id, ...data }].sort((a, b) => a.name.localeCompare(b.name)))
      return { success: true, id: subjectRef.id }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  const updateSubject = async (subjectId, data) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      const subjectRef = doc(db, 'users', user.uid, 'subjects', subjectId)
      await updateDoc(subjectRef, { ...data, updatedAt: serverTimestamp() })
      setSubjects(prev => prev.map(s => s.id === subjectId ? { ...s, ...data } : s))
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  const deleteSubject = async (subjectId) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      const subjectRef = doc(db, 'users', user.uid, 'subjects', subjectId)
      await deleteDoc(subjectRef)
      setSubjects(prev => prev.filter(s => s.id !== subjectId))
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Timetable management
  const saveTimetable = async (timetableData) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    const merged = {
      ...DEFAULT_TIMETABLE,
      ...timetableData,
      periodTimes: { ...DEFAULT_PERIOD_TIMES, ...(timetableData.periodTimes || {}) },
      schedule: timetableData.schedule || {}
    }

    try {
      setTimetable(merged)
      localStorage.setItem(`timetable_${user.uid}`, JSON.stringify(merged))
      const timetableRef = doc(db, 'users', user.uid, 'settings', 'timetable')
      await setDoc(timetableRef, { ...merged, updatedAt: serverTimestamp() })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Semester configuration management
  const saveSemesterConfig = async (configData) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    const merged = {
      ...DEFAULT_SEMESTER_CONFIG,
      ...semesterConfig,
      ...configData,
      totalDays: Math.max(1, Number(configData.totalDays ?? semesterConfig.totalDays) || 93),
      baseWorkingDays: Math.max(0, Number(configData.baseWorkingDays ?? semesterConfig.baseWorkingDays ?? 0)),
      basePresentDays: Math.max(0, Number(configData.basePresentDays ?? semesterConfig.basePresentDays ?? 0))
    }

    try {
      setSemesterConfig(merged)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(merged))
      const semesterRef = doc(db, 'users', user.uid, 'settings', 'semester')
      await setDoc(semesterRef, { ...merged, updatedAt: serverTimestamp() })
      await syncSquadMemberStats(dailyRecords, merged)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // 1-Tap Daily Check-in: 'present' | 'absent' | 'holiday' | null
  const logDailyAttendance = async (date, status) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      const recordId = `day_${date}`
      const recordRef = doc(db, 'users', user.uid, 'attendance', recordId)

      let nextRecords
      if (!status) {
        await deleteDoc(recordRef)
        nextRecords = attendanceRecords.filter(r => r.id !== recordId && !(r.date === date && r.type === 'day'))
      } else {
        const payload = {
          type: 'day',
          date,
          status, // 'present', 'absent', 'holiday'
          timestamp: serverTimestamp()
        }
        await setDoc(recordRef, payload)
        const filtered = attendanceRecords.filter(r => r.id !== recordId && !(r.date === date && r.type === 'day'))
        nextRecords = [{ id: recordId, ...payload }, ...filtered].sort((a, b) => b.date.localeCompare(a.date))
      }

      setAttendanceRecords(nextRecords)
      const nextDaily = nextRecords.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
      await syncSquadMemberStats(nextDaily, semesterConfig)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Quick Sync from College Portal (sets total Working Days W & Present Days P accurately)
  const syncFromPortal = async (workingDaysInput, presentDaysInput) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    const targetW = Math.max(0, parseInt(workingDaysInput, 10) || 0)
    const targetP = Math.max(0, parseInt(presentDaysInput, 10) || 0)
    if (targetP > targetW) {
      return { success: false, error: 'Present days cannot exceed Working days' }
    }

    try {
      const currentStats = calculateDayBasedStats(dailyRecords, semesterConfig)
      const loggedW = currentStats.loggedWorkingDays
      const loggedP = currentStats.loggedPresentDays
      const targetAbsent = targetW - targetP
      const loggedAbsent = loggedW - loggedP

      // If existing daily logs don't conflict with the new portal totals, keep calendar logs and adjust base offset;
      // otherwise clear daily logs and set exact base totals directly.
      let nextDaily = dailyRecords
      let nextBaseW = targetW - loggedW
      let nextBaseP = targetP - loggedP

      if (nextBaseW < 0 || nextBaseP < 0 || targetAbsent < loggedAbsent) {
        const batch = writeBatch(db)
        for (const rec of dailyRecords) {
          batch.delete(doc(db, 'users', user.uid, 'attendance', rec.id))
        }
        await batch.commit()
        const nonDaily = attendanceRecords.filter(r => !(r.type === 'day' || r.id?.startsWith('day_')))
        setAttendanceRecords(nonDaily)
        nextDaily = []
        nextBaseW = targetW
        nextBaseP = targetP
      }

      const nextSem = {
        ...semesterConfig,
        baseWorkingDays: nextBaseW,
        basePresentDays: nextBaseP
      }

      setSemesterConfig(nextSem)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(nextSem))
      await setDoc(doc(db, 'users', user.uid, 'settings', 'semester'), { ...nextSem, updatedAt: serverTimestamp() })
      await syncSquadMemberStats(nextDaily, nextSem)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Archive & Reset Semester
  const archiveSemester = async (semesterName, nextTotalDays = null) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      const overall = calculateDayBasedStats(dailyRecords, semesterConfig)
      const todayStr = toLocalDateString(new Date())
      const earliestDate = dailyRecords.length > 0
        ? [...dailyRecords].sort((a, b) => a.date.localeCompare(b.date))[0].date
        : todayStr

      const historyRef = doc(collection(db, 'users', user.uid, 'semesterHistory'))
      await setDoc(historyRef, {
        name: semesterName,
        startDate: earliestDate,
        endDate: todayStr,
        totalSemesterDays: overall.totalSemesterDays,
        subjects: subjects.map(s => ({
          name: s.name,
          attended: s.attended || 0,
          conducted: s.conducted || 0,
          percentage: calculatePercentage(s.attended || 0, s.conducted || 0)
        })),
        totalAttended: overall.presentDays,
        totalConducted: overall.workingDays,
        percentage: overall.percentage,
        createdAt: serverTimestamp()
      })

      const batch = writeBatch(db)
      const recordsRef = collection(db, 'users', user.uid, 'attendance')
      const recordsSnap = await getDocs(recordsRef)
      for (const recordDoc of recordsSnap.docs) {
        batch.delete(recordDoc.ref)
      }
      await batch.commit()

      const resetSem = {
        ...DEFAULT_SEMESTER_CONFIG,
        totalDays: nextTotalDays ? Number(nextTotalDays) : (semesterConfig.totalDays || 93),
        baseWorkingDays: 0,
        basePresentDays: 0
      }
      setSemesterConfig(resetSem)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(resetSem))
      await setDoc(doc(db, 'users', user.uid, 'settings', 'semester'), { ...resetSem, updatedAt: serverTimestamp() })
      setAttendanceRecords([])

      await syncSquadMemberStats([], resetSem)
      await loadData(true)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Reset current semester without requiring history name
  const resetSemester = async (archiveFirst = true, semesterName = '') => {
    if (archiveFirst) {
      const fallbackName = semesterName?.trim() || `${semesterConfig?.semesterName || 'Semester'} (${toLocalDateString(new Date())})`
      return archiveSemester(fallbackName)
    }

    if (!user) return { success: false, error: 'Not authenticated' }
    try {
      const batch = writeBatch(db)
      const recordsSnap = await getDocs(collection(db, 'users', user.uid, 'attendance'))
      for (const recordDoc of recordsSnap.docs) {
        batch.delete(recordDoc.ref)
      }
      await batch.commit()

      const resetSem = {
        ...DEFAULT_SEMESTER_CONFIG,
        totalDays: semesterConfig.totalDays || 93,
        baseWorkingDays: 0,
        basePresentDays: 0
      }
      setSemesterConfig(resetSem)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(resetSem))
      await setDoc(doc(db, 'users', user.uid, 'settings', 'semester'), { ...resetSem, updatedAt: serverTimestamp() })
      setAttendanceRecords([])
      await syncSquadMemberStats([], resetSem)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Computed overall stats
  const getOverallStats = useCallback(() => {
    const dayStats = calculateDayBasedStats(dailyRecords, semesterConfig)
    const streak = calculateStreak(dailyRecords)
    const longestStreak = calculateLongestStreak(dailyRecords)

    return {
      ...dayStats,
      streak,
      longestStreak
    }
  }, [dailyRecords, semesterConfig])

  const getSubjectStats = useCallback((subjectId) => {
    const subject = subjects.find(s => s.id === subjectId)
    if (!subject) return null

    const percentage = calculatePercentage(subject.attended, subject.conducted)
    const safeBunks = calculateSafeBunks(subject.attended, subject.conducted)
    const recoveryClasses = calculateRecoveryClasses(subject.attended, subject.conducted)
    const status = getAttendanceStatus(percentage)

    return {
      ...subject,
      percentage,
      safeBunks,
      recoveryClasses,
      status
    }
  }, [subjects])

  const getSimulatedStats = useCallback((futureAttend, futureMiss) => {
    const stats = getOverallStats()
    return simulateAttendance(stats.presentDays, stats.workingDays, futureAttend, futureMiss)
  }, [getOverallStats])

  const getChallengeProgress = useCallback(() => {
    const stats = getOverallStats()
    return getChallenges(stats, groupMembers)
  }, [getOverallStats, groupMembers])

  const getLeaderboard = useCallback(() => {
    if (groupMembers.length === 0) return []

    return [...groupMembers]
      .sort((a, b) => {
        const diff = (b.stats?.percentage ?? 0) - (a.stats?.percentage ?? 0)
        if (diff !== 0) return diff
        return (b.stats?.attended ?? 0) - (a.stats?.attended ?? 0)
      })
      .map((member, index) => ({
        ...member,
        rank: index + 1,
        isCurrentUser: member.uid === user?.uid
      }))
  }, [groupMembers, user])

  const value = {
    loading,
    error,
    subjects,
    timetable,
    semesterConfig,
    attendanceRecords,
    dailyRecords,
    semesterHistory,
    groupMembers,
    // Actions
    addSubject,
    updateSubject,
    deleteSubject,
    saveTimetable,
    saveSemesterConfig,
    logDailyAttendance,
    syncFromPortal,
    archiveSemester,
    resetSemester,
    refreshData: () => loadData(true),
    // Computed
    getOverallStats,
    getSubjectStats,
    getSimulatedStats,
    getChallengeProgress,
    getLeaderboard
  }

  return (
    <AttendanceContext.Provider value={value}>
      {children}
    </AttendanceContext.Provider>
  )
}

export function useAttendance() {
  const context = useContext(AttendanceContext)
  if (!context) {
    throw new Error('useAttendance must be used within an AttendanceProvider')
  }
  return context
}
