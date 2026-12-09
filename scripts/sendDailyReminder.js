/**
 * Daily 8:00 PM IST Reminder & Condonation Alert Cron Script
 * Uses firebase-admin on the free Spark plan (run via GitHub Actions at 14:30 UTC).
 *
 * Required env var:
 *   FIREBASE_SERVICE_ACCOUNT = JSON string of Firebase Service Account key
 */

import admin from 'firebase-admin'

const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT
if (!serviceAccountRaw) {
  console.error('Missing FIREBASE_SERVICE_ACCOUNT environment variable.')
  process.exit(1)
}

const serviceAccount = JSON.parse(serviceAccountRaw)
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  })
}

const db = admin.firestore()
const messaging = admin.messaging()

const FIXED_HOLIDAYS = new Set(['01-01', '01-26', '05-01', '08-15', '10-02', '12-25'])
const PONGAL_DATES = new Set([
  '2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13',
  '2027-01-14', '2027-01-15', '2027-01-16'
])

function getTodayIstString() {
  const now = new Date()
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
  const y = ist.getFullYear()
  const m = String(ist.getMonth() + 1).padStart(2, '0')
  const d = String(ist.getDate()).padStart(2, '0')
  return { dateStr: `${y}-${m}-${d}`, dayOfWeek: ist.getDay(), dayOfMonth: ist.getDate() }
}

async function run() {
  const { dateStr, dayOfWeek, dayOfMonth } = getTodayIstString()
  console.log(`Running daily reminder check for IST date: ${dateStr}`)

  // Load centralized config/semester events
  const semSnap = await db.doc('config/semester').get()
  const events = semSnap.exists ? (semSnap.data().events || []) : []

  const hasExtraWorking = events.some(e => e.date === dateStr && e.type === 'extra_working')
  const hasDeclaredHoliday = events.some(e => e.date === dateStr && e.type === 'holiday')
  const isSunday = dayOfWeek === 0
  const isSecondSaturday = dayOfWeek === 6 && dayOfMonth >= 8 && dayOfMonth <= 14
  const isPreHoliday = isSunday || isSecondSaturday || PONGAL_DATES.has(dateStr) || FIXED_HOLIDAYS.has(dateStr.slice(5))
  const isWorkingDay = hasExtraWorking || (!isPreHoliday && !hasDeclaredHoliday)

  const usersSnap = await db.collection('users').get()

  for (const userDoc of usersSnap.docs) {
    const userData = userDoc.data()
    const tokens = Array.isArray(userData.fcmTokens) ? userData.fcmTokens.filter(Boolean) : []
    if (tokens.length === 0) continue

    const uid = userDoc.id

    // Check if today's attendance was logged
    const todayAttSnap = await db.doc(`users/${uid}/attendance/day_${dateStr}`).get()
    const markedToday = todayAttSnap.exists

    // Compute user's percentage
    const attSnap = await db.collection(`users/${uid}/attendance`).get()
    const personalSemSnap = await db.doc(`users/${uid}/settings/semester`).get()
    const baseW = personalSemSnap.exists ? Number(personalSemSnap.data().baseWorkingDays || 0) : 0
    const baseP = personalSemSnap.exists ? Number(personalSemSnap.data().basePresentDays || 0) : 0

    let loggedW = 0
    let loggedP = 0
    let weekPresent = 0
    let weekHalf = 0
    let weekAbsent = 0

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const sevenDaysAgoIst = new Date(sevenDaysAgo.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
    const weekStartStr = `${sevenDaysAgoIst.getFullYear()}-${String(sevenDaysAgoIst.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgoIst.getDate()).padStart(2, '0')}`

    for (const d of attSnap.docs) {
      const rec = d.data()
      if (rec.type === 'day' || d.id.startsWith('day_')) {
        if (rec.status === 'present') {
          loggedW += 1
          loggedP += 1
          if (rec.date && rec.date >= weekStartStr && rec.date <= dateStr) weekPresent += 1
        } else if (rec.status === 'half' || rec.status === 'half_day') {
          loggedW += 1
          loggedP += 0.5
          if (rec.date && rec.date >= weekStartStr && rec.date <= dateStr) weekHalf += 1
        } else if (rec.status === 'absent') {
          loggedW += 1
          if (rec.date && rec.date >= weekStartStr && rec.date <= dateStr) weekAbsent += 1
        }
      }
    }

    const W = Math.round((baseW + loggedW) * 10) / 10
    const P = Math.round(Math.min(W, baseP + loggedP) * 10) / 10
    const pct = W > 0 ? Math.round((P / W) * 10000) / 100 : 100
    const prefs = userData.notificationPrefs || {}

    const messagesToSend = []
    if (dayOfWeek === 1 && prefs.weeklyReport) {
      messagesToSend.push({
        title: `Weekly Attendance Summary 📊 (${pct.toFixed(1)}%)`,
        body: `Last 7 days: ${weekPresent} Present, ${weekHalf} Half Day, ${weekAbsent} Absent • Overall: ${P}/${W} working days.`
      })
    }
    if (isWorkingDay && !markedToday && prefs.dailyReminder !== false) {
      messagesToSend.push({
        title: '8:00 PM Attendance Check-In',
        body: `Don't forget to mark today's attendance (${dateStr}). Current: ${pct.toFixed(1)}% (${P}/${W} days).`
      })
    } else if (W > 0 && pct < 76 && prefs.condonationWarning !== false) {
      messagesToSend.push({
        title: 'Condonation Warning ⚠️',
        body: `Your attendance is ${pct.toFixed(2)}% (below 76%). Attend continuously to stay safe!`
      })
    }

    for (const msg of messagesToSend) {
      const response = await messaging.sendEachForMulticast({
        tokens,
        notification: { title: msg.title, body: msg.body },
        data: { title: msg.title, body: msg.body, url: '/' },
        webpush: { fcmOptions: { link: '/' } }
      })

      const invalidTokens = []
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const code = resp.error?.code || ''
          if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) {
            invalidTokens.push(tokens[idx])
          }
        }
      })

      if (invalidTokens.length > 0) {
        await db.doc(`users/${uid}`).update({
          fcmTokens: admin.firestore.FieldValue.arrayRemove(...invalidTokens)
        })
      }

      console.log(`User ${uid} (${msg.title}): sent=${response.successCount}, failed=${response.failureCount}`)
    }
  }
}

run()
  .then(() => {
    console.log('Daily reminder job finished.')
    process.exit(0)
  })
  .catch((err) => {
    console.error('Daily reminder job failed:', err)
    process.exit(1)
  })
