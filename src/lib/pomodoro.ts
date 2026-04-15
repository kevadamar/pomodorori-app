import type {
  DailyStats,
  PomodoroPreset,
  PomodoroSettings,
  PomodoroSnapshot,
  StatsStore,
  TimerMode,
} from '../types'

const STORAGE_RETENTION_DAYS = 90

const MODE_MINUTES_KEY: Record<
  TimerMode,
  'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'
> = {
  focus: 'focusMinutes',
  shortBreak: 'shortBreakMinutes',
  longBreak: 'longBreakMinutes',
}

export const MODE_LABELS: Record<TimerMode, string> = {
  focus: 'Fokus',
  shortBreak: 'Rehat Singkat',
  longBreak: 'Rehat Panjang',
}

export const DEFAULT_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
  soundEnabled: true,
  dailyFocusGoal: 6,
}

export const POMODORO_PRESETS: PomodoroPreset[] = [
  {
    id: 'classic',
    name: 'Classic Flow',
    tagline: '25 fokus / 5 rehat / 15 reset',
    values: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakInterval: 4,
      dailyFocusGoal: 6,
    },
  },
  {
    id: 'deep',
    name: 'Deep Work',
    tagline: '50 fokus / 10 rehat untuk blok kerja panjang',
    values: {
      focusMinutes: 50,
      shortBreakMinutes: 10,
      longBreakMinutes: 20,
      longBreakInterval: 3,
      dailyFocusGoal: 4,
    },
  },
  {
    id: 'sprint',
    name: 'Sprint',
    tagline: '15 fokus / 3 rehat untuk quick wins',
    values: {
      focusMinutes: 15,
      shortBreakMinutes: 3,
      longBreakMinutes: 10,
      longBreakInterval: 4,
      dailyFocusGoal: 8,
    },
  },
]

export const DEFAULT_SNAPSHOT: PomodoroSnapshot = {
  mode: 'focus',
  remainingSeconds: DEFAULT_SETTINGS.focusMinutes * 60,
  isRunning: false,
  endsAt: null,
  completedFocusSessions: 0,
  settings: DEFAULT_SETTINGS,
  stats: {},
  intention: '',
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function formatTime(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds)
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatMinutes(totalMinutes: number) {
  if (totalMinutes >= 60) {
    const hours = totalMinutes / 60
    return `${hours.toFixed(hours % 1 === 0 ? 0 : 1)} jam`
  }

  return `${totalMinutes} menit`
}

export function getTodayKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function createDailyStats(dateKey: string): DailyStats {
  return {
    dateKey,
    focusSessions: 0,
    breakSessions: 0,
    focusMinutes: 0,
    completedCycles: 0,
  }
}

function sanitizeStats(stats: unknown): StatsStore {
  if (!stats || typeof stats !== 'object') {
    return {}
  }

  return Object.entries(stats as Record<string, DailyStats>).reduce<StatsStore>(
    (accumulator, [dateKey, value]) => {
      accumulator[dateKey] = {
        dateKey,
        focusSessions: clamp(Number(value?.focusSessions) || 0, 0, 999),
        breakSessions: clamp(Number(value?.breakSessions) || 0, 0, 999),
        focusMinutes: clamp(Number(value?.focusMinutes) || 0, 0, 99_999),
        completedCycles: clamp(Number(value?.completedCycles) || 0, 0, 999),
      }

      return accumulator
    },
    {},
  )
}

export function sanitizeSettings(
  settings: Partial<PomodoroSettings> | PomodoroSettings,
): PomodoroSettings {
  return {
    focusMinutes: clamp(Number(settings.focusMinutes) || DEFAULT_SETTINGS.focusMinutes, 10, 90),
    shortBreakMinutes: clamp(
      Number(settings.shortBreakMinutes) || DEFAULT_SETTINGS.shortBreakMinutes,
      3,
      20,
    ),
    longBreakMinutes: clamp(
      Number(settings.longBreakMinutes) || DEFAULT_SETTINGS.longBreakMinutes,
      10,
      45,
    ),
    longBreakInterval: clamp(
      Number(settings.longBreakInterval) || DEFAULT_SETTINGS.longBreakInterval,
      2,
      6,
    ),
    autoStartBreaks: settings.autoStartBreaks ?? DEFAULT_SETTINGS.autoStartBreaks,
    autoStartFocus: settings.autoStartFocus ?? DEFAULT_SETTINGS.autoStartFocus,
    soundEnabled: settings.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
    dailyFocusGoal: clamp(Number(settings.dailyFocusGoal) || DEFAULT_SETTINGS.dailyFocusGoal, 2, 12),
  }
}

export function getSessionSeconds(mode: TimerMode, settings: PomodoroSettings) {
  return settings[MODE_MINUTES_KEY[mode]] * 60
}

export function getTodayStats(stats: StatsStore, dateKey = getTodayKey()) {
  return stats[dateKey] ?? createDailyStats(dateKey)
}

export function getStreakDays(stats: StatsStore, startDate = new Date()) {
  let streak = 0
  const cursor = new Date(startDate)

  while (true) {
    const key = getTodayKey(cursor)
    const dayStats = stats[key]

    if (!dayStats || dayStats.focusSessions === 0) {
      break
    }

    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  return streak
}

function pruneStats(stats: StatsStore, retentionDays = STORAGE_RETENTION_DAYS) {
  const now = new Date()
  const nextStore: StatsStore = {}

  Object.entries(stats).forEach(([dateKey, value]) => {
    const parsedDate = new Date(`${dateKey}T00:00:00`)
    const ageInDays = Math.floor((now.getTime() - parsedDate.getTime()) / 86_400_000)

    if (!Number.isNaN(ageInDays) && ageInDays <= retentionDays) {
      nextStore[dateKey] = value
    }
  })

  return nextStore
}

export function getNextModeAfterCompletion(
  mode: TimerMode,
  completedFocusSessions: number,
  settings: PomodoroSettings,
) {
  if (mode === 'focus') {
    const nextCompleted = completedFocusSessions + 1

    return nextCompleted % settings.longBreakInterval === 0 ? 'longBreak' : 'shortBreak'
  }

  return 'focus'
}

export function completeActiveSession(
  state: PomodoroSnapshot,
  now = Date.now(),
): PomodoroSnapshot {
  const nextMode = getNextModeAfterCompletion(
    state.mode,
    state.completedFocusSessions,
    state.settings,
  )
  const nextStats = { ...state.stats }
  const todayKey = getTodayKey(new Date(now))
  const todayStats = { ...getTodayStats(nextStats, todayKey) }
  const completedFocusSessions =
    state.mode === 'focus' ? state.completedFocusSessions + 1 : state.completedFocusSessions

  if (state.mode === 'focus') {
    todayStats.focusSessions += 1
    todayStats.focusMinutes += state.settings.focusMinutes

    if (completedFocusSessions % state.settings.longBreakInterval === 0) {
      todayStats.completedCycles += 1
    }
  } else {
    todayStats.breakSessions += 1
  }

  nextStats[todayKey] = todayStats

  const remainingSeconds = getSessionSeconds(nextMode, state.settings)
  const shouldAutoStart =
    nextMode === 'focus' ? state.settings.autoStartFocus : state.settings.autoStartBreaks

  return {
    ...state,
    mode: nextMode,
    remainingSeconds,
    isRunning: shouldAutoStart,
    endsAt: shouldAutoStart ? now + remainingSeconds * 1000 : null,
    completedFocusSessions,
    stats: pruneStats(nextStats),
  }
}

export function skipToNextSession(state: PomodoroSnapshot): PomodoroSnapshot {
  const nextMode = state.mode === 'focus' ? 'shortBreak' : 'focus'

  return {
    ...state,
    mode: nextMode,
    remainingSeconds: getSessionSeconds(nextMode, state.settings),
    isRunning: false,
    endsAt: null,
  }
}

export function resolveRestoredSnapshot(rawSnapshot: unknown, now = Date.now()) {
  if (!rawSnapshot || typeof rawSnapshot !== 'object') {
    return DEFAULT_SNAPSHOT
  }

  const snapshot = rawSnapshot as Partial<PomodoroSnapshot>
  const settings = sanitizeSettings(snapshot.settings ?? DEFAULT_SETTINGS)
  const mode = snapshot.mode === 'shortBreak' || snapshot.mode === 'longBreak' ? snapshot.mode : 'focus'
  const remainingSeconds = clamp(
    Number(snapshot.remainingSeconds) || getSessionSeconds(mode, settings),
    1,
    getSessionSeconds(mode, settings),
  )
  const baseState: PomodoroSnapshot = {
    mode,
    remainingSeconds,
    isRunning: Boolean(snapshot.isRunning),
    endsAt: typeof snapshot.endsAt === 'number' ? snapshot.endsAt : null,
    completedFocusSessions: clamp(Number(snapshot.completedFocusSessions) || 0, 0, 999),
    settings,
    stats: pruneStats(sanitizeStats(snapshot.stats)),
    intention: typeof snapshot.intention === 'string' ? snapshot.intention.slice(0, 120) : '',
  }

  if (!baseState.isRunning || baseState.endsAt === null) {
    return {
      ...baseState,
      isRunning: false,
      endsAt: null,
      remainingSeconds: clamp(
        baseState.remainingSeconds,
        1,
        getSessionSeconds(baseState.mode, baseState.settings),
      ),
    }
  }

  const refreshedSeconds = Math.max(0, Math.ceil((baseState.endsAt - now) / 1000))

  if (refreshedSeconds > 0) {
    return {
      ...baseState,
      remainingSeconds: refreshedSeconds,
    }
  }

  return completeActiveSession(
    {
      ...baseState,
      remainingSeconds: 0,
      endsAt: now,
    },
    now,
  )
}
