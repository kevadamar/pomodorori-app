import type { CSSProperties } from 'react'

import './App.css'

import { useInstallPrompt } from './hooks/useInstallPrompt'
import { usePomodoro } from './hooks/usePomodoro'
import { isNativeNotificationRuntime } from './lib/notifications'
import {
  MODE_LABELS,
  POMODORO_PRESETS,
  formatMinutes,
  formatTime,
  getStreakDays,
  getTodayStats,
} from './lib/pomodoro'
import type { PomodoroPreset, TimerMode } from './types'

function SliderField({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  suffix: string
  onChange: (value: number) => void
}) {
  return (
    <label className="slider-field">
      <div className="slider-field__header">
        <span>{label}</span>
        <strong>
          {value} {suffix}
        </strong>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="toggle-field">
      <strong>{label}</strong>
      <span className="toggle-field__switch">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span aria-hidden="true" />
      </span>
    </label>
  )
}

function App() {
  const {
    mode,
    isRunning,
    remainingSeconds,
    progress,
    settings,
    completedFocusSessions,
    stats,
    intention,
    notificationState,
    requestNotifications,
    start,
    pause,
    reset,
    selectMode,
    updateSettings,
    skip,
    setIntention,
  } = usePomodoro()
  const { canInstall, isInstalled, promptToInstall } = useInstallPrompt()
  const isNativeShell = isNativeNotificationRuntime()

  const todayStats = getTodayStats(stats)
  const streakDays = getStreakDays(stats)
  const nextMode =
    mode === 'focus'
      ? (completedFocusSessions + 1) % settings.longBreakInterval === 0
        ? 'longBreak'
        : 'shortBreak'
      : 'focus'
  const goalProgress = Math.min(todayStats.focusSessions / settings.dailyFocusGoal, 1)
  const rawCycleProgress = completedFocusSessions % settings.longBreakInterval
  const cycleProgress =
    mode === 'longBreak' && rawCycleProgress === 0 && completedFocusSessions > 0
      ? settings.longBreakInterval
      : rawCycleProgress
  const activeCycleStep =
    mode === 'focus'
      ? Math.min(cycleProgress + 1, settings.longBreakInterval)
      : Math.max(cycleProgress, 1)

  const ringStyle = {
    '--progress': `${progress}`,
  } as CSSProperties

  function applyPreset(values: PomodoroPreset['values']) {
    updateSettings(values)
  }

  return (
    <div className={`app-shell mode-${mode}`}>
      {isNativeShell && <div className="titlebar" />}

      <div className="app-body">
        {/* ── Left sidebar ── */}
        <nav className="sidebar-nav">
          <span className="nav-section-label">Timer</span>
          {(['focus', 'shortBreak', 'longBreak'] as TimerMode[]).map((m) => (
            <button
              key={m}
              className={`nav-item ${m === mode ? 'is-active' : ''}`}
              onClick={() => selectMode(m)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {m === 'focus' && <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>}
                {m === 'shortBreak' && <><path d="M17 8h1a4 4 0 010 8h-1" /><path d="M3 8h14v9a4 4 0 01-4 4H7a4 4 0 01-4-4V8z" /></>}
                {m === 'longBreak' && <><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" /></>}
              </svg>
              {MODE_LABELS[m]}
            </button>
          ))}

          <span className="nav-section-label" style={{ marginTop: 16 }}>Preset</span>
          {POMODORO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className="nav-item"
              onClick={() => applyPreset(preset.values)}
            >
              {preset.name}
              <span className="nav-badge">{preset.values.focusMinutes}m</span>
            </button>
          ))}

          <div className="nav-spacer" />

          {!isNativeShell && canInstall && (
            <button className="nav-item" onClick={() => void promptToInstall()}>
              Install App
            </button>
          )}
          {!isNativeShell && isInstalled && (
            <span className="nav-item" style={{ opacity: 0.5, cursor: 'default' }}>Terpasang</span>
          )}
        </nav>

        {/* ── Center: Timer ── */}
        <main className="main-content">
          <div className="mode-tabs" role="tablist" aria-label="Mode sesi">
            {(['focus', 'shortBreak', 'longBreak'] as TimerMode[]).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={m === mode}
                className={m === mode ? 'is-active' : ''}
                onClick={() => selectMode(m)}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

          <div className="timer-ring-wrapper" style={ringStyle}>
            <svg className="timer-ring-bg" viewBox="0 0 260 260">
              <circle />
            </svg>
            <svg className="timer-ring-progress" viewBox="0 0 260 260">
              <circle />
            </svg>
            <div className="timer-center">
              <span className="timer-mode-label">{MODE_LABELS[mode]}</span>
              <span className="timer-digits">{formatTime(remainingSeconds)}</span>
              <span className="timer-subtitle">
                Berikutnya: {MODE_LABELS[nextMode]}
              </span>
            </div>
          </div>

          <div className="timer-controls">
            <button className="btn-primary" onClick={isRunning ? pause : start}>
              {isRunning ? 'Jeda' : 'Mulai'}
            </button>
            <button className="btn-ghost" onClick={reset}>Reset</button>
            <button className="btn-ghost" onClick={skip}>Lewati</button>
          </div>

          <div className="intention-row">
            <span className="intention-label">Fokus:</span>
            <input
              type="text"
              placeholder="Apa yang ingin kamu selesaikan?"
              value={intention}
              onChange={(event) => setIntention(event.target.value)}
            />
          </div>

          <div className="cycle-row">
            {Array.from({ length: settings.longBreakInterval }, (_, i) => {
              const step = i + 1
              const isComplete = step <= cycleProgress
              const isActive = step === activeCycleStep && mode !== 'longBreak'
              return (
                <div
                  key={step}
                  className={[
                    'cycle-dot',
                    isComplete ? 'is-complete' : '',
                    isActive ? 'is-active' : '',
                  ].filter(Boolean).join(' ')}
                />
              )
            })}
            <span className="cycle-label">
              {cycleProgress}/{settings.longBreakInterval} sesi
            </span>
          </div>
        </main>

        {/* ── Right panel ── */}
        <aside className="panel-right">
          <div className="panel-section">
            <span className="panel-section-title">Hari Ini</span>
            <div className="stat-grid">
              <article className="stat-tile">
                <span>Fokus</span>
                <strong>{todayStats.focusSessions}</strong>
              </article>
              <article className="stat-tile">
                <span>Waktu</span>
                <strong>{formatMinutes(todayStats.focusMinutes)}</strong>
              </article>
              <article className="stat-tile">
                <span>Streak</span>
                <strong>{streakDays}d</strong>
              </article>
              <article className="stat-tile">
                <span>Cycle</span>
                <strong>{todayStats.completedCycles}</strong>
              </article>
            </div>

            <div className="goal-meter">
              <div className="goal-meter__header">
                <span>Target harian</span>
                <strong>{todayStats.focusSessions}/{settings.dailyFocusGoal}</strong>
              </div>
              <div className="goal-meter__track" aria-hidden="true">
                <span style={{ width: `${goalProgress * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="panel-section">
            <span className="panel-section-title">Durasi</span>
            <div className="settings-list">
              <SliderField
                label="Fokus"
                value={settings.focusMinutes}
                min={10} max={90} suffix="m"
                onChange={(v) => updateSettings({ focusMinutes: v })}
              />
              <SliderField
                label="Rehat singkat"
                value={settings.shortBreakMinutes}
                min={3} max={20} suffix="m"
                onChange={(v) => updateSettings({ shortBreakMinutes: v })}
              />
              <SliderField
                label="Rehat panjang"
                value={settings.longBreakMinutes}
                min={10} max={45} suffix="m"
                onChange={(v) => updateSettings({ longBreakMinutes: v })}
              />
              <SliderField
                label="Interval"
                value={settings.longBreakInterval}
                min={2} max={6} suffix="sesi"
                onChange={(v) => updateSettings({ longBreakInterval: v })}
              />
              <SliderField
                label="Target harian"
                value={settings.dailyFocusGoal}
                min={2} max={12} suffix="sesi"
                onChange={(v) => updateSettings({ dailyFocusGoal: v })}
              />
            </div>
          </div>

          <div className="panel-section">
            <span className="panel-section-title">Automasi</span>
            <div className="toggle-list">
              <ToggleField
                label="Auto-start break"
                checked={settings.autoStartBreaks}
                onChange={(v) => updateSettings({ autoStartBreaks: v })}
              />
              <ToggleField
                label="Auto-start fokus"
                checked={settings.autoStartFocus}
                onChange={(v) => updateSettings({ autoStartFocus: v })}
              />
              <ToggleField
                label="Nada selesai"
                checked={settings.soundEnabled}
                onChange={(v) => updateSettings({ soundEnabled: v })}
              />
            </div>
          </div>

          <div className="panel-section">
            <div className="notification-row">
              <div>
                <strong>Notifikasi</strong>
                <p>
                  <span className="notification-state">{notificationState}</span>
                </p>
              </div>
              <button
                className="btn-sm"
                onClick={() => void requestNotifications()}
                disabled={notificationState === 'unsupported' || notificationState === 'granted'}
              >
                {notificationState === 'granted' ? 'Aktif' : 'Aktifkan'}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

export default App
