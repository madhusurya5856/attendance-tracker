import crypto from 'node:crypto'

const ADMIN_EMAIL = 'madhusurya5856@gmail.com'

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

async function getGoogleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }))
  const unsigned = `${header}.${payload}`
  const signer = crypto.createSign('RSA-SHA256')
  signer.update(unsigned)
  const signature = signer.sign(serviceAccount.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`
    })
  })
  const data = await res.json()
  if (!data.access_token) throw new Error('Failed to get Google access token')
  return data.access_token
}

async function verifyAdminIdToken(idToken, apiKey) {
  if (!idToken || !apiKey) return false
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken })
  })
  if (!res.ok) return false
  const data = await res.json()
  const email = data?.users?.[0]?.email?.toLowerCase()
  return email === ADMIN_EMAIL
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT
  const apiKey = process.env.VITE_FIREBASE_API_KEY
  if (!serviceAccountRaw) {
    return res.status(200).json({ skipped: true, reason: 'FIREBASE_SERVICE_ACCOUNT not configured' })
  }

  try {
    const authHeader = req.headers.authorization || ''
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    const isValidAdmin = await verifyAdminIdToken(idToken, apiKey)
    if (!isValidAdmin) {
      return res.status(403).json({ error: 'Admin access required' })
    }

    const { title, body, url = '/' } = req.body || {}
    if (!title || !body) {
      return res.status(400).json({ error: 'title and body are required' })
    }

    const serviceAccount = JSON.parse(serviceAccountRaw)
    const projectId = serviceAccount.project_id
    const accessToken = await getGoogleAccessToken(serviceAccount)

    // Fetch all users from Firestore REST API and collect fcmTokens
    const usersRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users?pageSize=200`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    )
    const usersData = await usersRes.json()
    const tokens = new Set()

    for (const doc of usersData.documents || []) {
      const arr = doc.fields?.fcmTokens?.arrayValue?.values || []
      for (const item of arr) {
        if (item.stringValue) tokens.add(item.stringValue)
      }
    }

    let sent = 0
    for (const token of tokens) {
      const fcmRes = await fetch(
        `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title, body },
              data: { title, body, url },
              webpush: {
                fcm_options: { link: url }
              }
            }
          })
        }
      )
      if (fcmRes.ok) sent += 1
    }

    return res.status(200).json({ success: true, totalTokens: tokens.size, sent })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
