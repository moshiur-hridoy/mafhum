import { useEffect, useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Heart, Info, Lock, RefreshCw, Settings, Sparkles, Trophy, UserRound, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { useAppDispatch, useAppSelector } from './hooks';
import { answerQuestion, completeLesson, hydrateProgress, recordLessonAttempt, replaceProgress, restoreHearts, setLearningGoal, store } from './store';
import { lessons as localLessons } from './data/course';
import { loadLessons } from './lib/curriculum';
import { getDueReviewItems, getLearnedWordCount } from './lib/review';
import { loadRemoteProgress } from './lib/progressSync';
import { syncProgress } from './lib/progressSync';
import { getSoundEffectsEnabled, playClickSound, playCorrectSound, playIncorrectSound, setSoundEffectsEnabled as persistSoundEffectsEnabled } from './lib/sound';
import { playWordAudio } from './lib/audio';
import { supabase } from './lib/supabase';
import { getMeaningOptions } from './lib/exercises';
import type { LearningGoal, Lesson, Word } from './types';

type View = 'home' | 'practice' | 'sentence' | 'exam' | 'complete' | 'review' | 'review-complete' | 'settings' | 'about' | 'help';
type Feedback = { correct: boolean; answer: string } | null;
type ExerciseType = 'meaning' | 'arabic' | 'transliteration';

const exerciseTypeFor = (index: number, wordsPerLesson = 5): ExerciseType => {
  const round = Math.floor(index / Math.max(wordsPerLesson, 1));
  return round === 1 ? 'arabic' : round >= 2 ? 'transliteration' : 'meaning';
};

const normalizeArabic = (value: string) => value.normalize('NFD').replace(/[\u0640\u064B-\u065F\u0670]/g, '');

function highlightArabicTarget(ayah: string, target: string) {
  const normalizedTarget = normalizeArabic(target);
  if (!normalizedTarget) return ayah;

  return ayah.split(/(\s+)/u).map((token, index) => (
    token.trim() && normalizeArabic(token).includes(normalizedTarget)
      ? <span key={index} className="context-word-highlight">{token}</span>
      : token
  ));
}

function ContextTranslations({ context }: { context: NonNullable<Word['context']> }) {
  return <div className="context-translations">
    <p className="context-translation-primary">{context.translationBn}</p>
    <p className="context-translation-secondary" lang="en">{context.translationEn}</p>
  </div>;
}

const expandedPracticeLesson = (lesson: Lesson): Lesson => ({
  ...lesson,
  words: [0, 1, 2].flatMap(() => lesson.words),
});

const lessonDescription = (lesson: Lesson) => lesson.number === 1
  ? 'কুরআনের সবচেয়ে পরিচিত শব্দ দিয়ে আপনার শেখার যাত্রা শুরু করুন।'
  : 'আজকের পাঁচটি শব্দকে বিভিন্নভাবে practice করে মনে রাখুন।';

const learningGoalOptions: { id: LearningGoal; title: string; description: string }[] = [
  { id: 'understand-quran', title: 'কুরআন বুঝতে চাই', description: 'Common Arabic শব্দ বুঝে আয়াতের meaning ধরতে চাই।' },
  { id: 'daily-five', title: 'প্রতিদিন ৫ মিনিট', description: 'ছোট, consistent habit দিয়ে এগোতে চাই।' },
  { id: 'remember-words', title: 'শব্দ মনে রাখতে চাই', description: 'Review ও repetition দিয়ে long-term memory তৈরি করতে চাই।' },
];

function StreakCard({ streak }: { streak: number }) {
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const today = new Date().getDay();
  return <section className="streak-card">
    <div className="streak-head"><div><span className="overline">চলতি streak</span><strong>{streak}<Zap size={24} fill="currentColor" /></strong></div><div className="streak-energy"><span><Zap size={13} fill="currentColor" /></span><span><Zap size={13} fill="currentColor" /></span></div></div>
    <div className="week-row">{days.map((day, index) => <div key={`${day}-${index}`} className={`week-day ${index === today ? 'today' : ''}`}><span>{index === today ? <Zap size={15} fill="currentColor" /> : <Zap size={14} />}</span><small>{day}</small></div>)}</div>
  </section>;
}

function LessonOverview({ lesson, lessonCount, exerciseCount }: { lesson: Lesson; lessonCount: number; exerciseCount: number }) {
  return <section className="lesson-overview">
    <div className="lesson-visual"><div className="visual-glow" /><BookOpen size={60} strokeWidth={1.4} /><span className="visual-sparkle sparkle-one">✦</span><span className="visual-sparkle sparkle-two">✦</span></div>
    <div className="lesson-copy"><span className="overline">Lesson {String(lesson.number).padStart(2, '0')}</span><h1>{lesson.title}</h1><p>{lessonDescription(lesson)}</p></div>
    <div className="lesson-meta" aria-label="Course summary"><span><BookOpen size={18} strokeWidth={1.8} /> {lessonCount} Lessons</span><span><Sparkles size={18} strokeWidth={1.8} /> {exerciseCount} Exercises</span></div>
  </section>;
}

function ReviewCard({ dueCount, learnedCount, onStart }: { dueCount: number; learnedCount: number; onStart: () => void }) {
  return <section className="review-card"><div className="review-card-icon"><RefreshCw size={21} /></div><div className="review-card-copy"><span className="overline">Spaced review</span><h2>{dueCount ? `${dueCount}টি শব্দ review বাকি` : learnedCount ? 'পরের review-এর জন্য প্রস্তুত থাকুন' : 'Review শুরু হবে শিগগিরই'}</h2><p>{dueCount ? 'আজকের শেখা শব্দগুলো আবার recall করে memory শক্ত করুন।' : learnedCount ? 'শেখা শব্দগুলো schedule অনুযায়ী আবার ফিরে আসবে।' : 'প্রথম lesson শেষ করলে আপনার review queue তৈরি হবে।'}</p></div><button type="button" className="secondary-button review-start" disabled={!dueCount} onClick={onStart}>{dueCount ? 'Review করুন' : 'কোনো review নেই'} <ArrowRight size={15} /></button></section>;
}

function AccountCard({ userEmail, onOpen, onSignOut }: { userEmail: string | null; onOpen: () => void; onSignOut: () => void }) {
  return <section className="account-card"><div className="account-card-copy"><span className="overline">Your learning space</span><h2>{userEmail ? 'Progress synced' : 'Save your progress'}</h2><p>{userEmail ? userEmail : 'Sign in to keep your XP, streak and word mastery across devices.'}</p></div>{userEmail ? <button type="button" className="secondary-button account-button" onClick={onSignOut}>Log out</button> : <button type="button" className="primary-button account-button" onClick={onOpen}>Sign in <ArrowRight size={15} /></button>}</section>;
}

function AuthDialog({ email, message, userEmail, onEmailChange, onSubmit, onGoogleSignIn, onClose, onSignOut }: { email: string; message: string; userEmail: string | null; onEmailChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onGoogleSignIn: () => void; onClose: () => void; onSignOut: () => void }) {
  return <div className="auth-overlay" role="presentation" onMouseDown={onClose}><div className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title" onMouseDown={(event) => event.stopPropagation()}><button className="auth-close" type="button" aria-label="Close" onClick={onClose}><X size={18} /></button><span className="overline">Mafhum account</span><h2 id="auth-title">আপনার learning progress save করুন</h2>{userEmail ? <><p>আপনি signed in আছেন:</p><strong className="auth-email">{userEmail}</strong><button className="secondary-button auth-submit" type="button" onClick={onSignOut}>Log out</button></> : <><button className="google-button" type="button" onClick={onGoogleSignIn}><span className="google-g" aria-hidden="true">G</span> Continue with Google</button><div className="auth-divider" aria-hidden="true"><span>অথবা email দিয়ে</span></div><form onSubmit={onSubmit}><label htmlFor="auth-email">Email address</label><input id="auth-email" type="email" value={email} onChange={(event) => onEmailChange(event.target.value)} placeholder="you@example.com" required /><button className="primary-button auth-submit" type="submit">Magic link পাঠান <ArrowRight size={16} /></button></form></>}{message && <p className="auth-message" role="status">{message}</p>}<small>Account না করলেও আপনি local mode-এ continue করতে পারবেন।</small></div></div>;
}

function Onboarding({ selectedGoal, onSelect, onFinish }: { selectedGoal: LearningGoal | null; onSelect: (goal: LearningGoal) => void; onFinish: (goal: LearningGoal | null) => void }) {
  return <div className="onboarding-overlay"><div className="onboarding-dialog"><div className="onboarding-mark">م</div><span className="overline">Welcome to Mafhum</span><h2>আপনি কীভাবে শিখতে চান?</h2><p>আপনার goal অনুযায়ী আমরা learning journey সাজাব। পরে Settings থেকে বদলানো যাবে।</p><div className="goal-list">{learningGoalOptions.map((goal) => <button key={goal.id} type="button" className={selectedGoal === goal.id ? 'selected' : ''} onClick={() => onSelect(goal.id)}><span className="goal-radio" /> <span><strong>{goal.title}</strong><small>{goal.description}</small></span></button>)}</div><button className="primary-button onboarding-continue" disabled={!selectedGoal} onClick={() => selectedGoal && onFinish(selectedGoal)}>শুরু করি <ArrowRight size={17} /></button><button className="onboarding-skip" type="button" onClick={() => onFinish(null)}>এখন skip করুন</button></div></div>;
}

function SettingsPage({ userEmail, selectedGoal, soundEffectsEnabled, onBack, onSelectGoal, onToggleSound, onSignIn, onSignOut }: { userEmail: string | null; selectedGoal: LearningGoal | null; soundEffectsEnabled: boolean; onBack: () => void; onSelectGoal: (goal: LearningGoal) => void; onToggleSound: () => void; onSignIn: () => void; onSignOut: () => void }) {
  return <section className="settings-screen">
    <button className="settings-back" type="button" onClick={onBack}><ArrowLeft size={17} /> শেখার পথে ফিরুন</button>
    <div className="settings-page-heading"><span className="settings-heading-icon"><Settings size={23} /></span><div><span className="overline">YOUR PREFERENCES</span><h1>Settings</h1><p>আপনার শেখার অভিজ্ঞতা নিজের মতো করে সাজান।</p></div></div>
    <div className="settings-sections">
      <section className="settings-card"><div className="settings-card-heading"><span className="settings-section-icon"><BookOpen size={18} /></span><div><h2>Learning goal</h2><p>আপনার শেখার লক্ষ্য অনুযায়ী অভিজ্ঞতা সাজানো হবে।</p></div></div><div className="settings-goal-list">{learningGoalOptions.map((goal) => <button key={goal.id} type="button" className={`settings-goal ${selectedGoal === goal.id ? 'selected' : ''}`} aria-pressed={selectedGoal === goal.id} onClick={() => onSelectGoal(goal.id)}><span className="settings-goal-radio">{selectedGoal === goal.id && <Check size={13} strokeWidth={3} />}</span><span className="settings-goal-copy"><strong>{goal.title}</strong><small>{goal.description}</small></span></button>)}</div></section>
      <section className="settings-card settings-sound-card"><div className="settings-card-heading"><span className="settings-section-icon">{soundEffectsEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}</span><div><h2>Sound effects</h2><p>Click ও সঠিক/ভুল উত্তরের sound চালু বা বন্ধ করুন।</p></div></div><button className={`settings-switch ${soundEffectsEnabled ? 'enabled' : ''}`} type="button" role="switch" aria-checked={soundEffectsEnabled} aria-label="Sound effects" onClick={onToggleSound}><span /></button></section>
      <section className="settings-card"><div className="settings-card-heading"><span className="settings-section-icon"><UserRound size={18} /></span><div><h2>Account & sync</h2><p>{userEmail ? 'আপনার শেখার অগ্রগতি account-এ sync হচ্ছে।' : 'Sign in করলে অন্য device-এও progress পাবেন।'}</p></div></div><div className="settings-account-row"><div className={`settings-account-avatar ${userEmail ? 'signed-in' : ''}`}><UserRound size={19} /></div><div className="settings-account-copy"><strong>{userEmail ? 'Signed in' : 'এই device-এ guest হিসেবে আছেন'}</strong><small>{userEmail || 'Progress এই device-এ save হচ্ছে'}</small></div><button className={userEmail ? 'secondary-button settings-account-action' : 'primary-button settings-account-action'} type="button" onClick={userEmail ? onSignOut : onSignIn}>{userEmail ? 'Log out' : 'Sign in'}{!userEmail && <ArrowRight size={15} />}</button></div></section>
    </div>
  </section>;
}

function AboutPage({ lessonCount, wordCount, onBack }: { lessonCount: number; wordCount: number; onBack: () => void }) {
  const steps = [
    { icon: <BookOpen size={19} />, title: 'শব্দ শিখুন', copy: 'ছোট ছোট lesson-এ নতুন Qur’anic শব্দের অর্থ ও উচ্চারণ চর্চা করুন।' },
    { icon: <Info size={19} />, title: 'আয়াতে বুঝুন', copy: 'যেখানে উদাহরণ আছে, শব্দটিকে Qur’an-এর আয়াতের context-এ দেখুন।' },
    { icon: <RefreshCw size={19} />, title: 'মনে রাখুন', copy: 'Lesson exam ও spaced review দিয়ে শেখা শব্দ আবার মনে করুন।' },
  ];
  return <section className="info-screen">
    <button className="settings-back" type="button" onClick={onBack}><ArrowLeft size={17} /> শেখার পথে ফিরুন</button>
    <div className="about-hero"><div className="about-brand-mark">م</div><span className="overline">ABOUT MAFHUM</span><h1>কুরআনের শব্দ,<br />অর্থের আরও কাছে।</h1><p>মাফহুম বাংলা ভাষাভাষীদের Qur’anic vocabulary ধাপে ধাপে শিখতে, আয়াতে চিনতে এবং দীর্ঘদিন মনে রাখতে সাহায্য করে।</p><div className="about-metrics"><div><strong>{lessonCount}</strong><span>LESSONS</span></div><div className="about-metrics-divider" /><div><strong>{wordCount}</strong><span>WORDS</span></div></div></div>
    <div className="info-section-heading"><span className="overline">OUR LEARNING APPROACH</span><h2>শিখুন · প্রয়োগ করুন · মনে রাখুন</h2></div>
    <div className="about-steps">{steps.map((step, index) => <article className="about-step" key={step.title}><span className="about-step-icon">{step.icon}</span><span className="about-step-number">0{index + 1}</span><h3>{step.title}</h3><p>{step.copy}</p></article>)}</div>
    <p className="about-footnote">ছোট, নিয়মিত practice—কুরআনের ভাষা বোঝার পথে এক ধাপ করে।</p>
  </section>;
}

const helpQuestions = [
  { question: 'কীভাবে lesson শুরু করব?', answer: 'শেখার পথে unlocked lesson-এ “শুরু করুন” চাপুন। Lesson-এর practice শেষ করে exam পাস করলে পরের lesson খুলবে। Completed lesson আবার practice-ও করতে পারবেন।' },
  { question: 'পরের lesson unlock করতে কী করতে হবে?', answer: 'Lesson practice-এর পর matching exam-এ কোনো ভুল না করে সব জোড়া মেলাতে হবে। ভুল হলে “Practice Again” দিয়ে lesson আবার করুন; exam-এ দুইবার ভুল হলে শেখার পথে ফিরে আসবেন।' },
  { question: 'Spaced Review কখন কাজে লাগবে?', answer: 'আগে শেখা কোনো শব্দ review করার সময় হলে সেটি Review section-এ আসবে। ঠিক মনে করতে পারলে পরের বিরতি বাড়ে; ভুল হলে শব্দটি তুলনামূলক দ্রুত আবার আসে।' },
  { question: 'Account ছাড়া কি শিখতে পারব?', answer: 'হ্যাঁ। Guest হিসেবে শেখা যায়, আর progress এই device-এ save থাকে। Profile menu থেকে sign in করলে account-এর সঙ্গে progress sync করার সুবিধা পাবেন।' },
  { question: 'Sound বন্ধ বা চালু করব কীভাবে?', answer: 'Profile icon → Settings-এ গিয়ে Sound effects switch ব্যবহার করুন। এটি button click এবং সঠিক/ভুল উত্তরের feedback sound নিয়ন্ত্রণ করে।' },
];

function HelpPage({ onBack, onOpenSettings }: { onBack: () => void; onOpenSettings: () => void }) {
  return <section className="info-screen help-screen">
    <button className="settings-back" type="button" onClick={onBack}><ArrowLeft size={17} /> শেখার পথে ফিরুন</button>
    <div className="info-page-heading"><span className="settings-heading-icon"><CircleHelp size={23} /></span><div><span className="overline">MAFHUM HELP</span><h1>কীভাবে সাহায্য করতে পারি?</h1><p>আপনার শেখার journey নিয়ে সাধারণ কিছু প্রশ্নের উত্তর।</p></div></div>
    <div className="help-list">{helpQuestions.map((item, index) => <details className="help-item" key={item.question}><summary><span className="help-index">{String(index + 1).padStart(2, '0')}</span><strong>{item.question}</strong><ChevronDown size={17} /></summary><p>{item.answer}</p></details>)}</div>
    <div className="help-settings-callout"><div><strong>শেখার পছন্দ বদলাতে চান?</strong><span>Learning goal, sound এবং account sync Settings-এ পাবেন।</span></div><button className="secondary-button" type="button" onClick={onOpenSettings}>Settings খুলুন <ArrowRight size={15} /></button></div>
  </section>;
}

function LessonPath({ lessons, selectedId, completedIds, onSelect, onStart }: { lessons: Lesson[]; selectedId: string; completedIds: string[]; onSelect: (lesson: Lesson, status: Lesson['status']) => void; onStart: (lesson: Lesson) => void }) {
  const completed = new Set(completedIds);
  return <section className="path-panel">
    <div className="path-heading"><div><span className="overline">Basic course</span><h2>কুরআনের ১২৫টি শব্দ</h2></div><span className="path-count">{completedIds.length} / 25</span></div>
    <div className="path-list">{lessons.map((lesson, index) => {
      const previousCompleted = index === 0 || completed.has(lessons[index - 1].id);
      // Editorial review status is separate from learner progression; only empty lessons stay unavailable.
      const status: Lesson['status'] = completed.has(lesson.id) ? 'completed' : lesson.words.length > 0 && previousCompleted ? 'current' : 'locked';
      return <div key={lesson.id} className={`path-item ${status} ${selectedId === lesson.id ? 'selected' : ''}`} aria-disabled={status === 'locked'} onClick={() => status !== 'locked' && onSelect({ ...lesson, status }, status)}>
        <span className="path-node">{status === 'completed' ? <Check size={16} /> : status === 'locked' ? <Lock size={14} /> : lesson.number}</span>
        <span className="path-copy"><small>LESSON {String(lesson.number).padStart(2, '0')}</small><strong>{lesson.title}</strong><em>{lesson.words.length} new words</em></span>
        {status !== 'locked' && <button type="button" className={`path-start ${status === 'completed' ? 'secondary' : ''}`} onClick={(event) => { event.stopPropagation(); onStart({ ...lesson, status }); }}>{status === 'completed' ? 'আবার করুন' : 'শুরু করুন'} <ArrowRight size={15} /></button>}
        <ChevronRight size={17} className="path-arrow" />
      </div>;
    })}</div>
  </section>;
}

function LearningStats({ completedCount, learnedCount, masteredCount, accuracy, streak, xp, attempts }: { completedCount: number; learnedCount: number; masteredCount: number; accuracy: number; streak: number; xp: number; attempts: number }) {
  const badges = [
    { label: 'First steps', unlocked: completedCount >= 1 },
    { label: '10 words', unlocked: learnedCount >= 10 },
    { label: 'Perfect exam', unlocked: accuracy === 100 && attempts > 0 },
    { label: '7 day streak', unlocked: streak >= 7 },
  ];
  return <section className="learning-stats"><div className="stats-heading"><div><span className="overline">Your progress</span><h2>শেখার snapshot</h2></div><strong>{xp} XP</strong></div><div className="stats-grid"><div><strong>{learnedCount}</strong><small>words learned</small></div><div><strong>{masteredCount}</strong><small>mastered</small></div><div><strong>{accuracy}%</strong><small>avg accuracy</small></div></div><div className="achievement-row"><span className="overline">Achievements</span><div>{badges.map((badge) => <span key={badge.label} className={badge.unlocked ? 'unlocked' : ''}>{badge.unlocked ? <Check size={13} /> : <Lock size={12} />} {badge.label}</span>)}</div></div></section>;
}

function Practice({ lesson, wordIndex, exerciseType, selected, selectedOption, wordPool, hearts, onAnswer, onCheck, onContinue, onExit }: { lesson: Lesson; wordIndex: number; exerciseType: ExerciseType; selected: Feedback; selectedOption: string | null; wordPool: Word[]; hearts: number; onAnswer: (answer: string) => void; onCheck: () => void; onContinue: () => void; onExit: () => void }) {
  const word = lesson.words[wordIndex];
  const [hintOpen, setHintOpen] = useState(false);
  useEffect(() => setHintOpen(false), [word.id, exerciseType]);
  const correctAnswer = exerciseType === 'meaning' ? word.bengaliMeaning : exerciseType === 'arabic' ? word.arabic : word.transliteration;
  const options = useMemo(() => {
    const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
    const unique = (values: string[]) => [...new Map(values.map((value) => [normalize(value), value])).values()]
      .filter((value) => normalize(value) !== normalize(correctAnswer));
    if (exerciseType === 'meaning') return getMeaningOptions(word, wordPool);
    const values = wordPool.filter((item) => item.id !== word.id).map((item) => exerciseType === 'arabic' ? item.arabic : item.transliteration);
    return [correctAnswer, ...unique(values).slice(0, 3)].sort(() => Math.random() - 0.5);
  }, [correctAnswer, exerciseType, lesson.id, lesson.words, word, wordPool]);
  const promptTitle = exerciseType === 'meaning' ? 'শব্দটির অর্থ কী?' : exerciseType === 'arabic' ? 'আরবিতে কোনটি?' : 'উচ্চারণটি বেছে নিন';
  const exerciseLabel = exerciseType === 'meaning' ? 'প্রথমবার চিনে নিন' : exerciseType === 'arabic' ? 'মনে করে বলুন' : 'উচ্চারণ মিলান';
  const promptText = exerciseType === 'arabic' ? word.bengaliMeaning : word.arabic;
  const partOfSpeechLabel = word.partOfSpeech === 'noun' ? 'Noun' : word.partOfSpeech === 'verb' ? 'Verb' : word.partOfSpeech === 'particle' ? 'Particle' : '';
  const hintContent = exerciseType === 'meaning'
    ? <><strong>অর্থ: {word.bengaliMeaning}</strong><span>এই শব্দটি আবার পরের round-এ মনে করে বলতে হবে।</span></>
    : exerciseType === 'arabic'
      ? <><strong>উচ্চারণ: {word.transliteration}</strong><span>উচ্চারণ দেখে সঠিক Arabic word-টি খুঁজে নিন।</span></>
      : <><strong>অর্থ: {word.bengaliMeaning}</strong><span>অর্থ মনে করে সঠিক উচ্চারণটি বেছে নিন।</span></>;

  return <section className="practice-screen">
    <div className="practice-topbar"><button className="back-link" aria-label="শেখার পথে ফিরুন" onClick={onExit}><X size={24} /></button><div className="practice-progress"><span style={{ width: `${((wordIndex + (selected ? 1 : 0)) / lesson.words.length) * 100}%` }} /></div><div className="practice-lives"><Heart size={20} fill="currentColor" /><strong>{hearts}</strong></div></div>
    <div className="practice-stage">
      <div className="practice-heading"><div><span className="overline">{lesson.title}</span><h1>{promptTitle}</h1></div><strong>{wordIndex + 1} / {lesson.words.length}</strong></div>
      <div className="practice-card">
        <span className="exercise-pill">{exerciseLabel}</span>
        {(word.occurrenceCount || partOfSpeechLabel || word.root) && <div className="word-source-meta">{word.occurrenceCount && <span><strong>{word.occurrenceCount.toLocaleString()}</strong> Qur'an-এ বার</span>}{partOfSpeechLabel && <span>{partOfSpeechLabel}</span>}{word.root && <span>Root: {word.root}</span>}</div>}
        <div className={`practice-word ${exerciseType === 'arabic' ? 'text-prompt' : ''}`}><div className="word-audio-row"><strong className={exerciseType === 'arabic' ? 'bengali-prompt' : ''}>{promptText}</strong><button className="audio-button" type="button" aria-label="আরবি উচ্চারণ শুনুন" onClick={() => playWordAudio(word)}><Volume2 size={20} /></button></div><span>{exerciseType === 'arabic' ? 'সঠিক Arabic word recall করুন' : exerciseType === 'transliteration' ? 'উচ্চারণটি মনে করে বেছে নিন' : word.transliteration}</span></div>
        <div className="answer-grid">{options.map((option, index) => { const isCorrect = option === correctAnswer; const isSelected = selectedOption === option; const stateClass = selected ? isCorrect ? 'correct' : isSelected ? 'wrong' : '' : isSelected ? 'selected-choice' : ''; return <button key={option} className={stateClass} aria-pressed={isSelected} disabled={Boolean(selected)} onClick={() => onAnswer(option)}><span className="answer-index">{index + 1}</span><span>{option}</span>{selected && isCorrect && <Check size={18} className="answer-state-icon" strokeWidth={3} />}{selected && isSelected && !isCorrect && <X size={18} className="answer-state-icon" strokeWidth={3} />}</button>; })}</div>
        {word.context && <div className="context-card"><span className="overline">Ayah context</span><strong>{highlightArabicTarget(word.context.arabic, word.arabic)}</strong><ContextTranslations context={word.context} /><small>{word.context.reference}</small></div>}
      </div>
    </div>
    <div className={`practice-bottom-tab ${selected ? selected.correct ? 'is-correct' : 'is-wrong' : ''}`}>
      {selected ? <div className="feedback-summary"><div className="feedback-icon">{selected.correct ? <Check size={28} strokeWidth={3} /> : <X size={28} strokeWidth={3} />}</div><div><strong>{selected.correct ? 'দারুণ!' : 'আবার চেষ্টা করুন'}</strong><span>{selected.correct ? 'সঠিক উত্তর! +10 XP' : `সঠিক উত্তর: ${correctAnswer}`}</span></div></div> : <div className="feedback-summary pending"><button type="button" className={`hint-link ${hintOpen ? 'open' : ''}`} aria-expanded={hintOpen} onClick={() => setHintOpen((value) => !value)}>{hintOpen ? 'Hint লুকান' : 'Hint দেখুন'}</button>{hintOpen && <div className="hint-popover" role="status"><Sparkles size={17} /><div>{hintContent}</div></div>}</div>}
      <div className="practice-actions"><button className="primary-button check-button" hidden={Boolean(selected)} disabled={!selectedOption} onClick={onCheck}>চেক করুন <Check size={18} /></button><button className="primary-button continue-button" hidden={!selected} onClick={onContinue}>পরের শব্দ <ArrowRight size={17} /></button></div>
    </div>
  </section>;
}

type MatchCard = { id: string; wordId: string; matchKey: string; label: string };

function SentencePractice({ lesson, hearts, onAnswer, onComplete, onExit }: { lesson: Lesson; hearts: number; onAnswer: (word: Word, correct: boolean) => void; onComplete: () => void; onExit: () => void }) {
  const words = useMemo(() => lesson.words.filter((word) => word.context), [lesson]);
  const [wordIndex, setWordIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<Feedback>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const word = words[wordIndex];
  const options = useMemo(() => word ? [...new Set([word.bengaliMeaning, ...words.filter((item) => item.id !== word.id).map((item) => item.bengaliMeaning)])].sort(() => Math.random() - 0.5).slice(0, 4) : [], [word?.bengaliMeaning, word?.id, words]);

  if (!word || !word.context) return null;
  const context = word.context;
  const correctAnswer = word.bengaliMeaning;
  const checkAnswer = () => {
    if (selectedAnswer || !selectedOption) return;
    const correct = selectedOption === correctAnswer;
    setSelectedAnswer({ correct, answer: selectedOption });
    onAnswer(word, correct);
    correct ? playCorrectSound() : playIncorrectSound();
  };
  const continueSentence = () => {
    if (wordIndex === words.length - 1) onComplete();
    else {
      setWordIndex((value) => value + 1);
      setSelectedOption(null);
      setSelectedAnswer(null);
      setHintOpen(false);
    }
  };
  return <section className="practice-screen sentence-screen"><div className="practice-topbar"><button className="back-link" aria-label="শেখার পথে ফিরুন" onClick={onExit}><X size={24} /></button><div className="practice-progress"><span style={{ width: `${((wordIndex + (selectedAnswer ? 1 : 0)) / words.length) * 100}%` }} /></div><div className="practice-lives"><Heart size={20} fill="currentColor" /><strong>{hearts}</strong></div></div><div className="practice-stage"><div className="practice-heading"><div><span className="overline">{lesson.title} · Ayah practice</span><h1>আয়াতে শব্দটি বুঝুন</h1></div><strong>{wordIndex + 1} / {words.length}</strong></div><div className="practice-card"><span className="exercise-pill">Sentence matching</span><div className="sentence-passage"><span className="overline">Qur'an example</span><strong>{highlightArabicTarget(context.arabic, word.arabic)}</strong><div className="sentence-target">Target word: {word.arabic}</div>{selectedAnswer && <ContextTranslations context={context} />}<small>{context.reference}</small></div><div className="hint-anchor"><button type="button" className={`hint-link ${hintOpen ? 'open' : ''}`} aria-expanded={hintOpen} onClick={() => setHintOpen((value) => !value)}>{hintOpen ? 'Hint লুকান' : 'শব্দের নিচে Hint দেখুন'}</button>{hintOpen && <div className="hint-popover" role="status"><Sparkles size={17} /><div><strong>উচ্চারণ: {word.transliteration}</strong><span>Target word-টি দেখে সঠিক অর্থটি বেছে নিন।</span></div></div>}</div><h2 className="sentence-question">এই আয়াতে target word-এর অর্থ কী?</h2><div className="answer-grid">{options.map((option, index) => { const isCorrect = option === correctAnswer; const isSelected = selectedOption === option; const stateClass = selectedAnswer ? isCorrect ? 'correct' : isSelected ? 'wrong' : '' : isSelected ? 'selected-choice' : ''; return <button key={option} className={stateClass} aria-pressed={isSelected} disabled={Boolean(selectedAnswer)} onClick={() => { playClickSound(); setSelectedOption(option); }}><span className="answer-index">{index + 1}</span><span>{option}</span>{selectedAnswer && isCorrect && <Check size={18} className="answer-state-icon" strokeWidth={3} />}{selectedAnswer && isSelected && !isCorrect && <X size={18} className="answer-state-icon" strokeWidth={3} />}</button>; })}</div></div></div><div className={`practice-bottom-tab ${selectedAnswer ? selectedAnswer.correct ? 'is-correct' : 'is-wrong' : ''}`}>{selectedAnswer ? <div className="feedback-summary"><div className="feedback-icon">{selectedAnswer.correct ? <Check size={28} strokeWidth={3} /> : <X size={28} strokeWidth={3} />}</div><div><strong>{selectedAnswer.correct ? 'আয়াতের সাথে মিলেছে!' : 'আবার দেখে নিন'}</strong><span>{selectedAnswer.correct ? 'সঠিক অর্থ! +10 XP' : `সঠিক উত্তর: ${correctAnswer}`}</span></div></div> : <div className="feedback-summary pending"><span>আয়াত দেখে একটি অর্থ বেছে নিন</span></div>}<div className="practice-actions"><button className="primary-button check-button" hidden={Boolean(selectedAnswer)} disabled={!selectedOption} onClick={checkAnswer}>চেক করুন <Check size={18} /></button><button className="primary-button continue-button" hidden={!selectedAnswer} onClick={continueSentence}>{wordIndex === words.length - 1 ? 'Exam শুরু করুন' : 'পরের আয়াত'} <ArrowRight size={17} /></button></div></div></section>;
}

function LessonExam({ lesson, hearts, round, onComplete, onRetry, onFail, onExit }: { lesson: Lesson; hearts: number; round: number; onComplete: (passed: boolean, mistakes: number) => void; onRetry: () => void; onFail: (mistakes: number) => void; onExit: () => void }) {
  const cards = useMemo(() => {
    const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
    const words = lesson.words.slice(0, 5);
    const bangla: MatchCard[] = words.map((word) => ({ id: `bn-${word.id}`, wordId: word.id, matchKey: normalize(word.bengaliMeaning), label: word.bengaliMeaning }));
    const arabic: MatchCard[] = words.map((word) => ({ id: `ar-${word.id}`, wordId: word.id, matchKey: normalize(word.bengaliMeaning), label: word.arabic }));
    return { bangla: bangla.sort(() => Math.random() - 0.5), arabic: arabic.sort(() => Math.random() - 0.5) };
  }, [lesson, round]);
  const [selectedBangla, setSelectedBangla] = useState<string | null>(null);
  const [selectedArabic, setSelectedArabic] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<string[]>([]);
  const [disabledBangla, setDisabledBangla] = useState<string[]>([]);
  const [disabledArabic, setDisabledArabic] = useState<string[]>([]);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [attemptFailed, setAttemptFailed] = useState(false);

  useEffect(() => {
    setSelectedBangla(null);
    setSelectedArabic(null);
    setMatched([]);
    setWrongPair([]);
    setDisabledBangla([]);
    setDisabledArabic([]);
    setMistakeCount(0);
    setAttemptFailed(false);
  }, [round]);

  const evaluatePair = (banglaId: string, arabicId: string) => {
    const bangla = cards.bangla.find((card) => card.id === banglaId);
    const arabic = cards.arabic.find((card) => card.id === arabicId);
    if (!bangla || !arabic) return;
    if (bangla.matchKey === arabic.matchKey) {
      const nextMatched = [...matched, bangla.id, arabic.id];
      setMatched(nextMatched);
      setSelectedBangla(null);
      setSelectedArabic(null);
      playCorrectSound();
      const resolvedCards = nextMatched.length + disabledBangla.length * 2;
      if (resolvedCards === cards.bangla.length * 2) {
        window.setTimeout(() => onComplete(mistakeCount === 0, mistakeCount), 550);
      }
    } else {
      const nextMistakeCount = mistakeCount + 1;
      setWrongPair([bangla.id, arabic.id]);
      setDisabledBangla((current) => [...current, bangla.id]);
      setDisabledArabic((current) => [...current, arabic.id]);
      setMistakeCount(nextMistakeCount);
      playIncorrectSound();
      if (nextMistakeCount >= 2) {
        setAttemptFailed(true);
        window.setTimeout(() => onFail(nextMistakeCount), 900);
      } else {
        window.setTimeout(() => {
          setWrongPair([]);
          setSelectedBangla(null);
          setSelectedArabic(null);
        }, 650);
      }
    }
  };
  const chooseBangla = (card: MatchCard) => { if (matched.includes(card.id) || disabledBangla.includes(card.id) || wrongPair.length || attemptFailed) return; playClickSound(); if (selectedArabic) evaluatePair(card.id, selectedArabic); else setSelectedBangla(card.id); };
  const chooseArabic = (card: MatchCard) => { if (matched.includes(card.id) || disabledArabic.includes(card.id) || wrongPair.length || attemptFailed) return; playClickSound(); if (selectedBangla) evaluatePair(selectedBangla, card.id); else setSelectedArabic(card.id); };

  const hasMistake = mistakeCount > 0;
  const feedbackTitle = attemptFailed
    ? mistakeCount >= 2 ? 'দুইবার ভুল হয়েছে' : 'এই attempt-এ pass হয়নি'
    : hasMistake ? 'একটি ভুল হয়েছে' : 'মিলিয়ে দেখুন';
  const feedbackText = attemptFailed
    ? mistakeCount >= 2 ? 'এই lesson-এ আবার practice করে তারপর exam দিন।' : 'একবারও ভুল ছাড়া মিলাতে পারলেই next lesson unlock হবে।'
    : hasMistake ? `ভুল: ${mistakeCount} / 2 · ভুল করা বাংলা card disabled হয়েছে।` : 'সব ৫টি জোড়া একবারও ভুল ছাড়া মিললে পরের lesson unlock হবে।';

  return <section className="exam-screen"><div className="practice-topbar"><button className="back-link" aria-label="শেখার পথে ফিরুন" onClick={onExit}><X size={24} /></button><div className="practice-progress"><span style={{ width: '100%' }} /></div><div className="practice-lives"><Heart size={20} fill="currentColor" /><strong>{hearts}</strong></div></div><div className="exam-stage"><div className="exam-heading"><span className="overline">Lesson complete</span><h1>শব্দগুলো মিলান</h1><p>প্রতিটি বাংলা অর্থের সঙ্গে সঠিক আরবি শব্দটি মিলান। একবারও ভুল ছাড়া শেষ করলেই next lesson খুলবে।</p></div><div className="matching-board"><div className="matching-column">{cards.bangla.map((card, index) => { const isDisabled = disabledBangla.includes(card.id); return <button key={card.id} type="button" className={`match-card ${selectedBangla === card.id ? 'selected-choice' : ''} ${matched.includes(card.id) ? 'matched' : ''} ${isDisabled ? 'disabled' : ''} ${wrongPair.includes(card.id) ? 'wrong' : ''}`} disabled={matched.includes(card.id) || isDisabled || attemptFailed} onClick={() => chooseBangla(card)}><span className="answer-index">{index + 1}</span><span>{card.label}</span>{matched.includes(card.id) && <Check size={18} />}{isDisabled && <X size={18} />}</button>; })}</div><div className="matching-column">{cards.arabic.map((card, index) => { const isDisabled = disabledArabic.includes(card.id); return <button key={card.id} type="button" className={`match-card arabic-match ${selectedArabic === card.id ? 'selected-choice' : ''} ${matched.includes(card.id) ? 'matched' : ''} ${isDisabled ? 'disabled' : ''} ${wrongPair.includes(card.id) ? 'wrong' : ''}`} disabled={matched.includes(card.id) || isDisabled || attemptFailed} onClick={() => chooseArabic(card)}><span className="answer-index">{index + 1}</span><span>{card.label}</span>{matched.includes(card.id) && <Check size={18} />}{isDisabled && <X size={18} />}</button>; })}</div></div></div><div className={`practice-bottom-tab exam-bottom-tab ${hasMistake ? 'is-wrong' : ''}`}><div className="feedback-summary"><div className="feedback-icon">{hasMistake ? <X size={28} strokeWidth={3} /> : <Check size={28} strokeWidth={3} />}</div><div><strong>{feedbackTitle}</strong><span>{feedbackText}</span></div></div><div className="practice-actions">{attemptFailed && mistakeCount < 2 && <button className="primary-button retry-button" onClick={onRetry}>আবার চেষ্টা করুন <ArrowRight size={17} /></button>}</div></div></section>;
}

function Complete({ correct, total, passed, onContinue, onPracticeAgain }: { correct: number; total: number; passed: boolean; onContinue: () => void; onPracticeAgain: () => void }) {
  const accuracy = Math.round((correct / total) * 100);
  const totalXp = correct * 10 + (passed ? 25 : 0);
  return <section className="complete-screen"><div className="complete-card"><div className={`complete-icon ${passed ? 'is-passed' : 'is-failed'}`}>{passed ? <Trophy size={32} /> : <X size={32} />}</div><span className="overline">{passed ? 'Lesson complete' : 'Exam not passed'}</span><h1>{passed ? 'Practice complete!' : 'আবার চেষ্টা করুন'}</h1><p>{passed ? 'মাশাআল্লাহ! আজকের পাঁচটি শব্দ আপনার শেখার পথে যোগ হয়েছে।' : 'একবারও ভুল ছাড়া match করলে তবেই পরের lesson unlock হবে।'}</p><div className="result-grid"><div className="result-stat xp-stat"><small>TOTAL XP</small><strong><Zap size={24} fill="currentColor" /> {totalXp}</strong></div><div className="result-stat accuracy-stat"><small>ACCURACY</small><strong><Check size={24} strokeWidth={3} /> {accuracy}%</strong></div></div></div><div className="complete-bottom-tab"><button className="secondary-button" onClick={onPracticeAgain}>Practice Again</button><button className="primary-button" disabled={!passed} onClick={onContinue}>Continue <ArrowRight size={17} /></button></div></section>;
}

function ReviewComplete({ reviewed, onBack }: { reviewed: number; onBack: () => void }) {
  return <section className="review-complete-screen"><div className="review-complete-card"><div className="complete-icon is-passed"><Check size={32} strokeWidth={3} /></div><span className="overline">Daily review</span><h1>Review complete!</h1><p>{reviewed}টি শব্দ আবার recall করা হয়েছে। এই শব্দগুলো আপনার memory-তে আরও শক্ত হলো।</p><button className="primary-button" onClick={onBack}>শেখার পথে ফিরুন <ArrowRight size={17} /></button></div></section>;
}

export default function App() {
  const dispatch = useAppDispatch();
  const progress = useAppSelector((state) => state.progress);
  const [lessons, setLessons] = useState(localLessons);
  const [selectedLessonId, setSelectedLessonId] = useState(localLessons[0].id);
  const [view, setView] = useState<View>('home');
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [practiceLesson, setPracticeLesson] = useState<Lesson | null>(null);
  const [wordIndex, setWordIndex] = useState(0);
  const [examRound, setExamRound] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<Feedback>(null);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [lessonPassed, setLessonPassed] = useState(false);
  const [reviewLessonIds, setReviewLessonIds] = useState<Record<string, string>>({});
  const [exerciseType, setExerciseType] = useState<ExerciseType>('meaning');
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState('');
  const [onboardingOpen, setOnboardingOpen] = useState(() => !localStorage.getItem('mafhum-onboarding-complete'));
  const [onboardingGoal, setOnboardingGoal] = useState<LearningGoal | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState(getSoundEffectsEnabled);

  useEffect(() => { loadLessons().then((loaded) => { setLessons(loaded); setSelectedLessonId((current) => loaded.some((lesson) => lesson.id === current) ? current : loaded[0].id); }); }, []);
  useEffect(() => { if (progress.learningGoal) { setOnboardingGoal(progress.learningGoal); setOnboardingOpen(false); localStorage.setItem('mafhum-onboarding-complete', 'true'); } }, [progress.learningGoal]);
  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    const ownerKey = 'mafhum-progress-owner';
    const hydrateForSession = (session: Session | null) => {
      setUserEmail(session?.user?.email || null);
      if (!session) {
        if (localStorage.getItem(ownerKey)) {
          localStorage.removeItem(ownerKey);
          dispatch(replaceProgress({}));
        }
        return;
      }
      const previousOwner = localStorage.getItem(ownerKey);
      localStorage.setItem(ownerKey, session.user.id);
      void loadRemoteProgress().then(async (remote) => {
        if (!mounted) return;
        if (previousOwner && previousOwner !== session.user.id) dispatch(replaceProgress(remote || {}));
        else if (remote) dispatch(hydrateProgress(remote));
        else await syncProgress(store.getState().progress);
      });
    };
    supabase.auth.getSession().then(({ data }) => { if (mounted) hydrateForSession(data.session); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => hydrateForSession(session));
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [dispatch]);

  const completed = new Set(progress.completedLessons);
  const selectedLesson = lessons.find((lesson) => lesson.id === selectedLessonId) || lessons[0];
  const exerciseCount = lessons.reduce((total, lesson) => total + lesson.words.length, 0);
  const wordPool = useMemo(() => lessons.flatMap((lesson) => lesson.words), [lessons]);
  const dueReviewItems = useMemo(() => getDueReviewItems(lessons, progress.wordProgress), [lessons, progress.wordProgress]);
  const learnedWordCount = useMemo(() => getLearnedWordCount(progress.wordProgress), [progress.wordProgress]);
  const masteryValues = Object.values(progress.wordProgress);
  const masteredWordCount = masteryValues.filter((word) => word.stage === 'mastered').length;
  const totalWordAnswers = masteryValues.reduce((total, word) => total + word.correctCount + word.incorrectCount, 0);
  const correctWordAnswers = masteryValues.reduce((total, word) => total + word.correctCount, 0);
  const overallAccuracy = totalWordAnswers ? Math.round((correctWordAnswers / totalWordAnswers) * 100) : 0;

  const startLesson = (lesson: Lesson) => {
    if (!lesson.words.length || lesson.status === 'locked') return;
    setActiveLesson(lesson); setPracticeLesson(expandedPracticeLesson(lesson)); setWordIndex(0); setExamRound(0); setSelectedOption(null); setSelectedAnswer(null); setCorrectAnswers(0); setLessonPassed(false); setReviewLessonIds({}); setExerciseType(exerciseTypeFor(0, lesson.words.length)); setView('practice'); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const startReview = () => { if (!dueReviewItems.length) return; const reviewLesson = { id: 'review-queue', number: 0, title: 'আজকের Review', subtitle: `${dueReviewItems.length}টি শব্দ`, status: 'current' as const, words: dueReviewItems.map((item) => item.word) }; setActiveLesson(reviewLesson); setPracticeLesson(reviewLesson); setReviewLessonIds(Object.fromEntries(dueReviewItems.map((item) => [item.word.id, item.lesson.id]))); setWordIndex(0); setSelectedOption(null); setSelectedAnswer(null); setCorrectAnswers(0); setExerciseType('meaning'); setView('review'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const chooseAnswer = (answer: string) => { if (selectedAnswer) return; setSelectedOption(answer); };
  const checkAnswer = () => { if (selectedAnswer || !selectedOption || !activeLesson) return; const currentWord = (view === 'practice' ? practiceLesson : activeLesson)?.words[wordIndex]; if (!currentWord) return; const correctAnswer = exerciseType === 'meaning' ? currentWord.bengaliMeaning : exerciseType === 'arabic' ? currentWord.arabic : currentWord.transliteration; const correct = selectedOption === correctAnswer; setSelectedAnswer({ correct, answer: selectedOption }); setCorrectAnswers((value) => value + (correct ? 1 : 0)); dispatch(answerQuestion({ correct, wordId: currentWord.id, lessonId: reviewLessonIds[currentWord.id] || activeLesson.id })); correct ? playCorrectSound() : playIncorrectSound(); };
  const handleAppClick = (event: MouseEvent<HTMLDivElement>) => { if ((event.target as HTMLElement).closest('button')) playClickSound(); };
  const continuePractice = () => { if (!activeLesson || !practiceLesson) return; if (wordIndex === practiceLesson.words.length - 1) { setExamRound(0); setView(activeLesson.words.some((word) => word.context) ? 'sentence' : 'exam'); } else { const nextIndex = wordIndex + 1; setWordIndex(nextIndex); setExerciseType(exerciseTypeFor(nextIndex, activeLesson.words.length)); setSelectedOption(null); setSelectedAnswer(null); } };
  const recordSentenceAnswer = (word: Word, correct: boolean) => { if (!activeLesson) return; setCorrectAnswers((value) => value + (correct ? 1 : 0)); dispatch(answerQuestion({ correct, wordId: word.id, lessonId: activeLesson.id })); };
  const continueReview = () => { if (!activeLesson) return; if (wordIndex === activeLesson.words.length - 1) setView('review-complete'); else { setWordIndex((value) => value + 1); setSelectedOption(null); setSelectedAnswer(null); } };
  const recordExamAttempt = (passed: boolean, mistakes: number) => { if (!activeLesson) return; const totalWords = Math.min(5, activeLesson.words.length); dispatch(recordLessonAttempt({ id: crypto.randomUUID(), lessonId: activeLesson.id, passed, totalWords, correctWords: Math.max(0, totalWords - mistakes), mistakes, accuracy: Math.round((Math.max(0, totalWords - mistakes) / totalWords) * 100), xpEarned: passed ? 25 : 0, completedAt: new Date().toISOString() })); };
  const completeLessonExam = (passed: boolean, mistakes: number) => { if (!activeLesson) return; recordExamAttempt(passed, mistakes); if (passed) dispatch(completeLesson(activeLesson.id)); setLessonPassed(passed); setSelectedLessonId(activeLesson.id); setView('complete'); };
  const retryLessonExam = () => setExamRound((value) => value + 1);
  const failLessonExam = (mistakes: number) => { if (!activeLesson) return; recordExamAttempt(false, mistakes); setSelectedLessonId(activeLesson.id); setView('home'); };
  const practiceAgain = () => { if (!activeLesson) return; setPracticeLesson(expandedPracticeLesson(activeLesson)); setWordIndex(0); setExamRound(0); setSelectedOption(null); setSelectedAnswer(null); setCorrectAnswers(0); setReviewLessonIds({}); setExerciseType(exerciseTypeFor(0, activeLesson.words.length)); setView('practice'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const backToHome = () => { const next = lessons.find((lesson, index) => !completed.has(lesson.id) && (index === 0 || completed.has(lessons[index - 1].id))); if (next) setSelectedLessonId(next.id); setView('home'); };
  const openSignIn = () => { setProfileOpen(false); setAuthMessage(''); setAuthOpen(true); };
  const openSettings = () => { setProfileOpen(false); setView('settings'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const openInfoPage = (page: 'about' | 'help') => { setProfileOpen(false); setView(page); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const toggleSoundEffects = () => { const enabled = !soundEffectsEnabled; setSoundEffectsEnabled(enabled); persistSoundEffectsEnabled(enabled); };
  const sendMagicLink = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!supabase) { setAuthMessage('Supabase configure করলে sign in চালু হবে।'); return; } const { error } = await supabase.auth.signInWithOtp({ email: authEmail, options: { emailRedirectTo: window.location.origin } }); setAuthMessage(error ? 'Email পাঠানো যায়নি। আবার চেষ্টা করুন।' : 'আপনার email-এ magic link পাঠানো হয়েছে।'); };
  const signInWithGoogle = async () => { if (!supabase) { setAuthMessage('Supabase configure করলে Google sign in চালু হবে।'); return; } const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }); if (error) setAuthMessage('Google sign in শুরু করা যায়নি। আবার চেষ্টা করুন।'); };
  const signOut = async () => { await supabase?.auth.signOut(); setAuthMessage(''); setAuthOpen(false); };
  const finishOnboarding = (goal: LearningGoal | null) => { if (goal) { dispatch(setLearningGoal(goal)); setOnboardingGoal(goal); } localStorage.setItem('mafhum-onboarding-complete', 'true'); setOnboardingOpen(false); };

  return <div className="app-frame" onClickCapture={handleAppClick}>
    <header className="topbar"><div className="topbar-inner"><div className="logo-lockup"><div className="logo-mark">م</div><div><strong>মাফহুম</strong><span>Quran, made clear.</span></div></div><div className="header-stats"><span className="stat-streak"><Zap size={17} fill="currentColor" /> <strong>{progress.streak}</strong></span><span className="stat-xp"><Sparkles size={17} fill="currentColor" /> {progress.xp} XP</span><span className="stat-hearts"><Heart size={17} fill="currentColor" /> {progress.hearts}</span><div className="profile-wrap"><button className={`profile-button ${profileOpen ? 'open' : ''}`} type="button" aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => setProfileOpen((value) => !value)}><img className="profile-image" src="/assets/profile-icon.svg" alt="" /><ChevronDown size={14} /></button>{profileOpen && <div className="profile-menu" role="menu"><button type="button" role="menuitem" onClick={openSettings}>Settings</button><button type="button" role="menuitem" onClick={() => openInfoPage('about')}>About</button><button type="button" role="menuitem" onClick={() => openInfoPage('help')}>Help</button><div className="profile-divider" />{userEmail ? <button type="button" role="menuitem" className="logout-item" onClick={() => { setProfileOpen(false); void signOut(); }}>Log out</button> : <button type="button" role="menuitem" className="signin-item" onClick={openSignIn}>Sign in <ArrowRight size={15} /></button>}</div>}</div></div></div></header>
    <main className="page-wrap">
      {view === 'home' && <div className="dashboard-grid"><div className="left-column"><StreakCard streak={progress.streak} /><LessonOverview lesson={selectedLesson} lessonCount={lessons.length} exerciseCount={exerciseCount} /><ReviewCard dueCount={dueReviewItems.length} learnedCount={learnedWordCount} onStart={startReview} /><AccountCard userEmail={userEmail} onOpen={openSignIn} onSignOut={signOut} /></div><div className="right-column"><LessonPath lessons={lessons} selectedId={selectedLesson.id} completedIds={progress.completedLessons} onSelect={(lesson) => { setSelectedLessonId(lesson.id); }} onStart={startLesson} /><LearningStats completedCount={progress.completedLessons.length} learnedCount={learnedWordCount} masteredCount={masteredWordCount} accuracy={overallAccuracy} streak={progress.streak} xp={progress.xp} attempts={progress.lessonAttempts.length} /></div></div>}
      {view === 'settings' && <SettingsPage userEmail={userEmail} selectedGoal={progress.learningGoal} soundEffectsEnabled={soundEffectsEnabled} onBack={() => setView('home')} onSelectGoal={(goal) => dispatch(setLearningGoal(goal))} onToggleSound={toggleSoundEffects} onSignIn={openSignIn} onSignOut={signOut} />}
      {view === 'about' && <AboutPage lessonCount={lessons.length} wordCount={exerciseCount} onBack={() => setView('home')} />}
      {view === 'help' && <HelpPage onBack={() => setView('home')} onOpenSettings={openSettings} />}
      {view === 'practice' && activeLesson && practiceLesson && <Practice lesson={practiceLesson} wordIndex={wordIndex} exerciseType={exerciseType} selected={selectedAnswer} selectedOption={selectedOption} wordPool={wordPool} hearts={progress.hearts} onAnswer={chooseAnswer} onCheck={checkAnswer} onContinue={continuePractice} onExit={backToHome} />}
      {view === 'review' && activeLesson && practiceLesson && <Practice lesson={practiceLesson} wordIndex={wordIndex} exerciseType={exerciseType} selected={selectedAnswer} selectedOption={selectedOption} wordPool={wordPool} hearts={progress.hearts} onAnswer={chooseAnswer} onCheck={checkAnswer} onContinue={continueReview} onExit={backToHome} />}
      {view === 'sentence' && activeLesson && <SentencePractice lesson={activeLesson} hearts={progress.hearts} onAnswer={recordSentenceAnswer} onComplete={() => setView('exam')} onExit={backToHome} />}
      {view === 'exam' && activeLesson && <LessonExam key={examRound} lesson={activeLesson} hearts={progress.hearts} round={examRound} onComplete={completeLessonExam} onRetry={retryLessonExam} onFail={failLessonExam} onExit={backToHome} />}
      {view === 'complete' && <Complete correct={correctAnswers} total={(practiceLesson?.words.length || 0) + (activeLesson?.words.filter((word) => word.context).length || 0) || activeLesson?.words.length || 5} passed={lessonPassed} onContinue={backToHome} onPracticeAgain={practiceAgain} />}
      {view === 'review-complete' && <ReviewComplete reviewed={activeLesson?.words.length || 0} onBack={backToHome} />}
    </main>
    {progress.hearts === 0 && <button className="hearts-empty" onClick={() => dispatch(restoreHearts())}><Heart size={16} /> হার্ট আবার পূরণ করুন</button>}
    {authOpen && <AuthDialog email={authEmail} message={authMessage} userEmail={userEmail} onEmailChange={setAuthEmail} onSubmit={sendMagicLink} onGoogleSignIn={signInWithGoogle} onClose={() => setAuthOpen(false)} onSignOut={signOut} />}
    {onboardingOpen && <Onboarding selectedGoal={onboardingGoal} onSelect={setOnboardingGoal} onFinish={finishOnboarding} />}
  </div>;
}
