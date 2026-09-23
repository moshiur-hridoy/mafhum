let audioContext: AudioContext | null = null;
const soundPreferenceKey = 'mafhum-sound-effects-enabled';

export function getSoundEffectsEnabled() {
  if (typeof window === 'undefined') return true;
  try { return window.localStorage.getItem(soundPreferenceKey) !== 'false'; }
  catch { return true; }
}

export function setSoundEffectsEnabled(enabled: boolean) {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(soundPreferenceKey, String(enabled)); }
  catch { /* Sound can still be toggled for the current session if storage is unavailable. */ }
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  audioContext ||= new AudioContext();
  if (audioContext.state === 'suspended') void audioContext.resume();
  return audioContext;
}

function tone(frequency: number, duration: number, delay = 0, type: OscillatorType = 'sine', volume = 0.035) {
  if (!getSoundEffectsEnabled()) return;
  const context = getAudioContext();
  if (!context) return;

  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export function playClickSound() {
  tone(520, 0.055, 0, 'sine', 0.022);
}

export function playCorrectSound() {
  tone(523.25, 0.14, 0, 'triangle', 0.035);
  tone(659.25, 0.16, 0.07, 'triangle', 0.04);
  tone(783.99, 0.2, 0.14, 'triangle', 0.045);
}

export function playIncorrectSound() {
  tone(220, 0.12, 0, 'sine', 0.028);
  tone(174.61, 0.16, 0.08, 'sine', 0.024);
}
