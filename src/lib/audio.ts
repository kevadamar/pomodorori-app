let audioContext: AudioContext | null = null

const NOTES = [659.25, 880, 1318.51]

export function playCompletionTone() {
  if (typeof window === 'undefined') {
    return
  }

  const AudioContextClass =
    window.AudioContext ||
    (
      window as Window &
        typeof globalThis & {
          webkitAudioContext?: typeof AudioContext
        }
    ).webkitAudioContext

  if (!AudioContextClass) {
    return
  }

  audioContext ??= new AudioContextClass()

  if (audioContext.state === 'suspended') {
    void audioContext.resume()
  }

  const startAt = audioContext.currentTime

  NOTES.forEach((frequency, index) => {
    const oscillator = audioContext!.createOscillator()
    const gain = audioContext!.createGain()
    const noteStart = startAt + index * 0.14

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, noteStart)

    gain.gain.setValueAtTime(0.0001, noteStart)
    gain.gain.exponentialRampToValueAtTime(0.08, noteStart + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.24)

    oscillator.connect(gain)
    gain.connect(audioContext!.destination)

    oscillator.start(noteStart)
    oscillator.stop(noteStart + 0.26)
  })
}
