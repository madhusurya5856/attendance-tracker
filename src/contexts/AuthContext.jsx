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
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  arrayUnion,
  arrayRemove
} from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { generateInviteCode } from '../lib/attendance'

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
        setUserProfile({ ...data, ...updates, role })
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
      }
    } catch (err) {
      console.error('Error fetching user profile:', err)
    }
  }, [])

  // Listen to auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        currentUser.role = getUserRole(currentUser.email)
      }
      setUser(currentUser)
      if (currentUser) {
        await fetchUserProfile(currentUser)
      } else {
        setUserProfile(null)
      }
      setLoading(false)
    })

    return unsubscribe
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

  // Sign in with Google
  const loginWithGoogle = async () => {
    try {
      setError(null)
      await signInWithPopup(auth, googleProvider)
      return { success: true }
    } catch (err) {
      setError(err.message)
      return { success: false, error: err.message }
    }
  }

  // Sign out
  const logout = async () => {
    try {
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
      const userRef = doc(db, 'users', user.uid)
      const updateData = {
        ...data,
        updatedAt: serverTimestamp()
      }
      await updateDoc(userRef, updateData)
      setUserProfile(prev => ({ ...prev, ...updateData }))

      const targetGroupId = data.groupId !== undefined ? data.groupId : userProfile?.groupId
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
          ).catch(() => {})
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
      const groupId = userProfile.groupId
      const groupRef = doc(db, 'groups', groupId)
      await updateDoc(groupRef, {
        members: arrayRemove(user.uid),
        updatedAt: serverTimestamp()
      })
      try {
        const { deleteDoc } = await import('firebase/firestore')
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