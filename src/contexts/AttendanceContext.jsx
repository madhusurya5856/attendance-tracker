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

const AttendanceContext = createContext(null)

export function AttendanceProvider({ children }) {
  const { user, userProfile, isAdmin } = useAuth()
  const [loading, setLoading] = useState(true)
  const [subjects, setSubjects] = useState([])
  const [timetable, setTimetable] = useState(DEFAULT_TIMETABLE)
  const [globalSemester, setGlobalSemester] = useState(DEFAULT_GLOBAL_SEMESTER)
  const [personalSemester, setPersonalSemester] = useState({ baseWorkingDays: 0, basePresentDays: 0 })
  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [semesterHistory, setSemesterHistory] = useState([])
  const [groupMembers, setGroupMembers] = useState([])
  const [reminders, setReminders] = useState([])
  const [completedReminderIds, setCompletedReminderIds] = useState([])
  const [error, setError] = useState(null)
  const knownReminderIdsRef = useRef(null)
  const knownEventIdsRef = useRef(null)

  // Merged semester config (global cap/title/events + personal Quick Sync base offsets)
  const semesterConfig = useMemo(() => ({
    ...DEFAULT_SEMESTER_CONFIG,
    semesterName: globalSemester.semesterName || DEFAULT_SEMESTER_CONFIG.semesterName,
    totalDays: Number(globalSemester.totalDays) || 93,
    events: globalSemester.events || [],
    baseWorkingDays: Number(personalSemester.baseWorkingDays) || 0,
    basePresentDays: Number(personalSemester.basePresentDays) || 0
  }), [globalSemester, personalSemester])

  const sharedEvents = globalSemester.events || []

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

  // Load all user attendance data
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

      // Load personal semester sync offsets
      let loadedPersonal = { baseWorkingDays: 0, basePresentDays: 0 }
      const semesterRef = doc(db, 'users', user.uid, 'settings', 'semester')
      const semesterSnap = await getDoc(semesterRef)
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

      // Load global config/semester snapshot once for initial calculation
      let loadedGlobal = DEFAULT_GLOBAL_SEMESTER
      const globalSnap = await getDoc(doc(db, 'config', 'semester'))
      if (globalSnap.exists()) {
        const gData = globalSnap.data()
        loadedGlobal = {
          semesterName: gData.semesterName || DEFAULT_GLOBAL_SEMESTER.semesterName,
          totalDays: Number(gData.totalDays) || 93,
          events: Array.isArray(gData.events) ? gData.events : []
        }
        setGlobalSemester(loadedGlobal)
      }

      // Load completed reminders for this student
      const completedRef = doc(db, 'users', user.uid, 'settings', 'completedReminders')
      const completedSnap = await getDoc(completedRef)
      if (completedSnap.exists()) {
        setCompletedReminderIds(completedSnap.data().completedIds || [])
      } else {
        const cachedDone = localStorage.getItem(`completed_reminders_${user.uid}`)
        if (cachedDone) {
          try {
            setCompletedReminderIds(JSON.parse(cachedDone))
          } catch {
            setCompletedReminderIds([])
          }
        }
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

      // Load squad members
      if (userProfile?.groupId) {
        const groupRef = doc(db, 'groups', userProfile.groupId)
        const groupSnap = await getDoc(groupRef)

        if (!groupSnap.exists()) {
          await updateDoc(doc(db, 'users', user.uid), { groupId: null }).catch(() => {})
          setGroupMembers([])
        } else {
          const groupMeta = groupSnap.data() || {}
          const membersList = Array.isArray(groupMeta.members) ? groupMeta.members : []

          // If this user was removed from the squad by the owner/admin, clean up their groupId instead of re-adding them
          if (membersList.length > 0 && !membersList.includes(user.uid)) {
            await updateDoc(doc(db, 'users', user.uid), { groupId: null }).catch(() => {})
            setGroupMembers([])
          } else {
            const mergedForCalc = { ...loadedGlobal, ...loadedPersonal }
            const currentDaily = recordsData.filter(r => r.type === 'day' || r.id?.startsWith('day_'))
            const currentStats = calculateDayBasedStats(currentDaily, mergedForCalc)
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
            const membersData = membersSnap.docs
              .filter(d => membersList.length === 0 || membersList.includes(d.id))
              .map(d => {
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
          }
        }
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

  // Admin-only: add shared calendar event (extra_working | holiday | exam)
  const addCalendarEvent = async (eventData) => {
    if (!isAdmin) return { success: false, error: 'Admin access required' }
    const newEvent = {
      id: generateId(),
      date: eventData.date,
      type: eventData.type, // 'extra_working' | 'holiday' | 'exam'
      title: eventData.title?.trim() || '',
      subject: eventData.subject?.trim() || '',
      examType: eventData.examType || '',
      createdAt: new Date().toISOString()
    }
    const nextEvents = [...(globalSemester.events || []), newEvent]
    const res = await saveSemesterConfig({ events: nextEvents })
    if (res.success && (newEvent.type === 'extra_working' || newEvent.type === 'exam')) {
      sendAdminBroadcastPush({
        title: newEvent.type === 'exam' ? `Exam Scheduled: ${newEvent.subject || newEvent.title}` : `Extra Class Notice: ${newEvent.title}`,
        body: `Date: ${newEvent.date} — Check your calendar for details.`,
        url: '/history'
      })
    }
    return res
  }

  // Admin-only: remove shared calendar event
  const deleteCalendarEvent = async (eventId) => {
    if (!isAdmin) return { success: false, error: 'Admin access required' }
    const nextEvents = (globalSemester.events || []).filter(e => e.id !== eventId)
    return saveSemesterConfig({ events: nextEvents })
  }

  // 1-Tap Daily Check-in: 'present' | 'half' | 'absent' | 'holiday' | null
  const logDailyAttendance = async (date, status, extra = {}) => {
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
          status,
          ...(status === 'half' && extra?.session ? { session: extra.session } : {}),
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

  // Admin-only: Post squad reminder / deadline
  const addReminder = async ({ title, description, dueDate, priority }) => {
    if (!user || !isAdmin) return { success: false, error: 'Admin access required' }
    try {
      const docRef = await addDoc(collection(db, 'reminders'), {
        title: title.trim(),
        description: description?.trim() || '',
        dueDate,
        priority: priority || 'Notice',
        createdBy: user.email,
        createdAt: serverTimestamp()
      })
      sendAdminBroadcastPush({
        title: `${priority || 'Notice'}: ${title.trim()}`,
        body: `Due ${dueDate}${description?.trim() ? ` — ${description.trim()}` : ''}`,
        url: '/'
      })
      return { success: true, id: docRef.id }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  // Admin-only: Delete squad reminder
  const deleteReminder = async (reminderId) => {
    if (!user || !isAdmin) return { success: false, error: 'Admin access required' }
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

  // Local 8:00 PM Daily Check-In Reminder + < 76% Condonation Warning push notifications
  useEffect(() => {
    if (!user || typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return

    const stats = getOverallStats()
    const todayStr = toLocalDateString(new Date())
    const todayRecord = dailyRecords.find(r => r.date === todayStr)
    const meta = getDateMetadata(todayStr, sharedEvents)

    // 1. Condonation warning if attendance drops below 76%
    if (stats.workingDays > 0 && stats.percentage < 76) {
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

    // 2. Local 8:00 PM daily check-in reminder if today is an unmarked working day
    if (todayRecord || meta.effectiveHolidayName) return

    const checkAndNotify8pm = () => {
      const key = `daily_reminded_${todayStr}`
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
      showLocalNotification({
        title: '8:00 PM Attendance Check-In',
        body: "You haven't marked today's attendance yet. Tap to mark Present or Absent.",
        url: '/',
        tag: 'daily-8pm-reminder'
      })
    }

    const now = new Date()
    const eightPm = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20, 0, 0, 0)
    const msUntilEightPm = eightPm.getTime() - now.getTime()

    if (msUntilEightPm <= 0) {
      checkAndNotify8pm()
      return undefined
    }

    const timerId = setTimeout(checkAndNotify8pm, msUntilEightPm)
    return () => clearTimeout(timerId)
  }, [user, dailyRecords, sharedEvents, getOverallStats])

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
    smartAlerts,
    unreadAlertCount,
    // Actions
    addSubject,
    updateSubject,
    deleteSubject,
    saveTimetable,
    saveSemesterConfig,
    addCalendarEvent,
    deleteCalendarEvent,
    logDailyAttendance,
    removeGroupMember,
    adminMarkFriendAttendance,
    syncFromPortal,
    archiveSemester,
    resetSemester,
    deleteArchivedSemester,
    addReminder,
    deleteReminder,
    toggleReminderComplete,
    enablePushNotifications,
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
