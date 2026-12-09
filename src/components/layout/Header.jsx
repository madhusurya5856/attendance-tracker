import React, { useState, lazy, Suspense } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useAttendance } from '../../contexts/AttendanceContext'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
const EditProfileModal = lazy(() => import('../profile/EditProfileModal').then(m => ({ default: m.EditProfileModal })))
const RemindersDrawer = lazy(() => import('../reminders/RemindersDrawer').then(m => ({ default: m.RemindersDrawer })))
import { Menu, X, Sun, Moon, Bell, LogOut, Users, Trophy, BookOpen, Settings, ChevronDown, ShieldCheck, Camera } from 'lucide-react'
import { cn, getInitials } from '../../lib/utils'

export function Header() {
  const { user, userProfile, isAdmin, logout } = useAuth()
  const { darkMode, toggleDarkMode } = useTheme()
  const { getOverallStats, unreadAlertCount } = useAttendance()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [editProfileOpen, setEditProfileOpen] = useState(false)

  const stats = getOverallStats()
  const avatarInitials = getInitials(userProfile?.displayName || user?.email || '')

  const navItems = [
    { path: '/', label: 'Dashboard', icon: BookOpen },
    { path: '/history', label: 'Calendar', icon: BookOpen },
    { path: '/timetable', label: 'Timetable', icon: BookOpen },
    { path: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { path: '/group', label: 'Squad', icon: Users }
  ]

  const isActive = (path) => location.pathname === path || (path !== '/' && location.pathname.startsWith(path))

  const handleLogout = async () => {
    await logout()
    setUserMenuOpen(false)
  }

  return (
    <>
      <header className="sticky top-0 z-40 glass border-b border-dark-100 dark:border-dark-800">
        <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
          <div className="flex h-16 items-center justify-between">
            {/* Logo & Desktop Nav */}
            <div className="flex items-center gap-8">
              <Link to="/" className="flex items-center gap-2" aria-label="Attendance Tracker Home">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-500 to-info-500 flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                </div>
                <span className="font-bold text-xl text-dark-900 dark:text-dark-100 hidden sm:block">
                  Attendance Tracker
                </span>
              </Link>

              <div className="hidden md:flex items-center gap-1">
                {navItems.map(item => {
                  const Icon = item.icon
                  const active = isActive(item.path)
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        'flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200',
                        active
                          ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                          : 'text-dark-600 dark:text-dark-400 hover:text-dark-900 dark:hover:text-dark-100 hover:bg-dark-100 dark:hover:bg-dark-800'
                      )}
                      aria-current={active ? 'page' : undefined}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            </div>

            {/* Right side actions */}
            <div className="flex items-center gap-1.5 sm:gap-3">
              {/* Overall Status Badge */}
              {userProfile && (
                <Link to="/" className="hidden sm:block">
                  <Badge variant={stats.status.color === 'gold' ? 'gold' : stats.status.color} dot className="text-xs">
                    {stats.percentage.toFixed(1)}%
                  </Badge>
                </Link>
              )}

              {/* Theme Toggle (Always visible on mobile + desktop right next to Bell) */}
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-xl text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800 transition-colors"
              >
                {darkMode ? <Sun className="w-5 h-5 text-warning-500" /> : <Moon className="w-5 h-5 text-dark-700" />}
              </button>

              {/* Notification Bell with Unread Badge */}
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                className="relative p-2 rounded-xl text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800 transition-colors"
                aria-label={`Reminders and alerts (${unreadAlertCount} unread)`}
              >
                <Bell className="w-5 h-5" />
                {unreadAlertCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                    {unreadAlertCount > 9 ? '9+' : unreadAlertCount}
                  </span>
                )}
              </button>

              {/* Avatar (click opens Edit Profile Modal) + Dropdown Toggle */}
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  className="rounded-full focus:outline-none ring-2 ring-transparent hover:ring-primary-400 transition-all"
                  aria-label={avatarInitials ? `${avatarInitials} — Edit profile and picture` : 'Edit profile and picture'}
                  title="Click to edit profile & photo"
                >
                  <Avatar
                    src={userProfile?.photoURL}
                    name={userProfile?.displayName || user?.email}
                    size="sm"
                    status="online"
                  />
                </button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1 px-2 ml-1 rounded-full bg-dark-100/70 dark:bg-dark-800/70 hover:bg-dark-200/80 dark:hover:bg-dark-700/80"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="true"
                  aria-label={`${userProfile?.displayName || 'User'} account menu`}
                >
                  <span className="max-w-[96px] sm:max-w-[160px] truncate text-xs sm:text-sm font-semibold text-dark-800 dark:text-dark-100">
                    {userProfile?.displayName || 'User'}
                  </span>
                  {isAdmin && (
                    <Badge variant="gold" className="hidden lg:inline-flex text-[10px] px-1.5 py-0">
                      Admin
                    </Badge>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-dark-500 dark:text-dark-400 flex-shrink-0" />
                </Button>

                {userMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setUserMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-full mt-2 w-60 glass-strong rounded-xl shadow-lg border border-dark-100 dark:border-dark-800 py-1 z-50 animate-scale-in">
                      <div className="px-4 py-3 border-b border-dark-100 dark:border-dark-800">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-dark-900 dark:text-dark-100 text-sm truncate">
                            {userProfile?.displayName || 'User'}
                          </p>
                          {isAdmin && (
                            <Badge variant="gold" className="text-[10px]">
                              <ShieldCheck className="w-3 h-3" />
                              Admin
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-dark-500 dark:text-dark-400 truncate">
                          {user?.email}
                        </p>
                        {userProfile?.rollNumber && (
                          <p className="text-xs text-dark-500 dark:text-dark-400 mt-0.5">
                            {userProfile.rollNumber} • {userProfile.branch} • Sem {userProfile.semester}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false)
                          setEditProfileOpen(true)
                        }}
                        className="flex items-center gap-3 w-full px-4 py-2 text-sm text-dark-700 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800"
                      >
                        <Camera className="w-4 h-4" />
                        Edit Profile & Photo
                      </button>

                      <Link
                        to="/profile"
                        className="flex items-center gap-3 px-4 py-2 text-sm text-dark-700 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Settings className="w-4 h-4" />
                        Profile Page
                      </Link>

                      <Link
                        to="/settings"
                        className="flex items-center gap-3 px-4 py-2 text-sm text-dark-700 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Settings className="w-4 h-4" />
                        Settings
                      </Link>

                      <hr className="my-1 border-dark-100 dark:border-dark-800" />

                      <button
                        onClick={handleLogout}
                        className="flex items-center gap-3 w-full px-4 py-2 text-sm text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Mobile Menu Button */}
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-expanded={mobileMenuOpen}
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </Button>
            </div>
          </div>

          {/* Mobile Nav */}
          {mobileMenuOpen && (
            <div className="md:hidden py-4 border-t border-dark-100 dark:border-dark-800 animate-slide-down">
              <div className="flex flex-col gap-1">
                {navItems.map(item => {
                  const Icon = item.icon
                  const active = isActive(item.path)
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-xl text-base font-medium',
                        active
                          ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                          : 'text-dark-600 dark:text-dark-400 hover:text-dark-900 dark:hover:text-dark-100 hover:bg-dark-100 dark:hover:bg-dark-800'
                      )}
                    >
                      <Icon className="w-5 h-5" />
                      {item.label}
                    </Link>
                  )
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    setEditProfileOpen(true)
                  }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-base font-medium text-dark-600 dark:text-dark-400 hover:text-dark-900 dark:hover:text-dark-100 hover:bg-dark-100 dark:hover:bg-dark-800"
                >
                  <Camera className="w-5 h-5" />
                  Edit Profile & Photo
                </button>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl text-base font-medium text-dark-600 dark:text-dark-400 hover:text-dark-900 dark:hover:text-dark-100 hover:bg-dark-100 dark:hover:bg-dark-800"
                >
                  <span className="flex items-center gap-3">
                    {darkMode ? <Sun className="w-5 h-5 text-warning-500" /> : <Moon className="w-5 h-5" />}
                    {darkMode ? 'Light Mode' : 'Dark Mode'}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-dark-100 dark:bg-dark-800 text-dark-700 dark:text-dark-300">
                    {darkMode ? 'Dark On' : 'Light On'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </nav>
      </header>

      {editProfileOpen && (
        <Suspense fallback={null}>
          <EditProfileModal isOpen={editProfileOpen} onClose={() => setEditProfileOpen(false)} />
        </Suspense>
      )}
      {notificationsOpen && (
        <Suspense fallback={null}>
          <RemindersDrawer isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
        </Suspense>
      )}
    </>
  )
}
