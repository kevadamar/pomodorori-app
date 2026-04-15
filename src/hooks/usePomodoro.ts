import { startTransition, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react'

import { playCompletionTone } from '../lib/audio'
import {
  clearScheduledCompletionNotification,
  createScheduledNotificationId,
  getCurrentNotificationState,
  isNativeNotificationRuntime,
  requestNotificationAccess,
  scheduleCompletionNotification,
  sendCompletionNotification,
} from '../lib/notifications'
import {
  DEFAULT_SNAPSHOT,
  MODE_LABELS,
  completeActiveSession,
  getNextModeAfterCompletion,
  getSessionSeconds,
  resolveRestoredSnapshot,
  sanitizeSettings,
  skipToNextSession,
} from '../lib/pomodoro'
import type {
  NotificationState,
  PomodoroSettings,
  PomodoroSnapshot,
  TimerMode,
} from '../types'

const STORAGE_KEY = 'pulse-focus-studio/v1'

type PomodoroAction =
  | { type: 'start'; now: number }
  | { type: 'pause'; now: number }
  | { type: 'sync'; now: number }
  | { type: 'reset' }
  | { type: 'selectMode'; mode: TimerMode }
  | { type: 'updateSettings'; changes: Partial<PomodoroSettings>; now: number }
  | { type: 'complete'; now: number }
  | { type: 'skip' }
  | { type: 'setIntention'; value: string }

function getNotificationState(): NotificationState {
  if (typeof window === 'undefined') {
    return 'unsupported'
  }

  if (isNativeNotificationRuntime()) {
    return 'default'
  }

  if (!('Notification' in window)) {
    return 'unsupported'
  }

  return Notification.permission
}

function loadSnapshot() {
  if (typeof window === 'undefined') {
    return DEFAULT_SNAPSHOT
  }

  try {
    const rawValue = window.localStorage.getItem(STORAGE_KEY)

    if (!rawValue) {
      return DEFAULT_SNAPSHOT
    }

    return resolveRestoredSnapshot(JSON.parse(rawValue))
  } catch {
    return DEFAULT_SNAPSHOT
  }
}

function reducer(state: PomodoroSnapshot, action: PomodoroAction): PomodoroSnapshot {
  switch (action.type) {
    case 'start': {
      if (state.isRunning) {
        return state
      }

      return {
        ...state,
        isRunning: true,
        endsAt: action.now + state.remainingSeconds * 1000,
      }
    }

    case 'pause': {
      if (!state.isRunning || state.endsAt === null) {
        return state
      }

      return {
        ...state,
        isRunning: false,
        endsAt: null,
        remainingSeconds: Math.max(1, Math.ceil((state.endsAt - action.now) / 1000)),
      }
    }

    case 'sync': {
      if (!state.isRunning || state.endsAt === null) {
        return state
      }

      return {
        ...state,
        remainingSeconds: Math.max(0, Math.ceil((state.endsAt - action.now) / 1000)),
      }
    }

    case 'reset':
      return {
        ...state,
        isRunning: false,
        endsAt: null,
        remainingSeconds: getSessionSeconds(state.mode, state.settings),
      }

    case 'selectMode':
      return {
        ...state,
        mode: action.mode,
        isRunning: false,
        endsAt: null,
        remainingSeconds: getSessionSeconds(action.mode, state.settings),
      }

    case 'updateSettings': {
      const settings = sanitizeSettings({
        ...state.settings,
        ...action.changes,
      })
      const currentModeDuration = getSessionSeconds(state.mode, settings)

      if (state.isRunning && state.endsAt !== null) {
        const remainingSeconds = Math.min(
          Math.max(1, Math.ceil((state.endsAt - action.now) / 1000)),
          currentModeDuration,
        )

        return {
          ...state,
          settings,
          remainingSeconds,
          endsAt: action.now + remainingSeconds * 1000,
        }
      }

      return {
        ...state,
        settings,
        remainingSeconds: currentModeDuration,
        endsAt: null,
      }
    }

    case 'complete':
      return completeActiveSession(state, action.now)

    case 'skip':
      return skipToNextSession(state)

    case 'setIntention':
      return {
        ...state,
        intention: action.value.slice(0, 120),
      }

    default:
      return state
  }
}

export function usePomodoro() {
  const [state, dispatch] = useReducer(reducer, undefined, loadSnapshot)
  const [notificationState, setNotificationState] = useState<NotificationState>(getNotificationState)
  const completionLockRef = useRef(false)
  const notificationSyncTokenRef = useRef(0)
  const scheduledNotificationIdRef = useRef<number | null>(null)

  const notifySessionCompletion = useEffectEvent(
    (completedMode: TimerMode, nextMode: TimerMode) => {
      if (state.settings.soundEnabled) {
        playCompletionTone()
      }

      if ('vibrate' in navigator) {
        navigator.vibrate([120, 60, 120])
      }
      
      const shouldSendImmediateNotification =
        notificationState === 'granted'

      if (shouldSendImmediateNotification) {
        void sendCompletionNotification({
          completedMode,
          nextMode,
        })
      }
    },
  )

  const handleCompletion = useEffectEvent((timestamp: number) => {
    completionLockRef.current = true
    const nextMode = getNextModeAfterCompletion(
      state.mode,
      state.completedFocusSessions,
      state.settings,
    )

    notifySessionCompletion(state.mode, nextMode)
    dispatch({ type: 'complete', now: timestamp })

    window.setTimeout(() => {
      completionLockRef.current = false
    }, 0)
  })

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  useEffect(() => {
    void getCurrentNotificationState().then((permission) => {
      setNotificationState(permission)
    })
  }, [])

  useEffect(() => {
    if (!state.isRunning || state.endsAt === null) {
      completionLockRef.current = false
      return
    }

    const endsAt = state.endsAt
    const intervalId = window.setInterval(() => {
      const now = Date.now()

      if (completionLockRef.current) {
        return
      }

      if (now >= endsAt) {
        handleCompletion(now)
        return
      }

      dispatch({ type: 'sync', now })
    }, 250)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [state.endsAt, state.isRunning])

  useEffect(() => {
    if (!isNativeNotificationRuntime()) {
      return
    }

    notificationSyncTokenRef.current += 1
    const syncToken = notificationSyncTokenRef.current
    const previousNotificationId = scheduledNotificationIdRef.current

    void (async () => {
      await clearScheduledCompletionNotification(previousNotificationId)

      if (notificationSyncTokenRef.current !== syncToken) {
        return
      }

      if (!state.isRunning || state.endsAt === null || notificationState !== 'granted') {
        scheduledNotificationIdRef.current = null
        return
      }

      const nextNotificationId = createScheduledNotificationId(state.endsAt)
      const nextMode = getNextModeAfterCompletion(
        state.mode,
        state.completedFocusSessions,
        state.settings,
      )

      await scheduleCompletionNotification({
        mode: state.mode,
        nextMode,
        endsAt: state.endsAt,
        notificationId: nextNotificationId,
      })

      scheduledNotificationIdRef.current = nextNotificationId
    })()

    return () => {
      notificationSyncTokenRef.current += 1
    }
  }, [notificationState, state.endsAt, state.isRunning, state.mode])

  useEffect(() => {
    if (typeof document === 'undefined') {
      return
    }

    document.title = `${formatDocumentTime(state.remainingSeconds)} • ${MODE_LABELS[state.mode]}`
  }, [state.mode, state.remainingSeconds])

  async function requestNotifications() {
    const permission = await requestNotificationAccess()
    setNotificationState(permission)

    return permission
  }

  function start() {
    dispatch({ type: 'start', now: Date.now() })
  }

  function pause() {
    dispatch({ type: 'pause', now: Date.now() })
  }

  function reset() {
    dispatch({ type: 'reset' })
  }

  function selectMode(mode: TimerMode) {
    startTransition(() => {
      dispatch({ type: 'selectMode', mode })
    })
  }

  function updateSettings(changes: Partial<PomodoroSettings>) {
    startTransition(() => {
      dispatch({ type: 'updateSettings', changes, now: Date.now() })
    })
  }

  function skip() {
    dispatch({ type: 'skip' })
  }

  function setIntention(value: string) {
    dispatch({ type: 'setIntention', value })
  }

  const totalSeconds = getSessionSeconds(state.mode, state.settings)
  const progress = 1 - state.remainingSeconds / totalSeconds

  return {
    ...state,
    progress: Number.isFinite(progress) ? Math.max(0, Math.min(progress, 1)) : 0,
    totalSeconds,
    notificationState,
    requestNotifications,
    start,
    pause,
    reset,
    selectMode,
    updateSettings,
    skip,
    setIntention,
  }
}

function formatDocumentTime(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds)
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
