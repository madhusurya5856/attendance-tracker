# 🎓 College Attendance Tracker & Friend Leaderboard

A modern, gamified attendance tracking web application built for college students. Track daily attendance, calculate safe bunk limits, compete with friends on leaderboards, and never miss the 75% threshold again!

![Attendance Tracker](https://img.shields.io/badge/React-18.2-blue?logo=react)
![Vite](https://img.shields.io/badge/Vite-5.1-purple?logo=vite)
![Tailwind](https://img.shields.io/badge/Tailwind-3.4-cyan?logo=tailwindcss)
![Firebase](https://img.shields.io/badge/Firebase-10.8-orange?logo=firebase)
![License](https://img.shields.io/badge/License-MIT-green)

## ✨ Features

### 🎯 Core Attendance Tracking
- **Live Percentage Calculation** - Real-time attendance percentage with color-coded status
- **Smart 75% Calculator** - Instantly see how many classes you can safely miss
- **Condonation Recovery** - Know exactly how many classes you need to attend to reach 75%
- **What-If Simulator** - Test scenarios: "What if I skip tomorrow?" or "What if I attend 5 days straight?"

### 📅 Daily Logging & Timetable
- **Weekly Timetable Setup** - Mon-Sat with configurable periods per day (6/7/8)
- **One-Tap Check-in** - Present All Day / Absent All Day / Toggle individual periods
- **Calendar History View** - Edit past dates with visual calendar
- **Semester Archive** - Save stats to history and start fresh each semester

### 🏆 Gamification & Competition
- **Friend Squads** - Create/join groups with 6-digit invite codes
- **Live Leaderboard** - Podium UI with crowns, rankings by attendance %
- **Status Badges** - Dynamic tags: 👑 90s Club, 😎 Chill Zone, ⚔️ Borderline, 🚨 Danger
- **Streak Tracking** - Consecutive full-day attendance streaks
- **Semester Challenges** - 7-Day Streak, Monthly King, No Condonation Squad, 90s Club

### 🎨 Modern UI/UX
- **Dark/Light Mode** - System-aware with manual toggle
- **Mobile-First Responsive** - Works perfectly on phones and laptops
- **Circular Progress Rings** - Beautiful animated attendance visualization
- **Share Cards** - Generate PNG screenshots or copy text for WhatsApp groups
- **Smooth Animations** - Framer-motion style transitions without the bundle size

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn
- Firebase project (free tier works)

### Installation

```bash
# Clone and install
git clone <your-repo>
cd attendance-tracker
npm install

# Copy environment template
cp .env.example .env

# Add your Firebase config to .env
# Get these from Firebase Console > Project Settings > Web App
```

### Firebase Setup

1. **Create a Firebase Project** at [console.firebase.google.com](https://console.firebase.google.com)
2. **Enable Authentication**:
   - Go to Authentication > Sign-in method
   - Enable **Email/Password** and **Google** providers
3. **Create Firestore Database**:
   - Go to Firestore Database > Create database
   - Start in **production mode** (we'll deploy rules)
4. **Get Web App Config**:
   - Project Settings > General > Your Apps > Web App (</>)
   - Copy the config values to `.env`

### Deploy Security Rules

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login and deploy rules
firebase login
firebase deploy --only firestore:rules,firestore:indexes
```

### Run Locally

```bash
# Development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## 📁 Project Structure

```
attendance-tracker/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── layout/
│   │   │   └── Header.jsx          # Navigation, user menu, theme toggle
│   │   └── ui/
│   │       ├── Avatar.jsx          # User avatars with status indicators
│   │       ├── Badge.jsx           # Status badges, rank badges, streak badges
│   │       ├── Button.jsx          # Multiple variants (primary, danger, ghost, etc.)
│   │       ├── Card.jsx            # Card components with hover effects
│   │       ├── Input.jsx           # Form inputs with validation states
│   │       ├── LoadingScreen.jsx   # Skeletons and spinners
│   │       ├── Modal.jsx           # Accessible modals with focus trapping
│   │       ├── ProgressRing.jsx    # Circular progress with status colors
│   │       └── Tabs.jsx            # Tab navigation component
│   ├── contexts/
│   │   ├── AuthContext.jsx         # Firebase auth + user profiles + groups
│   │   ├── AttendanceContext.jsx   # All attendance logic + Firestore sync
│   │   ├── ThemeContext.jsx        # Dark/light mode with system detection
│   │   └── ToastContext.jsx        # Toast notifications
│   ├── lib/
│   │   ├── attendance.js           # Core calculation formulas (75% logic)
│   │   ├── firebase.js             # Firebase initialization
│   │   └── utils.js                # Helper functions (date, formatting, etc.)
│   ├── pages/
│   │   ├── DashboardPage.jsx       # Main overview with quick actions
│   │   ├── SubjectsPage.jsx        # Subject management + per-subject stats
│   │   ├── TimetablePage.jsx       # Weekly timetable grid editor
│   │   ├── LeaderboardPage.jsx     # Squad leaderboard with podium
│   │   ├── GroupPage.jsx           # Squad management (create/join/invite)
│   │   ├── HistoryPage.jsx         # Semester archives + calendar view
│   │   ├── ProfilePage.jsx         # User profile + attendance breakdown
│   │   ├── SettingsPage.jsx        # Theme, notifications, data export
│   │   ├── LoginPage.jsx           # Email/password + Google sign-in
│   │   ├── RegisterPage.jsx        # Account creation
│   │   ├── ForgotPasswordPage.jsx  # Password reset flow
│   │   └── OnboardingPage.jsx      # First-time setup wizard
│   ├── App.jsx                     # Routing + providers
│   ├── main.jsx                    # Entry point
│   └── index.css                   # Tailwind + custom styles
├── firestore.rules                 # Security rules
├── firestore.indexes.json          # Firestore indexes
├── firebase.json                   # Firebase hosting config
├── .env.example                    # Environment template
├── package.json
├── tailwind.config.js
├── vite.config.js
└── README.md
```

## 🔐 Firestore Data Model

```
users/{userId}
├── displayName: string
├── email: string
├── photoURL: string
├── rollNumber: string
├── branch: string
├── semester: string
├── groupId: string (nullable)
├── inviteCode: string (6-digit)
├── createdAt: timestamp
└── updatedAt: timestamp
    ├── subjects/{subjectId}
    │   ├── name: string
    │   ├── color: string (hex)
    │   ├── attended: number
    │   ├── conducted: number
    │   └── createdAt/updatedAt: timestamp
    ├── attendance/{attendanceId}
    │   ├── date: string (YYYY-MM-DD)
    │   ├── subjectId: string
    │   ├── status: 'present' | 'absent' | 'late'
    │   └── timestamp: timestamp
    ├── semesterHistory/{historyId}
    │   ├── name: string
    │   ├── startDate/endDate: string
    │   ├── subjects: array
    │   ├── totalAttended: number
    │   ├── totalConducted: number
    │   ├── percentage: number
    │   └── createdAt: timestamp
    └── settings/timetable
        ├── periodsPerDay: number
        ├── days: string[]
        └── schedule: { "Mon-1": { subjectId, period, day } }

groups/{groupId}
├── name: string
├── inviteCode: string (6-digit)
├── ownerId: string
├── createdAt/updatedAt: timestamp
└── members/{memberUid} (subcollection for membership)
```

## 🧮 Core Formulas

All calculations use the **75% minimum attendance threshold**:

```javascript
// Current percentage
percentage = (attended / conducted) * 100

// Safe bunks (how many classes you can miss)
safeBunks = floor((attended - 0.75 * conducted) / 0.75)

// Recovery classes (to reach 75% if below)
recoveryClasses = ceil((0.75 * conducted - attended) / 0.25)

// What-if simulation
newPercentage = ((attended + futureAttended) / (conducted + futureConducted)) * 100
```

## 🎨 Design System

### Colors
- **Primary** (Green): `#22c55e` - Success, safe zone, primary actions
- **Danger** (Red): `#ef4444` - Condonation risk, destructive actions
- **Warning** (Amber): `#f59e0b` - Borderline, streaks, warnings
- **Info** (Blue): `#3b82f6` - Neutral information, secondary actions
- **Gold** (Gradient): `#fbbf24` → `#f59e0b` - 90s Club, top rankings

### Status Thresholds
| Percentage | Status | Badge | Color |
|------------|--------|-------|-------|
| ≥ 90% | 90s Club / Safe Legend | 👑 | Gold |
| 80-89% | Chill Zone | 😎 | Green |
| 75-79% | Borderline Warrior | ⚔️ | Amber |
| < 75% | Condonation Danger | 🚨 | Red |

## 📱 PWA Support

The app works as a Progressive Web App. To enable:
1. Add `manifest.json` to `public/`
2. Register service worker in `main.jsx`
3. Deploy to Firebase Hosting with HTTPS

## 🔧 Configuration

### Environment Variables
| Variable | Description | Required |
|----------|-------------|----------|
| `VITE_FIREBASE_API_KEY` | Firebase API Key | Yes |
| `VITE_FIREBASE_AUTH_DOMAIN` | Auth domain | Yes |
| `VITE_FIREBASE_PROJECT_ID` | Project ID | Yes |
| `VITE_FIREBASE_STORAGE_BUCKET` | Storage bucket | Yes |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Sender ID | Yes |
| `VITE_FIREBASE_APP_ID` | App ID | Yes |
| `VITE_FIREBASE_MEASUREMENT_ID` | Analytics ID | No |
| `VITE_USE_EMULATORS` | Use local emulators | No |

### Tailwind Customization
Edit `tailwind.config.js` to customize:
- Color palette
- Animations
- Spacing scale
- Typography

## 🚀 Deployment

### Firebase Hosting (Recommended)
```bash
npm run build
firebase deploy --only hosting
```

### Vercel/Netlify
```bash
# Build command: npm run build
# Output directory: dist
# Environment variables: Add all VITE_FIREBASE_* vars
```

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npx", "serve", "-s", "dist", "-l", "3000"]
```

## 📝 Scripts

```bash
npm run dev        # Start dev server
npm run build      # Production build
npm run preview    # Preview production build
npm run lint       # Run ESLint
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push to branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📄 License

MIT License - feel free to use for your college projects!

## 🙏 Acknowledgments

- Built with [React](https://react.dev), [Vite](https://vitejs.dev), [Tailwind CSS](https://tailwindcss.com)
- Backend by [Firebase](https://firebase.google.com)
- Icons by [Lucide](https://lucide.dev)
- Charts by [Recharts](https://recharts.org)

## 💡 Tips for College Students

1. **Set up your timetable first** - Makes daily logging 10x faster
2. **Join a squad** - Peer pressure keeps you accountable!
3. **Check the simulator** before bunking - Know exactly what you can afford
4. **Archive each semester** - Keep history clean and start fresh
5. **Enable daily reminders** - Settings > Notifications > Daily Check-in

---

**Built with ❤️ for college students everywhere. Stay above 75%!** 🎓#   a t t e n d a n c e - t r a c k e r  
 