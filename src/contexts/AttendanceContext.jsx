import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  writeBatch,
  arrayUnion,
  arrayRemove
} from 'firebase/firestore'
import { db, requestNotificationToken, onForegroundMessage, showLocalNotification } from '../lib/firebase'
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
  getChallenges,
  getDateMetadata
} from '../lib/attendance'
import { toLocalDateString, generateId } from '../lib/utils'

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

const DEFAULT_GLOBAL_SEMESTER = {
  semesterName: 'III Year - II Sem',
  totalDays: 93,
  events: []
}

const DEFAULT_NOTIFICATION_PREFS = {
  dailyReminder: true,
  streakAlert: true,
  condonationWarning: true,
  weeklyReport: false
}

const AttendanceContext = createContext(null)

export function AttendanceProvider({ children }) {
  const { user, userProfile, isAdmin } = useAuth()
  const [loading, setLoading] = useState(true)
  const [subjects, setSubjects] = useState([])
  const [timetable, setTimetable] = useState(DEFAULT_TIMETABLE)
  const [globalSemester, setGlobalSemester] = useState(DEFAULT_GLOBAL_SEMESTER)
  const [calendarEvents, setCalendarEvents] = useState([])
  const [personalSemester, setPersonalSemester] = useState({ baseWorkingDays: 0, basePresentDays: 0 })
  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [semesterHistory, setSemesterHistory] = useState([])
  const [groupMembers, setGroupMembers] = useState([])
  const [reminders, setReminders] = useState([])
  const [completedReminderIds, setCompletedReminderIds] = useState([])
  const [notificationPrefs, setNotificationPrefs] = useState(DEFAULT_NOTIFICATION_PREFS)
  const [error, setError] = useState(null)
  const knownReminderIdsRef = useRef(null)
  const knownEventIdsRef = useRef(null)
  const knownCalEventIdsRef = useRef(null)
  const userProfileRef = useRef(userProfile)
  userProfileRef.current = userProfile

  // Merge legacy config/semester.events with member-editable calendarEvents collection
  const sharedEvents = useMemo(() => {
    const legacy = (globalSemester.events || []).map(ev => ({
      ...ev,
      _source: ev._source || 'legacy'
    }))
    const modern = (calendarEvents || []).map(ev => ({
      ...ev,
      _source: 'collection'
    }))
    return [...legacy, ...modern]
  }, [globalSemester.events, calendarEvents])

  // Merged semester config (global cap/title + merged events + personal Quick Sync base offsets)
  const semesterConfig = useMemo(() => ({
    ...DEFAULT_SEMESTER_CONFIG,
    semesterName: globalSemester.semesterName || DEFAULT_SEMESTER_CONFIG.semesterName,
    totalDays: Number(globalSemester.totalDays) || 93,
    events: sharedEvents,
    baseWorkingDays: Number(personalSemester.baseWorkingDays) || 0,
    basePresentDays: Number(personalSemester.basePresentDays) || 0
  }), [globalSemester, sharedEvents, personalSemester])

  // Daily check-in records (strict day-based: present | absent | holiday)
  const dailyRecords = useMemo(() => {
    return attendanceRecords.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
  }, [attendanceRecords])

  // Real-time listener on global config/semester
  useEffect(() => {
    if (!user) {
      setGlobalSemester(DEFAULT_GLOBAL_SEMESTER)
      return
    }

    const unsub = onSnapshot(
      doc(db, 'config', 'semester'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          const nextEvents = Array.isArray(data.events) ? data.events : []
          if (knownEventIdsRef.current !== null) {
            for (const ev of nextEvents) {
              if (!knownEventIdsRef.current.has(ev.id) && (ev.type === 'extra_working' || ev.type === 'exam')) {
                showLocalNotification({
                  title: ev.type === 'exam' ? `Exam Scheduled: ${ev.subject || ev.title}` : `Extra Working Class: ${ev.title || 'Special Class'}`,
                  body: `Scheduled for ${ev.date}. Tap to view calendar.`,
                  url: '/history',
                  tag: `event-${ev.id}`
                })
              }
            }
          }
          knownEventIdsRef.current = new Set(nextEvents.map(e => e.id))

          setGlobalSemester({
            semesterName: data.semesterName || DEFAULT_GLOBAL_SEMESTER.semesterName,
            totalDays: Number(data.totalDays) || 93,
            events: nextEvents
          })
        } else {
          knownEventIdsRef.current = new Set()
          setGlobalSemester(DEFAULT_GLOBAL_SEMESTER)
        }
      },
      (err) => {
        console.error('Error listening to config/semester:', err)
      }
    )

    return unsub
  }, [user])

  // Real-time listener on global calendarEvents collection (member-editable exams, extra classes, notices)
  useEffect(() => {
    if (!user) {
      setCalendarEvents([])
      knownCalEventIdsRef.current = null
      return
    }

    const q = query(collection(db, 'calendarEvents'), orderBy('date', 'asc'))
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data(), _source: 'collection' }))
        if (knownCalEventIdsRef.current !== null) {
          for (const ev of list) {
            if (!knownCalEventIdsRef.current.has(ev.id) && ev.createdByUid !== user.uid && (ev.type === 'extra_working' || ev.type === 'exam' || ev.type === 'notice')) {
              showLocalNotification({
                title: ev.type === 'exam' ? `Exam Scheduled: ${ev.subject || ev.title}` : ev.type === 'extra_working' ? `Extra Working Class: ${ev.title || 'Special Class'}` : `Notice: ${ev.title || 'Calendar Notice'}`,
                body: `Scheduled for ${ev.date}. Tap to view calendar.`,
                url: '/history',
                tag: `cal-event-${ev.id}`
              })
            }
          }
        }
        knownCalEventIdsRef.current = new Set(list.map(e => e.id))
        setCalendarEvents(list)
      },
      (err) => {
        console.error('Error listening to calendarEvents:', err)
      }
    )

    return unsub
  }, [user])

  // Real-time listener on global reminders collection
  useEffect(() => {
    if (!user) {
      setReminders([])
      knownReminderIdsRef.current = null
      return
    }

    const q = query(collection(db, 'reminders'), orderBy('dueDate', 'asc'))
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        if (knownReminderIdsRef.current !== null) {
          for (const rem of list) {
            if (!knownReminderIdsRef.current.has(rem.id) && rem.createdBy !== user.email) {
              showLocalNotification({
                title: `${rem.priority || 'Squad'} Reminder: ${rem.title}`,
                body: `Due ${rem.dueDate}${rem.description ? ` — ${rem.description}` : ''}`,
                url: '/',
                tag: `reminder-${rem.id}`
              })
            }
          }
        }
        knownReminderIdsRef.current = new Set(list.map(r => r.id))
        setReminders(list)
      },
      (err) => {
        console.error('Error listening to reminders:', err)
      }
    )

    return unsub
  }, [user])

  // Foreground FCM push handler
  useEffect(() => {
    if (!user) return
    let unsub = () => {}
    onForegroundMessage((payload) => {
      const title = payload?.notification?.title || payload?.data?.title || 'Attendance Tracker'
      const body = payload?.notification?.body || payload?.data?.body || 'New update received'
      const url = payload?.fcmOptions?.link || payload?.data?.url || '/'
      showLocalNotification({ title, body, url, tag: 'fcm-foreground' })
    }).then((fn) => {
      if (typeof fn === 'function') unsub = fn
    })
    return () => unsub()
  }, [user])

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

  // Load all user attendance data (instant cache hydration + parallel Firestore queries)
  const userUid = user?.uid || null
  const userGroupId = userProfile?.groupId || null

  const loadData = useCallback(async (silent = false) => {
    if (!userUid) {
      setLoading(false)
      return
    }

    const cacheKey = `att_snapshot_${userUid}`
    let hydratedFromCache = false

    if (!silent) {
      try {
        const cachedRaw = localStorage.getItem(cacheKey)
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw)
          if (cached && typeof cached === 'object') {
            if (Array.isArray(cached.subjects)) setSubjects(cached.subjects)
            if (cached.timetable && typeof cached.timetable === 'object') {
              setTimetable({ ...DEFAULT_TIMETABLE, ...cached.timetable })
            }
            if (cached.personalSemester && typeof cached.personalSemester === 'object') {
              setPersonalSemester(cached.personalSemester)
            }
            if (cached.globalSemester && typeof cached.globalSemester === 'object') {
              setGlobalSemester(cached.globalSemester)
            }
            if (Array.isArray(cached.completedReminderIds)) setCompletedReminderIds(cached.completedReminderIds)
            if (cached.notificationPrefs && typeof cached.notificationPrefs === 'object') {
              setNotificationPrefs(cached.notificationPrefs)
            }
            if (Array.isArray(cached.attendanceRecords)) setAttendanceRecords(cached.attendanceRecords)
            if (Array.isArray(cached.semesterHistory)) setSemesterHistory(cached.semesterHistory)
            if (Array.isArray(cached.groupMembers)) setGroupMembers(cached.groupMembers)
            setLoading(false)
            hydratedFromCache = true
          }
        }
      } catch {
        // Ignore malformed cache
      }
      if (!hydratedFromCache) setLoading(true)
    }

    try {
      setError(null)
      const currentProfile = userProfileRef.current || {}
      const groupId = currentProfile.groupId || userGroupId || null

      const subjectsPromise = getDocs(query(collection(db, 'users', userUid, 'subjects'), orderBy('name')))
      const timetablePromise = getDoc(doc(db, 'users', userUid, 'settings', 'timetable'))
      const semesterPromise = getDoc(doc(db, 'users', userUid, 'settings', 'semester'))
      const globalPromise = getDoc(doc(db, 'config', 'semester'))
      const completedPromise = getDoc(doc(db, 'users', userUid, 'settings', 'completedReminders'))
      const notifPromise = getDoc(doc(db, 'users', userUid, 'settings', 'notifications'))
      const recordsPromise = getDocs(query(collection(db, 'users', userUid, 'attendance'), orderBy('date', 'desc')))
      const historyPromise = getDocs(query(collection(db, 'users', userUid, 'semesterHistory'), orderBy('startDate', 'desc')))
      const groupPromise = groupId ? getDoc(doc(db, 'groups', groupId)) : Promise.resolve(null)
      const membersPromise = groupId ? getDocs(collection(db, 'groups', groupId, 'members')) : Promise.resolve(null)

      const [
        subjectsSnap,
        timetableSnap,
        semesterSnap,
        globalSnap,
        completedSnap,
        notifSnap,
        recordsSnap,
        historySnap,
        groupSnap,
        membersSnap
      ] = await Promise.all([
        subjectsPromise,
        timetablePromise,
        semesterPromise,
        globalPromise,
        completedPromise,
        notifPromise,
        recordsPromise,
        historyPromise,
        groupPromise,
        membersPromise
      ])

      const subjectsData = subjectsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      setSubjects(subjectsData)

      let mergedTimetable = DEFAULT_TIMETABLE
      if (timetableSnap.exists()) {
        const data = timetableSnap.data()
        mergedTimetable = {
          ...DEFAULT_TIMETABLE,
          ...data,
          periodTimes: { ...DEFAULT_PERIOD_TIMES, ...(data.periodTimes || {}) },
          schedule: data.schedule || {}
        }
        localStorage.setItem(`timetable_${user.uid}`, JSON.stringify(mergedTimetable))
      } else {
        const cached = localStorage.getItem(`timetable_${user.uid}`)
        if (cached) {
          try {
            mergedTimetable = { ...DEFAULT_TIMETABLE, ...JSON.parse(cached) }
          } catch {
            mergedTimetable = DEFAULT_TIMETABLE
          }
        }
      }
      setTimetable(mergedTimetable)

      let loadedPersonal = { baseWorkingDays: 0, basePresentDays: 0 }
      if (semesterSnap.exists()) {
        const data = semesterSnap.data()
        loadedPersonal = {
          baseWorkingDays: Number(data.baseWorkingDays) || 0,
          basePresentDays: Number(data.basePresentDays) || 0
        }
        localStorage.setItem(`semester_${user.uid}`, JSON.stringify(loadedPersonal))
      } else {
        const cachedSem = localStorage.getItem(`semester_${user.uid}`)
        if (cachedSem) {
          try {
            const parsed = JSON.parse(cachedSem)
            loadedPersonal = {
              baseWorkingDays: Number(parsed.baseWorkingDays) || 0,
              basePresentDays: Number(parsed.basePresentDays) || 0
            }
          } catch {
            loadedPersonal = { baseWorkingDays: 0, basePresentDays: 0 }
          }
        }
      }
      setPersonalSemester(loadedPersonal)

      let loadedGlobal = DEFAULT_GLOBAL_SEMESTER
      if (globalSnap.exists()) {
        const gData = globalSnap.data()
        loadedGlobal = {
          semesterName: gData.semesterName || DEFAULT_GLOBAL_SEMESTER.semesterName,
          totalDays: Number(gData.totalDays) || 93,
          events: Array.isArray(gData.events) ? gData.events : []
        }
        setGlobalSemester(loadedGlobal)
      }

      let loadedCompleted = []
      if (completedSnap.exists()) {
        loadedCompleted = completedSnap.data().completedIds || []
      } else {
        const cachedDone = localStorage.getItem(`completed_reminders_${user.uid}`)
        if (cachedDone) {
          try {
            loadedCompleted = JSON.parse(cachedDone)
          } catch {
            loadedCompleted = []
          }
        }
      }
      setCompletedReminderIds(loadedCompleted)

      let loadedNotifPrefs = { ...DEFAULT_NOTIFICATION_PREFS }
      const cachedNotif = localStorage.getItem(`notification_prefs_${user.uid}`)
      if (cachedNotif) {
        try {
          loadedNotifPrefs = { ...loadedNotifPrefs, ...JSON.parse(cachedNotif) }
        } catch {
          // Ignore malformed cache
        }
      }
      if (notifSnap.exists()) {
        loadedNotifPrefs = { ...loadedNotifPrefs, ...notifSnap.data() }
      } else if (userProfile?.notificationPrefs) {
        loadedNotifPrefs = { ...loadedNotifPrefs, ...userProfile.notificationPrefs }
      }
      const normalizedNotifPrefs = {
        dailyReminder: loadedNotifPrefs.dailyReminder !== false,
        streakAlert: loadedNotifPrefs.streakAlert !== false,
        condonationWarning: loadedNotifPrefs.condonationWarning !== false,
        weeklyReport: Boolean(loadedNotifPrefs.weeklyReport)
      }
      setNotificationPrefs(normalizedNotifPrefs)
      localStorage.setItem(`notification_prefs_${user.uid}`, JSON.stringify(normalizedNotifPrefs))

      const recordsData = recordsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      setAttendanceRecords(recordsData)

      const historyData = historySnap.docs.map(d => ({ id: d.id, ...d.data() }))
      setSemesterHistory(historyData)

      let nextMembersData = []
      if (groupId && groupSnap) {
        if (!groupSnap.exists()) {
          updateDoc(doc(db, 'users', user.uid), { groupId: null }).catch(() => {})
        } else {
          const groupMeta = groupSnap.data() || {}
          const membersList = Array.isArray(groupMeta.members) ? groupMeta.members : []

          if (membersList.length > 0 && !membersList.includes(user.uid)) {
            updateDoc(doc(db, 'users', user.uid), { groupId: null }).catch(() => {})
          } else {
            const mergedForCalc = { ...loadedGlobal, ...loadedPersonal }
            const currentDaily = recordsData.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
            const currentStats = calculateDayBasedStats(currentDaily, mergedForCalc)
            const currentStreak = calculateStreak(currentDaily)
            const currentLongest = calculateLongestStreak(currentDaily)

            const freshMyStats = {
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
            }

            nextMembersData = (membersSnap?.docs || [])
              .filter(d => membersList.length === 0 || membersList.includes(d.id))
              .map(d => {
                const data = d.data()
                return {
                  uid: d.id,
                  ...data,
                  stats: d.id === user.uid ? freshMyStats : (data.stats || {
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
                  }),
                  userProfile: data,
                  groupName: groupMeta.name || 'Squad',
                  inviteCode: groupMeta.inviteCode || '',
                  ownerId: groupMeta.ownerId || ''
                }
              })

            // Sync my fresh stats back to squad member doc in background (non-blocking)
            setDoc(
              doc(db, 'groups', groupId, 'members', user.uid),
              {
                uid: user.uid,
                displayName: currentProfile.displayName || user.displayName || user.email?.split('@')[0] || 'Student',
                photoURL: currentProfile.photoURL || user.photoURL || '',
                branch: currentProfile.branch || '',
                semester: currentProfile.semester || '',
                rollNumber: currentProfile.rollNumber || '',
                stats: freshMyStats,
                updatedAt: serverTimestamp()
              },
              { merge: true }
            ).catch(() => {})
          }
        }
      }
      setGroupMembers(nextMembersData)

      try {
        localStorage.setItem(cacheKey, JSON.stringify({
          subjects: subjectsData,
          timetable: mergedTimetable,
          personalSemester: loadedPersonal,
          globalSemester: loadedGlobal,
          completedReminderIds: loadedCompleted,
          notificationPrefs: normalizedNotifPrefs,
          attendanceRecords: recordsData,
          semesterHistory: historyData,
          groupMembers: nextMembersData
        }))
      } catch {
        // Ignore storage quota errors
      }
    } catch (err) {
      console.error('Error loading attendance data:', err)
      setError(err.message)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [userUid, userGroupId])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Real-time listener on current user's attendance & personal semester offsets (live updates without refresh)
  useEffect(() => {
    if (!userUid) return

    const unsubRecords = onSnapshot(
      query(collection(db, 'users', userUid, 'attendance'), orderBy('date', 'desc')),
      (snap) => {
        const recordsData = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        setAttendanceRecords(recordsData)
        try {
          const cachedRaw = localStorage.getItem(`att_snapshot_${userUid}`)
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw)
            localStorage.setItem(`att_snapshot_${userUid}`, JSON.stringify({ ...parsed, attendanceRecords: recordsData }))
          }
        } catch {
          // Ignore cache error
        }
      },
      (err) => {
        console.error('Error listening to user attendance:', err)
      }
    )

    const unsubPersonalSem = onSnapshot(
      doc(db, 'users', userUid, 'settings', 'semester'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          const nextPersonal = {
            baseWorkingDays: Number(data.baseWorkingDays) || 0,
            basePresentDays: Number(data.basePresentDays) || 0
          }
          setPersonalSemester(nextPersonal)
          try {
            localStorage.setItem(`semester_${userUid}`, JSON.stringify(nextPersonal))
          } catch {
            // Ignore cache error
          }
        }
      },
      (err) => {
        console.error('Error listening to personal semester settings:', err)
      }
    )

    return () => {
      unsubRecords()
      unsubPersonalSem()
    }
  }, [userUid])

  // Real-time listener on squad members so profile photos, names, and stats sync live to everyone
  useEffect(() => {
    if (!userUid || !userGroupId) return

    const unsub = onSnapshot(
      collection(db, 'groups', userGroupId, 'members'),
      (snap) => {
        setGroupMembers(prev => {
          const prevById = new Map(prev.map(m => [m.uid, m]))
          const groupName = prev[0]?.groupName || 'Squad'
          const inviteCode = prev[0]?.inviteCode || ''
          const ownerId = prev[0]?.ownerId || ''

          return snap.docs.map(d => {
            const data = d.data()
            const existing = prevById.get(d.id) || {}
            return {
              ...existing,
              uid: d.id,
              ...data,
              stats: data.stats || existing.stats || {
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
              },
              userProfile: {
                ...(existing.userProfile || {}),
                ...data
              },
              groupName: existing.groupName || groupName,
              inviteCode: existing.inviteCode || inviteCode,
              ownerId: existing.ownerId || ownerId
            }
          })
        })
      },
      (err) => {
        console.error('Error listening to squad members:', err)
      }
    )

    return unsub
  }, [userUid, userGroupId])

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
      await deleteDoc(doc(db, 'users', user.uid, 'subjects', subjectId))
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
      await setDoc(doc(db, 'users', user.uid, 'settings', 'timetable'), { ...merged, updatedAt: serverTimestamp() })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: save global config/semester (semesterName, totalDays, events)
  const saveSemesterConfig = async (configData) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    if (!isAdmin) return { success: false, error: 'Only Admin can update semester settings' }

    const nextGlobal = {
      semesterName: configData.semesterName?.trim() || globalSemester.semesterName || 'III Year - II Sem',
      totalDays: Math.max(1, Number(configData.totalDays ?? globalSemester.totalDays) || 93),
      events: configData.events !== undefined ? configData.events : (globalSemester.events || [])
    }

    try {
      setGlobalSemester(nextGlobal)
      await setDoc(
        doc(db, 'config', 'semester'),
        { ...nextGlobal, updatedBy: user.email, updatedAt: serverTimestamp() },
        { merge: true }
      )
      await syncSquadMemberStats(dailyRecords, { ...nextGlobal, ...personalSemester })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: send optional server-side FCM broadcast via /api/broadcast-push
  const sendAdminBroadcastPush = async ({ title, body, url = '/' }) => {
    if (!user || !isAdmin) return
    try {
      const idToken = await user.getIdToken()
      await fetch('/api/broadcast-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ title, body, url })
      })
    } catch {
      // Silently ignore if serverless broadcast endpoint is not configured yet
    }
  }

  // Request browser push permission and store FCM device token in Firestore user doc
  const enablePushNotifications = async () => {
    if (!user) return { success: false, error: 'Sign in first to enable notifications' }
    const res = await requestNotificationToken()
    if (!res.success) return res

    try {
      const updates = {
        notificationsEnabled: true,
        updatedAt: serverTimestamp()
      }
      if (res.token) {
        updates.fcmTokens = arrayUnion(res.token)
      }
      await setDoc(doc(db, 'users', user.uid), updates, { merge: true })
      return { success: true, token: res.token, localOnly: Boolean(res.localOnly) }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Persist notification toggles (dailyReminder, streakAlert, condonationWarning, weeklyReport)
  const updateNotificationPrefs = async (partialPrefs) => {
    const nextPrefs = {
      ...notificationPrefs,
      ...partialPrefs
    }
    setNotificationPrefs(nextPrefs)
    if (!user) return { success: true, prefs: nextPrefs }

    localStorage.setItem(`notification_prefs_${user.uid}`, JSON.stringify(nextPrefs))
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'settings', 'notifications'),
        { ...nextPrefs, updatedAt: serverTimestamp() },
        { merge: true }
      )
      await setDoc(
        doc(db, 'users', user.uid),
        { notificationPrefs: nextPrefs, updatedAt: serverTimestamp() },
        { merge: true }
      )
      return { success: true, prefs: nextPrefs }
    } catch (err) {
      return { success: false, error: err.message, prefs: nextPrefs }
    }
  }

  // Helper: display name for attribution ("Posted by [Name]")
  const getCurrentPosterName = useCallback(() => {
    return (
      userProfileRef.current?.displayName ||
      user?.displayName ||
      user?.email?.split('@')[0] ||
      'Member'
    )
  }, [user])

  // Helper: check if current user owns a reminder/event document
  const isPostOwner = useCallback((post) => {
    if (!user || !post) return false
    if (post.createdByUid && post.createdByUid === user.uid) return true
    if (post.createdBy && user.email && post.createdBy.toLowerCase() === user.email.toLowerCase()) return true
    return false
  }, [user])

  // Add shared calendar event (members: exam | extra_working | notice; Admin: also holiday)
  const addCalendarEvent = async (eventData) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    if (eventData.type === 'holiday' && !isAdmin) {
      return { success: false, error: 'Only Admin can declare official holidays' }
    }
    try {
      const posterName = getCurrentPosterName()
      const newEvent = {
        date: eventData.date,
        type: eventData.type, // 'extra_working' | 'holiday' | 'exam' | 'notice'
        title: eventData.title?.trim() || '',
        subject: eventData.subject?.trim() || '',
        examType: eventData.examType || '',
        createdBy: user.email,
        createdByUid: user.uid,
        createdByName: posterName,
        createdAt: serverTimestamp()
      }
      const docRef = await addDoc(collection(db, 'calendarEvents'), newEvent)
      if (isAdmin && (newEvent.type === 'extra_working' || newEvent.type === 'exam')) {
        sendAdminBroadcastPush({
          title: newEvent.type === 'exam' ? `Exam Scheduled: ${newEvent.subject || newEvent.title}` : `Extra Class Notice: ${newEvent.title}`,
          body: `Date: ${newEvent.date} — Check your calendar for details.`,
          url: '/history'
        })
      }
      return { success: true, id: docRef.id }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Update shared calendar event using updateDoc (Admin can edit any; members only their own)
  const updateCalendarEvent = async (eventId, eventData, source = 'collection') => {
    if (!user) return { success: false, error: 'Not authenticated' }
    if (eventData.type === 'holiday' && !isAdmin) {
      return { success: false, error: 'Only Admin can declare or change official holidays' }
    }

    try {
      if (source === 'legacy') {
        if (!isAdmin) return { success: false, error: 'Only Admin can edit legacy calendar events' }
        const nextEvents = (globalSemester.events || []).map(e =>
          e.id === eventId
            ? {
                ...e,
                date: eventData.date,
                type: eventData.type,
                title: eventData.title?.trim() || '',
                subject: eventData.subject?.trim() || '',
                examType: eventData.type === 'exam' ? (eventData.examType || '') : '',
                updatedAt: new Date().toISOString(),
                updatedBy: user.email,
                updatedByName: getCurrentPosterName()
              }
            : e
        )
        return saveSemesterConfig({ events: nextEvents })
      }

      const existing = calendarEvents.find(e => e.id === eventId)
      if (existing && !isAdmin && !isPostOwner(existing)) {
        return { success: false, error: 'You can only edit your own events' }
      }
      if (existing?.type === 'holiday' && !isAdmin) {
        return { success: false, error: 'Only Admin can edit official holidays' }
      }

      await updateDoc(doc(db, 'calendarEvents', eventId), {
        date: eventData.date,
        type: eventData.type,
        title: eventData.title?.trim() || '',
        subject: eventData.subject?.trim() || '',
        examType: eventData.type === 'exam' ? (eventData.examType || '') : '',
        updatedAt: serverTimestamp(),
        updatedBy: user.email,
        updatedByName: getCurrentPosterName()
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Delete shared calendar event (Admin can delete any; members only their own)
  const deleteCalendarEvent = async (eventId, source = 'collection') => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      if (source === 'legacy') {
        if (!isAdmin) return { success: false, error: 'Only Admin can delete legacy calendar events' }
        const nextEvents = (globalSemester.events || []).filter(e => e.id !== eventId)
        return saveSemesterConfig({ events: nextEvents })
      }

      const existing = calendarEvents.find(e => e.id === eventId)
      if (existing && !isAdmin && !isPostOwner(existing)) {
        return { success: false, error: 'You can only delete your own events' }
      }
      if (existing?.type === 'holiday' && !isAdmin) {
        return { success: false, error: 'Only Admin can delete official holidays' }
      }

      await deleteDoc(doc(db, 'calendarEvents', eventId))
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // 1-Tap Daily Check-in: 'present' | 'half' | 'absent' | 'holiday' | null (with instant Optimistic UI)
  const logDailyAttendance = async (date, status, extra = {}) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    const prevRecords = attendanceRecords
    const recordId = `day_${date}`
    const recordRef = doc(db, 'users', user.uid, 'attendance', recordId)

    let nextRecords
    let writeOp
    if (!status) {
      nextRecords = prevRecords.filter(r => r.id !== recordId && !(r.date === date && r.type === 'day'))
      writeOp = () => deleteDoc(recordRef)
    } else {
      const localRecord = {
        id: recordId,
        type: 'day',
        date,
        status,
        ...(status === 'half' && extra?.session ? { session: extra.session } : {})
      }
      const filtered = prevRecords.filter(r => r.id !== recordId && !(r.date === date && r.type === 'day'))
      nextRecords = [localRecord, ...filtered].sort((a, b) => b.date.localeCompare(a.date))
      writeOp = () => setDoc(recordRef, {
        ...localRecord,
        timestamp: serverTimestamp()
      })
    }

    // Apply immediately so UI updates without waiting on network
    setAttendanceRecords(nextRecords)
    try {
      const cachedRaw = localStorage.getItem(`att_snapshot_${user.uid}`)
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw)
        localStorage.setItem(`att_snapshot_${user.uid}`, JSON.stringify({ ...parsed, attendanceRecords: nextRecords }))
      }
    } catch {
      // Ignore cache error
    }

    try {
      await writeOp()
      const nextDaily = nextRecords.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
      syncSquadMemberStats(nextDaily, semesterConfig).catch(() => {})
      return { success: true }
    } catch (err) {
      // Roll back optimistic state if Firestore write failed
      setAttendanceRecords(prevRecords)
      return { success: false, error: err.message }
    }
  }

  // Remove a member from the current squad (Owner or Admin)
  const removeGroupMember = async (memberUid) => {
    if (!user || !userProfile?.groupId) {
      return { success: false, error: 'Not in a squad' }
    }
    if (!memberUid || memberUid === user.uid) {
      return { success: false, error: 'Cannot remove yourself here. Use Leave Squad instead.' }
    }

    try {
      const groupId = userProfile.groupId
      const groupRef = doc(db, 'groups', groupId)
      const groupSnap = await getDoc(groupRef)
      const ownerId = groupSnap.exists() ? groupSnap.data()?.ownerId : null

      if (!isAdmin && ownerId !== user.uid) {
        return { success: false, error: 'Only squad owner or admin can remove members' }
      }

      // 1. Delete member summary subcollection doc
      await deleteDoc(doc(db, 'groups', groupId, 'members', memberUid))

      // 2. Remove UID from group members array
      await updateDoc(groupRef, {
        members: arrayRemove(memberUid),
        updatedAt: serverTimestamp()
      })

      // 3. Clear removed user's groupId (allowed for Admin by firestore.rules; gracefully skipped for non-admin owners)
      try {
        await updateDoc(doc(db, 'users', memberUid), {
          groupId: null,
          updatedAt: serverTimestamp()
        })
      } catch {
        // Non-admin owner relies on loadData membership verification
      }

      setGroupMembers(prev => prev.filter(m => m.uid !== memberUid))
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: Mark attendance for any squad member on a selected date
  const adminMarkFriendAttendance = async (friendUid, date, status, extra = {}) => {
    if (!user || !isAdmin) return { success: false, error: 'Admin access required' }

    try {
      const recordId = `day_${date}`
      const recordRef = doc(db, 'users', friendUid, 'attendance', recordId)

      if (!status) {
        await deleteDoc(recordRef)
      } else {
        await setDoc(recordRef, {
          type: 'day',
          date,
          status,
          ...(status === 'half' && extra?.session ? { session: extra.session } : {}),
          markedByAdmin: user.email,
          timestamp: serverTimestamp()
        })
      }

      // Recompute friend's stats from Firestore
      const friendRecordsSnap = await getDocs(collection(db, 'users', friendUid, 'attendance'))
      const friendRecords = friendRecordsSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      const friendDaily = friendRecords.filter(r => r.type === 'day' || r.id?.startsWith('day_'))

      const friendSemSnap = await getDoc(doc(db, 'users', friendUid, 'settings', 'semester'))
      const friendPersonal = friendSemSnap.exists() ? friendSemSnap.data() : { baseWorkingDays: 0, basePresentDays: 0 }
      const friendMergedConfig = { ...globalSemester, ...friendPersonal }

      const friendStats = calculateDayBasedStats(friendDaily, friendMergedConfig)
      const friendStreak = calculateStreak(friendDaily)
      const friendLongest = calculateLongestStreak(friendDaily)

      const updatedStats = {
        attended: friendStats.presentDays,
        conducted: friendStats.workingDays,
        presentDays: friendStats.presentDays,
        workingDays: friendStats.workingDays,
        percentage: friendStats.percentage,
        streak: friendStreak,
        longestStreak: friendLongest,
        leavesLeft: friendStats.remainingLeavesAllowed,
        totalSemesterDays: friendStats.totalSemesterDays,
        minDaysNeeded: friendStats.minDaysNeeded
      }

      if (userProfile?.groupId) {
        await setDoc(
          doc(db, 'groups', userProfile.groupId, 'members', friendUid),
          { stats: updatedStats, updatedAt: serverTimestamp() },
          { merge: true }
        )

        setGroupMembers(prev =>
          prev.map(m => (m.uid === friendUid ? { ...m, stats: updatedStats } : m))
        )
      }

      if (friendUid === user.uid) {
        setAttendanceRecords(friendRecords.sort((a, b) => (b.date || '').localeCompare(a.date || '')))
      }

      return { success: true, stats: updatedStats }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Quick Sync from College Portal (personal working/present day offsets)
  const syncFromPortal = async (workingDaysInput, presentDaysInput) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    const targetW = Math.round(Math.max(0, parseFloat(workingDaysInput) || 0) * 10) / 10
    const targetP = Math.round(Math.max(0, parseFloat(presentDaysInput) || 0) * 10) / 10
    if (targetP > targetW) {
      return { success: false, error: 'Present days cannot exceed Working days' }
    }

    try {
      const currentStats = calculateDayBasedStats(dailyRecords, semesterConfig)
      const loggedW = currentStats.loggedWorkingDays
      const loggedP = currentStats.loggedPresentDays
      const targetAbsent = targetW - targetP
      const loggedAbsent = loggedW - loggedP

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

      const nextPersonal = {
        baseWorkingDays: nextBaseW,
        basePresentDays: nextBaseP
      }

      setPersonalSemester(nextPersonal)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(nextPersonal))
      await setDoc(doc(db, 'users', user.uid, 'settings', 'semester'), { ...nextPersonal, updatedAt: serverTimestamp() })
      await syncSquadMemberStats(nextDaily, { ...globalSemester, ...nextPersonal })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: Archive & Reset Semester
  const archiveSemester = async (semesterName) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    if (!isAdmin) return { success: false, error: 'Only Admin can archive or reset semesters' }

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
      const recordsSnap = await getDocs(collection(db, 'users', user.uid, 'attendance'))
      for (const recordDoc of recordsSnap.docs) {
        batch.delete(recordDoc.ref)
      }
      await batch.commit()

      const resetPersonal = { baseWorkingDays: 0, basePresentDays: 0 }
      setPersonalSemester(resetPersonal)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(resetPersonal))
      await setDoc(doc(db, 'users', user.uid, 'settings', 'semester'), { ...resetPersonal, updatedAt: serverTimestamp() })
      setAttendanceRecords([])

      await syncSquadMemberStats([], { ...globalSemester, ...resetPersonal })
      await loadData(true)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: Reset current semester
  const resetSemester = async (archiveFirst = true, semesterName = '') => {
    if (!isAdmin) return { success: false, error: 'Only Admin can reset semesters' }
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

      const resetPersonal = { baseWorkingDays: 0, basePresentDays: 0 }
      setPersonalSemester(resetPersonal)
      localStorage.setItem(`semester_${user.uid}`, JSON.stringify(resetPersonal))
      await setDoc(doc(db, 'users', user.uid, 'settings', 'semester'), { ...resetPersonal, updatedAt: serverTimestamp() })
      setAttendanceRecords([])
      await syncSquadMemberStats([], { ...globalSemester, ...resetPersonal })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: Delete an archived semester from history
  const deleteArchivedSemester = async (historyId) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    if (!isAdmin) return { success: false, error: 'Only Admin can delete archived semesters' }
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'semesterHistory', historyId))
      setSemesterHistory(prev => prev.filter(item => item.id !== historyId))
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Post squad reminder / deadline (all authenticated members allowed)
  const addReminder = async ({ title, description, dueDate, priority }) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    try {
      const posterName = getCurrentPosterName()
      const docRef = await addDoc(collection(db, 'reminders'), {
        title: title.trim(),
        description: description?.trim() || '',
        dueDate,
        priority: priority || 'Notice',
        createdBy: user.email,
        createdByUid: user.uid,
        createdByName: posterName,
        createdAt: serverTimestamp()
      })
      if (isAdmin) {
        sendAdminBroadcastPush({
          title: `${priority || 'Notice'}: ${title.trim()}`,
          body: `Due ${dueDate}${description?.trim() ? ` — ${description.trim()}` : ''}`,
          url: '/'
        })
      }
      return { success: true, id: docRef.id }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Edit existing squad reminder using updateDoc (Admin can edit any; members only their own)
  const updateReminder = async (reminderId, { title, description, dueDate, priority }) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    const existing = reminders.find(r => r.id === reminderId)
    if (existing && !isAdmin && !isPostOwner(existing)) {
      return { success: false, error: 'You can only edit your own reminders' }
    }
    try {
      await updateDoc(doc(db, 'reminders', reminderId), {
        title: title.trim(),
        description: description?.trim() || '',
        dueDate,
        priority: priority || 'Notice',
        updatedAt: serverTimestamp(),
        updatedBy: user.email,
        updatedByName: getCurrentPosterName()
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Delete squad reminder (Admin can delete any; members only their own)
  const deleteReminder = async (reminderId) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    const existing = reminders.find(r => r.id === reminderId)
    if (existing && !isAdmin && !isPostOwner(existing)) {
      return { success: false, error: 'You can only delete your own reminders' }
    }
    try {
      await deleteDoc(doc(db, 'reminders', reminderId))
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Individual student: Check off deadline as completed for themselves
  const toggleReminderComplete = async (reminderId) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    const exists = completedReminderIds.includes(reminderId)
    const nextIds = exists
      ? completedReminderIds.filter(id => id !== reminderId)
      : [...completedReminderIds, reminderId]

    setCompletedReminderIds(nextIds)
    localStorage.setItem(`completed_reminders_${user.uid}`, JSON.stringify(nextIds))
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'settings', 'completedReminders'),
        { completedIds: nextIds, updatedAt: serverTimestamp() },
        { merge: true }
      )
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

  // Automated Smart Alerts for Notification Bell
  const smartAlerts = useMemo(() => {
    const alerts = []
    const stats = getOverallStats()
    const todayStr = toLocalDateString(new Date())
    const nowHour = new Date().getHours()
    const todayRecord = dailyRecords.find(r => r.date === todayStr)
    const meta = getDateMetadata(todayStr, sharedEvents)

    // "Unmarked Today" alert if evening (>= 17:00) and today is a working day with no log
    if (nowHour >= 17 && !todayRecord && !meta.effectiveHolidayName) {
      alerts.push({
        id: 'smart-unmarked-today',
        type: 'unmarked',
        title: 'Unmarked Today',
        message: "You haven't logged today's attendance yet. Tap to mark Present, Absent, or Holiday."
      })
    }

    // "Condonation Borderline Warning" if attendance is between 75.0% and 76.5%
    if (stats.workingDays > 0 && stats.percentage >= 75.0 && stats.percentage <= 76.5) {
      alerts.push({
        id: 'smart-borderline',
        type: 'borderline',
        title: 'Condonation Borderline Warning',
        message: `At ${stats.percentage.toFixed(2)}%, missing 1 day drops you to ${stats.ifAbsentPct.toFixed(2)}% (below 75%)!`
      })
    }

    return alerts
  }, [getOverallStats, dailyRecords, sharedEvents])

  // Local 8:00 PM Daily Check-In, Streak Alert, < 76% Condonation Warning & Monday Weekly Summary notifications
  useEffect(() => {
    if (!user || typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return

    const stats = getOverallStats()
    const now = new Date()
    const todayStr = toLocalDateString(now)
    const todayRecord = dailyRecords.find(r => r.date === todayStr)
    const meta = getDateMetadata(todayStr, sharedEvents)

    // 1. Condonation warning if attendance drops below 76%
    if (notificationPrefs.condonationWarning && stats.workingDays > 0 && stats.percentage < 76) {
      const warnKey = `condonation_warn_${todayStr}_${stats.workingDays}_${stats.presentDays}`
      if (!localStorage.getItem(warnKey)) {
        localStorage.setItem(warnKey, '1')
        showLocalNotification({
          title: 'Condonation Warning ⚠️',
          body: `Your attendance is ${stats.percentage.toFixed(2)}% (below 76%). Attend continuously to stay safe!`,
          url: '/',
          tag: 'condonation-warning'
        })
      }
    }

    // 2. Monday Weekly Attendance Summary report
    if (notificationPrefs.weeklyReport && now.getDay() === 1) {
      const weeklyKey = `weekly_report_sent_${user.uid}_${todayStr}`
      if (!localStorage.getItem(weeklyKey)) {
        localStorage.setItem(weeklyKey, '1')
        const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)
        const weekAgoStr = toLocalDateString(weekAgo)
        const last7 = dailyRecords.filter(r => r.date >= weekAgoStr && r.date < todayStr)
        const pCount = last7.filter(r => r.status === 'present').length
        const hCount = last7.filter(r => r.status === 'half' || r.status === 'half_day').length
        const aCount = last7.filter(r => r.status === 'absent').length

        showLocalNotification({
          title: 'Weekly Attendance Summary 📊',
          body: `Last 7 days: ${pCount} Present, ${hCount} Half Day, ${aCount} Absent • Overall: ${stats.percentage.toFixed(1)}% (${stats.presentDays}/${stats.workingDays})`,
          url: '/',
          tag: 'weekly-summary'
        })
      }
    }

    // 3. Local 8:00 PM daily check-in reminder (and streak-at-risk alert) if today is an unmarked working day
    if (todayRecord || meta.effectiveHolidayName) return

    const checkAndNotify8pm = () => {
      if (notificationPrefs.dailyReminder) {
        const key = `daily_reminded_${todayStr}`
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, '1')
          showLocalNotification({
            title: '8:00 PM Attendance Check-In',
            body: "You haven't marked today's attendance yet. Tap to mark Present, Half Day, or Absent.",
            url: '/',
            tag: 'daily-8pm-reminder'
          })
        }
      }

      if (notificationPrefs.streakAlert && stats.streak >= 2) {
        const streakKey = `streak_risk_${todayStr}`
        if (!localStorage.getItem(streakKey)) {
          localStorage.setItem(streakKey, '1')
          showLocalNotification({
            title: `Protect Your ${stats.streak}-Day Streak 🔥`,
            body: "Mark today's attendance before midnight so you don't lose your streak!",
            url: '/',
            tag: 'streak-alert'
          })
        }
      }
    }

    const eightPm = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20, 0, 0, 0)
    const msUntilEightPm = eightPm.getTime() - now.getTime()

    if (msUntilEightPm <= 0) {
      checkAndNotify8pm()
      return undefined
    }

    const timerId = setTimeout(checkAndNotify8pm, msUntilEightPm)
    return () => clearTimeout(timerId)
  }, [user, dailyRecords, sharedEvents, getOverallStats, notificationPrefs])

  const unreadAlertCount = useMemo(() => {
    const pendingReminders = reminders.filter(r => !completedReminderIds.includes(r.id)).length
    return pendingReminders + smartAlerts.length
  }, [reminders, completedReminderIds, smartAlerts])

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

    const getWeeklySummaryData = useCallback(() => {
    const now = new Date()
    const todayStr = toLocalDateString(now)
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
    const startStr = toLocalDateString(startDate)

    const weekRecords = dailyRecords.filter(r => r.date >= startStr && r.date <= todayStr)
    const presentCount = weekRecords.filter(r => r.status === 'present').length
    const halfCount = weekRecords.filter(r => r.status === 'half' || r.status === 'half_day').length
    const absentCount = weekRecords.filter(r => r.status === 'absent').length
    const holidayCount = weekRecords.filter(r => r.status === 'holiday').length
    const weekWorking = presentCount + halfCount + absentCount
    const weekPoints = Math.round((presentCount + halfCount * 0.5) * 10) / 10
    const weekPct = weekWorking > 0 ? Math.round((weekPoints / weekWorking) * 1000) / 10 : 100
    const overall = getOverallStats()

    return {
      startStr,
      todayStr,
      presentCount,
      halfCount,
      absentCount,
      holidayCount,
      weekWorking,
      weekPoints,
      weekPct,
      overall
    }
  }, [dailyRecords, getOverallStats])

  const sendWeeklyReportNow = async () => {
    const summary = getWeeklySummaryData()
    const title = `Weekly Attendance Summary — ${summary.overall.percentage.toFixed(1)}%`
    const body = `Last 7 days: ${summary.presentCount} Present, ${summary.halfCount} Half Day, ${summary.absentCount} Absent (${summary.weekPoints}/${summary.weekWorking}) • Streak: ${summary.overall.streak}d`

    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await enablePushNotifications()
      }
      if (Notification.permission === 'granted') {
        await showLocalNotification({
          title,
          body,
          url: '/',
          tag: 'weekly-summary-manual'
        })
        return { success: true, notified: true, summary, title, body }
      }
    }

    return { success: true, notified: false, summary, title, body }
  }

  const value = {
    loading,
    error,
    subjects,
    timetable,
    semesterConfig,
    sharedEvents,
    attendanceRecords,
    dailyRecords,
    semesterHistory,
    groupMembers,
    reminders,
    completedReminderIds,
    notificationPrefs,
    smartAlerts,
    unreadAlertCount,
    // Actions
    addSubject,
    updateSubject,
    deleteSubject,
    saveTimetable,
    saveSemesterConfig,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    logDailyAttendance,
    removeGroupMember,
    adminMarkFriendAttendance,
    syncFromPortal,
    archiveSemester,
    resetSemester,
    deleteArchivedSemester,
    addReminder,
    updateReminder,
    deleteReminder,
    toggleReminderComplete,
    enablePushNotifications,
    updateNotificationPrefs,
    sendWeeklyReportNow,
    refreshData: () => loadData(true),
    // Computed
    getOverallStats,
    getWeeklySummaryData,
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
