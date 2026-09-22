import type { Word } from '../types';

let activeAudio: HTMLAudioElement | null = null;

export function playWordAudio(word: Word) {
  if (word.audioUrl) {
    activeAudio?.pause();
    activeAudio = new Audio(word.audioUrl);
    void activeAudio.play().catch(() => undefined);
    return;
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word.arabic);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.72;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }
}
