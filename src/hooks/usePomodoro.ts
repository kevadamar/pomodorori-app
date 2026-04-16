import { startTransition, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react'

import { playCompletionTone } from '../lib/audio'
import { recordBehaviorEvent } from '../lib/behaviorHistory'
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
  BehaviorEventPayload,
  BehaviorEventType,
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
  const initialSnapshotRef = useRef(state)
  const notificationSyncTokenRef = useRef(0)
  const scheduledNotificationIdRef = useRef<number | null>(null)

  function logBehaviorEvent(
    eventType: BehaviorEventType,
    overrides: Partial<Omit<BehaviorEventPayload, 'eventType'>> = {},
  ) {
    void recordBehaviorEvent({
      eventType,
      occurredAt: overrides.occurredAt ?? Date.now(),
      mode: overrides.mode ?? state.mode,
      intention: overrides.intention ?? state.intention,
      remainingSeconds: overrides.remainingSeconds ?? state.remainingSeconds,
      completedFocusSessions:
        overrides.completedFocusSessions ?? state.completedFocusSessions,
      settings: overrides.settings ?? state.settings,
      metadata: overrides.metadata,
    })
  }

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
    const shouldAutoStartNextSession =
      nextMode === 'focus' ? state.settings.autoStartFocus : state.settings.autoStartBreaks
    const nextCompletedFocusSessions =
      state.mode === 'focus' ? state.completedFocusSessions + 1 : state.completedFocusSessions

    notifySessionCompletion(state.mode, nextMode)
    logBehaviorEvent('session_completed', {
      occurredAt: timestamp,
      remainingSeconds: 0,
      completedFocusSessions: nextCompletedFocusSessions,
      metadata: {
        nextMode,
        sessionLengthSeconds: getSessionSeconds(state.mode, state.settings),
        autoStartedNextSession: shouldAutoStartNextSession,
      },
    })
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
    const initialSnapshot = initialSnapshotRef.current

    void recordBehaviorEvent({
      eventType: 'app_opened',
      occurredAt: Date.now(),
      mode: initialSnapshot.mode,
      intention: initialSnapshot.intention,
      remainingSeconds: initialSnapshot.remainingSeconds,
      completedFocusSessions: initialSnapshot.completedFocusSessions,
      settings: initialSnapshot.settings,
      metadata: {
        isRunning: initialSnapshot.isRunning,
        restoredEndsAt: initialSnapshot.endsAt,
      },
    })
  }, [])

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
  }, [
    notificationState,
    state.completedFocusSessions,
    state.endsAt,
    state.isRunning,
    state.mode,
    state.settings,
  ])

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
    if (state.isRunning) {
      return
    }

    const now = Date.now()

    logBehaviorEvent('session_started', {
      occurredAt: now,
      metadata: {
        plannedEndAt: now + state.remainingSeconds * 1000,
        sessionLengthSeconds: getSessionSeconds(state.mode, state.settings),
      },
    })
    dispatch({ type: 'start', now })
  }

  function pause() {
    if (!state.isRunning || state.endsAt === null) {
      return
    }

    const now = Date.now()

    logBehaviorEvent('session_paused', {
      occurredAt: now,
      metadata: {
        plannedEndAt: state.endsAt,
      },
    })
    dispatch({ type: 'pause', now })
  }

  function reset() {
    logBehaviorEvent('session_reset', {
      metadata: {
        resetToSeconds: getSessionSeconds(state.mode, state.settings),
      },
    })
    dispatch({ type: 'reset' })
  }

  function selectMode(mode: TimerMode) {
    if (mode === state.mode) {
      return
    }

    logBehaviorEvent('mode_selected', {
      mode,
      remainingSeconds: getSessionSeconds(mode, state.settings),
      metadata: {
        previousMode: state.mode,
      },
    })

    startTransition(() => {
      dispatch({ type: 'selectMode', mode })
    })
  }

  function updateSettings(changes: Partial<PomodoroSettings>) {
    const effectiveChanges = Object.fromEntries(
      Object.entries(changes).filter(([key, value]) => {
        return state.settings[key as keyof PomodoroSettings] !== value
      }),
    ) as Partial<PomodoroSettings>

    if (Object.keys(effectiveChanges).length === 0) {
      return
    }

    const nextSettings = {
      ...state.settings,
      ...effectiveChanges,
    }

    logBehaviorEvent('settings_updated', {
      settings: nextSettings,
      metadata: {
        changes: effectiveChanges,
      },
    })

    startTransition(() => {
      dispatch({ type: 'updateSettings', changes: effectiveChanges, now: Date.now() })
    })
  }

  function skip() {
    logBehaviorEvent('session_skipped', {
      metadata: {
        nextMode: state.mode === 'focus' ? 'shortBreak' : 'focus',
      },
    })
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
