import type { Word } from '../types';

let activeAudio: HTMLAudioElement | null = null;
const quranAudioOrigin = 'https://audio.qurancdn.com/';

export function resolveWordAudioUrl(audioUrl: string) {
  if (/^https?:\/\//i.test(audioUrl)) return audioUrl;
  return new URL(audioUrl.replace(/^\/+/, ''), quranAudioOrigin).toString();
}

function speakWithBrowser(word: Word) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word.arabic);
  utterance.lang = 'ar-SA';
  utterance.rate = 0.72;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

export function playWordAudio(word: Word) {
  if (word.audioUrl) {
    activeAudio?.pause();
    const audio = new Audio(resolveWordAudioUrl(word.audioUrl));
    activeAudio = audio;
    const fallback = () => {
      if (activeAudio === audio) speakWithBrowser(word);
    };
    audio.addEventListener('error', fallback, { once: true });
    void audio.play().catch(fallback);
    return;
  }
  speakWithBrowser(word);
}
