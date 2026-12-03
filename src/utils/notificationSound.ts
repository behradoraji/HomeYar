import { NotificationSoundTone } from '../types';

let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Autoplay restriction before user interaction is expected
    });
  }
  return sharedAudioCtx;
};

export const playNotificationSound = (tone: NotificationSoundTone = 'chime', forcePlay = false): void => {
  if (tone === 'none' && !forcePlay) return;
  const activeTone = tone === 'none' ? 'chime' : tone;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playNote = (freq: number, startOffset: number, duration: number, peakGain: number, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.03);
  };

  try {
    if (activeTone === 'chime') {
      // Pleasant warm two-note Marimba/Glass chime (C5 -> G5)
      playNote(523.25, 0, 0.24, 0.09, 'sine');
      playNote(783.99, 0.1, 0.36, 0.08, 'triangle');
    } else if (activeTone === 'bell') {
      // Crisp bright bell (A5 -> E6)
      playNote(880, 0, 0.35, 0.08, 'sine');
      playNote(1318.5, 0.04, 0.42, 0.045, 'sine');
    } else {
      // Soft ambient pulse (F4 -> A4)
      playNote(392, 0, 0.28, 0.07, 'sine');
      playNote(493.88, 0.09, 0.32, 0.05, 'sine');
    }
  } catch {
    // Audio playback safely ignored if blocked
  }
};
