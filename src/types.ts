export type TimerMode = 'focus' | 'shortBreak' | 'longBreak'

export interface PomodoroSettings {
  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  longBreakInterval: number
  autoStartBreaks: boolean
  autoStartFocus: boolean
  soundEnabled: boolean
  dailyFocusGoal: number
}

export interface DailyStats {
  dateKey: string
  focusSessions: number
  breakSessions: number
  focusMinutes: number
  completedCycles: number
}

export type StatsStore = Record<string, DailyStats>

export interface PomodoroSnapshot {
  mode: TimerMode
  remainingSeconds: number
  isRunning: boolean
  endsAt: number | null
  completedFocusSessions: number
  settings: PomodoroSettings
  stats: StatsStore
  intention: string
}

export interface PomodoroPreset {
  id: string
  name: string
  tagline: string
  values: Pick<
    PomodoroSettings,
    | 'focusMinutes'
    | 'shortBreakMinutes'
    | 'longBreakMinutes'
    | 'longBreakInterval'
    | 'dailyFocusGoal'
  >
}

export type NotificationState = NotificationPermission | 'unsupported'
