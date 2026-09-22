import type { Word } from '../types';

let activeAudio: HTMLAudioElement | null = null;
const quranAudioOrigin = 'https://audio.qurancdn.com/';

export function resolveWordAudioUrl(audioUrl: string) {
  if (/^https?:\/\//i.test(audioUrl)) return audioUrl;
  return new URL(audioUrl.replace(/^\/+/, ''), quranAudioOrigin).toString();
}

function speakWithBrowser(word: Word) {
  if (!('speechSynthesis' in window)) return;
  const speech = window.speechSynthesis;
  speech.cancel();
  const utterance = new SpeechSynthesisUtterance(word.arabic);
  utterance.lang = 'ar-SA';
  utterance.rate = 0.72;
  utterance.pitch = 1;
  const voices = speech.getVoices();
  const arabicVoice = voices.find((voice) => voice.lang.toLowerCase().startsWith('ar'));
  if (arabicVoice) utterance.voice = arabicVoice;

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    speech.removeEventListener('voiceschanged', start);
    speech.resume();
    speech.speak(utterance);
  };

  if (voices.length) start();
  else {
    speech.addEventListener('voiceschanged', start, { once: true });
    window.setTimeout(start, 350);
  }
}

export function playWordAudio(word: Word) {
  activeAudio?.pause();
  activeAudio = null;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();

  if (word.audioUrl) {
    const audio = new Audio(resolveWordAudioUrl(word.audioUrl));
    audio.preload = 'auto';
    activeAudio = audio;
    let fallbackUsed = false;
    const fallback = () => {
      if (fallbackUsed) return;
      fallbackUsed = true;
      if (activeAudio === audio) speakWithBrowser(word);
    };
    audio.addEventListener('error', fallback, { once: true });
    void audio.play().catch(fallback);
    return;
  }
  speakWithBrowser(word);
}
