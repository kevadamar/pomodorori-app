import { invoke, isTauri } from '@tauri-apps/api/core'

import { MODE_LABELS } from './pomodoro'
import type { NotificationState, TimerMode } from '../types'

const LEGACY_TAURI_TIMES_UP_NOTIFICATION_ID = 424242

interface CompletionNotificationInput {
  completedMode: TimerMode
  nextMode: TimerMode
}

interface ScheduledNotificationInput {
  mode: TimerMode
  nextMode: TimerMode
  endsAt: number
  notificationId: number
}

function getNotificationBody(nextMode: TimerMode) {
  return nextMode === 'focus'
    ? 'Saatnya kembali ke pekerjaan paling pentingmu.'
    : 'Ambil jeda sejenak lalu kembali dengan energi baru.'
}

export function isNativeNotificationRuntime() {
  return isTauri()
}

export async function getCurrentNotificationState(): Promise<NotificationState> {
  if (typeof window === 'undefined') {
    return 'unsupported'
  }

  if (isNativeNotificationRuntime()) {
    const { isPermissionGranted } = await import('@tauri-apps/plugin-notification')
    const granted = await isPermissionGranted()

    return granted ? 'granted' : 'default'
  }

  if (!('Notification' in window)) {
    return 'unsupported'
  }

  return Notification.permission
}

export async function requestNotificationAccess(): Promise<NotificationState> {
  if (typeof window === 'undefined') {
    return 'unsupported'
  }

  if (isNativeNotificationRuntime()) {
    const { requestPermission } = await import('@tauri-apps/plugin-notification')
    const permission = await requestPermission()

    return permission
  }

  if (!('Notification' in window)) {
    return 'unsupported'
  }

  const permission = await Notification.requestPermission()

  return permission
}

export async function sendCompletionNotification({
  completedMode,
  nextMode,
}: CompletionNotificationInput) {
  const title = `${MODE_LABELS[completedMode]} selesai`
  const body = getNotificationBody(nextMode)

  if (typeof window === 'undefined') {
    return
  }

  if (isNativeNotificationRuntime()) {
    await invoke('plugin:notification|notify', {
      options: { title, body, sound: 'Ping' },
    })
    return
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return
  }

  void new Notification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'pulse-focus-session',
  })
}

export async function scheduleCompletionNotification({
  mode,
  nextMode,
  endsAt,
  notificationId,
}: ScheduledNotificationInput) {
  if (!isNativeNotificationRuntime()) {
    return
  }

  const { Schedule, isPermissionGranted } = await import(
    '@tauri-apps/plugin-notification'
  )

  const granted = await isPermissionGranted()

  if (!granted) {
    return
  }

  await invoke('plugin:notification|notify', {
    options: {
      id: notificationId,
      title: `${MODE_LABELS[mode]} selesai`,
      body: getNotificationBody(nextMode),
      sound: 'Ping',
      schedule: Schedule.at(new Date(endsAt)),
    },
  })
}

export function createScheduledNotificationId(endsAt: number) {
  return Math.max(1, Math.floor(endsAt / 1000) % 2_147_483_647)
}

export async function clearScheduledCompletionNotification(notificationId?: number | null) {
  if (!isNativeNotificationRuntime()) {
    return
  }

  const { cancel } = await import('@tauri-apps/plugin-notification')
  const targetIds = [
    notificationId,
    LEGACY_TAURI_TIMES_UP_NOTIFICATION_ID,
  ].filter((value, index, array): value is number => {
    return typeof value === 'number' && array.indexOf(value) === index
  })

  if (targetIds.length === 0) {
    return
  }

  try {
    await cancel(targetIds)
  } catch {
    // Ignore when there is no pending notification to cancel.
  }
}
