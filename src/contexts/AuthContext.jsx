import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail
} from 'firebase/auth'
import { auth } from '../lib/firebaseAuth'
import { generateInviteCode } from '../lib/attendance'

const loadFirestore = async () => {
  const [{ db }, firestore] = await Promise.all([
    import('../lib/firebase'),
    import('firebase/firestore')
  ])
  return { db, ...firestore }
}

export const ADMIN_EMAIL = 'madhusurya5856@gmail.com'

export function getUserRole(email) {
  return email?.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'member'
}

const AuthContext = createContext(null)

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Fetch user profile from Firestore
  const fetchUserProfile = useCallback(async (currentUser) => {
    try {
      const role = getUserRole(currentUser.email)
      currentUser.role = role
      const { db, doc, getDoc, setDoc, updateDoc, serverTimestamp } = await loadFirestore()
      const userRef = doc(db, 'users', currentUser.uid)
      const userSnap = await getDoc(userRef)

      if (userSnap.exists()) {
        const data = userSnap.data()
        const updates = {}
        if (data.role !== role) updates.role = role
        if (!data.googlePhotoURL && currentUser.photoURL) updates.googlePhotoURL = currentUser.photoURL
        if (Object.keys(updates).length > 0) {
          await updateDoc(userRef, updates).catch(() => {})
        }
        const nextProfile = { ...data, ...updates, role }
        setUserProfile(nextProfile)
        try {
          localStorage.setItem(`user_profile_cache_${currentUser.uid}`, JSON.stringify(nextProfile))
        } catch {
          // Ignore storage quota errors
        }
        // Keep squad member doc photo/name in sync if user belongs to a group
        if (nextProfile.groupId) {
          const memberSync = {}
          if (nextProfile.displayName) memberSync.displayName = nextProfile.displayName
          if (nextProfile.photoURL) memberSync.photoURL = nextProfile.photoURL
          else if (currentUser.photoURL) memberSync.photoURL = currentUser.photoURL
          if (Object.keys(memberSync).length > 0) {
            setDoc(
              doc(db, 'groups', nextProfile.groupId, 'members', currentUser.uid),
              { ...memberSync, updatedAt: serverTimestamp() },
              { merge: true }
            ).catch((err) => {
              console.error('Error syncing profile photo to squad member doc:', err)
            })
          }
        }
      } else {
        // Create default profile for new user
        const defaultProfile = {
          uid: currentUser.uid,
          email: currentUser.email || '',
          role,
          displayName: currentUser.displayName || '',
          photoURL: currentUser.photoURL || '',
          googlePhotoURL: currentUser.photoURL || '',
          rollNumber: '',
          branch: '',
          semester: '',
          groupId: null,
          inviteCode: generateInviteCode(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }
        await setDoc(userRef, defaultProfile)
        setUserProfile(defaultProfile)
        try {
          localStorage.setItem(`user_profile_cache_${currentUser.uid}`, JSON.stringify(defaultProfile))
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      console.error('Error fetching user profile:', err)
    }
  }, [])

  // Listen to auth state changes (hydrate cached profile immediately so LCP isn't blocked by network round-trip)
  useEffect(() => {
    let resolvedOnce = false
    const safetyTimer = setTimeout(() => {
      if (!resolvedOnce) setLoading(false)
    }, 5000)

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      resolvedOnce = true
      clearTimeout(safetyTimer)
      if (currentUser) {
        currentUser.role = getUserRole(currentUser.email)
        setUser(currentUser)

        let hadCache = false
        try {
          const cachedRaw = localStorage.getItem(`user_profile_cache_${currentUser.uid}`)
          if (cachedRaw) {
            const cachedProfile = JSON.parse(cachedRaw)
            if (cachedProfile && typeof cachedProfile === 'object') {
              setUserProfile({ ...cachedProfile, role: currentUser.role })
              setLoading(false)
              hadCache = true
            }
          }
        } catch {
          // Ignore malformed cache
        }

        if (hadCache) {
          fetchUserProfile(currentUser)
        } else {
          // Guard against stalled Firestore networks on mobile so initial render never hangs forever
          await Promise.race([
            fetchUserProfile(currentUser),
            new Promise((resolve) => setTimeout(resolve, 3500))
          ])
          setLoading(false)
        }
      } else {
        setUser(null)
        setUserProfile(null)
        setLoading(false)
      }
    })

    return () => {
      clearTimeout(safetyTimer)
      unsubscribe()
    }
  }, [fetchUserProfile])

  // Sign up with email/password
  const signUp = async (email, password, displayName) => {
    try {
      setError(null)
      const { user: newUser } = await createUserWithEmailAndPassword(auth, email, password)
      await updateProfile(newUser, { displayName })
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Sign in with email/password
  const login = async (email, password) => {
    try {
      setError(null)
      await signInWithEmailAndPassword(auth, email, password)
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Sign in with Google (lazy-loads popup resolver so apis.google.com iframe is only loaded when signing in)
  const loginWithGoogle = async () => {
    try {
      setError(null)
      const { browserPopupRedirectResolver } = await import('firebase/auth')
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver)
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Sign out
  const logout = async () => {
    try {
      if (user?.uid) {
        localStorage.removeItem(`user_profile_cache_${user.uid}`)
        localStorage.removeItem(`att_snapshot_${user.uid}`)
      }
      await signOut(auth)
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Reset password
  const resetPassword = async (email) => {
    try {
      setError(null)
      await sendPasswordResetEmail(auth, email)
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Update user profile (also syncs avatar/name to squad member doc)
  const updateUserProfile = async (data) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      setError(null)
      const { db, doc, getDoc, setDoc, updateDoc, serverTimestamp } = await loadFirestore()
      const userRef = doc(db, 'users', user.uid)
      const updateData = {
        ...data,
        updatedAt: serverTimestamp()
      }
      await updateDoc(userRef, updateData)
      setUserProfile(prev => {
        const merged = { ...prev, ...data }
        try {
          localStorage.setItem(`user_profile_cache_${user.uid}`, JSON.stringify(merged))
        } catch {
          // Ignore storage quota errors
        }
        return merged
      })

      let targetGroupId = data.groupId !== undefined ? data.groupId : userProfile?.groupId
      if (!targetGroupId) {
        const freshSnap = await getDoc(userRef).catch(() => null)
        if (freshSnap?.exists()) {
          targetGroupId = freshSnap.data()?.groupId || null
        }
      }
      if (targetGroupId) {
        const memberSync = {}
        if (data.displayName !== undefined) memberSync.displayName = data.displayName
        if (data.photoURL !== undefined) memberSync.photoURL = data.photoURL
        if (data.branch !== undefined) memberSync.branch = data.branch
        if (data.semester !== undefined) memberSync.semester = data.semester
        if (data.rollNumber !== undefined) memberSync.rollNumber = data.rollNumber
        if (Object.keys(memberSync).length > 0) {
          await setDoc(
            doc(db, 'groups', targetGroupId, 'members', user.uid),
            { ...memberSync, updatedAt: serverTimestamp() },
            { merge: true }
          ).catch((err) => {
            console.error('Error syncing updated profile to squad member doc:', err)
          })
        }
      }

      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Join a group using invite code
  const joinGroup = async (inviteCode) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      setError(null)
      const { db, collection, query, where, getDocs, updateDoc, doc, setDoc, arrayUnion, serverTimestamp } = await loadFirestore()
      const groupsRef = collection(db, 'groups')
      const q = query(groupsRef, where('inviteCode', '==', inviteCode))
      const querySnapshot = await getDocs(q)

      if (querySnapshot.empty) {
        return { success: false, error: 'Invalid invite code' }
      }

      const groupDoc = querySnapshot.docs[0]
      const groupId = groupDoc.id
      const groupData = groupDoc.data()

      await updateDoc(doc(db, 'groups', groupId), {
        members: arrayUnion(user.uid),
        updatedAt: serverTimestamp()
      })

      // Write member summary doc for leaderboard
      await setDoc(doc(db, 'groups', groupId, 'members', user.uid), {
        uid: user.uid,
        displayName: userProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Student',
        photoURL: userProfile?.photoURL || user.photoURL || '',
        branch: userProfile?.branch || '',
        semester: userProfile?.semester || '',
        rollNumber: userProfile?.rollNumber || '',
        stats: {
          attended: 0,
          conducted: 0,
          percentage: 100,
          streak: 0,
          longestStreak: 0,
          leavesLeft: 23,
          totalSemesterDays: 93
        },
        updatedAt: serverTimestamp()
      }, { merge: true })

      await updateUserProfile({ groupId })

      return { success: true, group: { id: groupId, ...groupData } }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Create a new group
  const createGroup = async (groupName) => {
    if (!user) return { success: false, error: 'Not authenticated' }

    try {
      setError(null)
      const { db, collection, addDoc, setDoc, doc, serverTimestamp } = await loadFirestore()
      const inviteCode = generateInviteCode()
      const groupData = {
        name: groupName,
        inviteCode,
        ownerId: user.uid,
        members: [user.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }

      const groupRef = await addDoc(collection(db, 'groups'), groupData)

      await setDoc(doc(db, 'groups', groupRef.id, 'members', user.uid), {
        uid: user.uid,
        displayName: userProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Student',
        photoURL: userProfile?.photoURL || user.photoURL || '',
        branch: userProfile?.branch || '',
        semester: userProfile?.semester || '',
        rollNumber: userProfile?.rollNumber || '',
        stats: {
          attended: 0,
          conducted: 0,
          percentage: 100,
          streak: 0,
          longestStreak: 0,
          leavesLeft: 23,
          totalSemesterDays: 93
        },
        updatedAt: serverTimestamp()
      })

      await updateUserProfile({ groupId: groupRef.id })

      return { success: true, group: { id: groupRef.id, ...groupData } }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Leave group
  const leaveGroup = async () => {
    if (!user || !userProfile?.groupId) return { success: false, error: 'Not in a group' }

    try {
      setError(null)
      const { db, doc, updateDoc, deleteDoc, arrayRemove, serverTimestamp } = await loadFirestore()
      const groupId = userProfile.groupId
      const groupRef = doc(db, 'groups', groupId)
      await updateDoc(groupRef, {
        members: arrayRemove(user.uid),
        updatedAt: serverTimestamp()
      })
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'members', user.uid))
      } catch {
        // Ignore if member doc does not exist
      }
      await updateUserProfile({ groupId: null })
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  const updateAuthProfile = async (data) => {
    if (!user) return { success: false, error: 'Not authenticated' }
    try {
      await updateProfile(user, data)
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  const role = user ? getUserRole(user.email) : 'member'
  const isAdmin = role === 'admin'

  const value = {
    user,
    userProfile,
    role,
    isAdmin,
    loading,
    error,
    signUp,
    login,
    loginWithGoogle,
    logout,
    resetPassword,
    updateUserProfile,
    updateProfile: updateAuthProfile,
    joinGroup,
    createGroup,
    leaveGroup,
    refreshProfile: () => user && fetchUserProfile(user)
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}