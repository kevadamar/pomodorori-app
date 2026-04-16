import { invoke, isTauri } from '@tauri-apps/api/core'

import type { BehaviorEventPayload, BehaviorEventRecord } from '../types'

let didReportStorageFailure = false

export async function recordBehaviorEvent(payload: BehaviorEventPayload) {
  if (!isTauri()) {
    return
  }

  try {
    await invoke('record_behavior_event', { payload })
  } catch (error) {
    if (!didReportStorageFailure) {
      didReportStorageFailure = true
      console.error('Failed to record behavior event', error)
    }
  }
}

export async function listBehaviorEvents(limit = 100): Promise<BehaviorEventRecord[]> {
  if (!isTauri()) {
    return []
  }

  return invoke<BehaviorEventRecord[]>('list_behavior_events', { limit })
}