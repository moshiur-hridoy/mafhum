import { supabase } from './supabase';
import type { ProgressState } from '../store';
import type { LessonAttempt, WordProgress } from '../types';

export async function loadRemoteProgress(): Promise<Partial<ProgressState> | null> {
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: base }, { data: wordRows }, { data: attemptRows }] = await Promise.all([
    supabase.from('user_progress').select('xp, streak, hearts, completed_lessons, daily_answers, last_active_date, learning_goal').eq('user_id', user.id).maybeSingle(),
    supabase.from('word_progress').select('word_id, lesson_id, stage, correct_count, incorrect_count, repetitions, interval_days, next_review_at, last_reviewed_at').eq('user_id', user.id),
    supabase.from('lesson_attempts').select('id, lesson_id, passed, total_words, correct_words, mistakes, accuracy, xp_earned, completed_at').eq('user_id', user.id).order('completed_at'),
  ]);
  if (!base && !wordRows?.length && !attemptRows?.length) return null;

  const wordProgress: Record<string, WordProgress> = Object.fromEntries((wordRows || []).map((word) => [word.word_id, {
    wordId: word.word_id,
    lessonId: word.lesson_id,
    stage: word.stage,
    correctCount: word.correct_count,
    incorrectCount: word.incorrect_count,
    repetitions: word.repetitions,
    intervalDays: word.interval_days,
    nextReviewAt: word.next_review_at,
    lastReviewedAt: word.last_reviewed_at,
  }]));
  const lessonAttempts: LessonAttempt[] = (attemptRows || []).map((attempt) => ({
    id: attempt.id,
    lessonId: attempt.lesson_id,
    passed: attempt.passed,
    totalWords: attempt.total_words,
    correctWords: attempt.correct_words,
    mistakes: attempt.mistakes,
    accuracy: attempt.accuracy,
    xpEarned: attempt.xp_earned,
    completedAt: attempt.completed_at,
  }));
  return {
    xp: base?.xp,
    streak: base?.streak,
    hearts: base?.hearts,
    completedLessons: base?.completed_lessons,
    dailyAnswers: base?.daily_answers,
    lastActiveDate: base?.last_active_date || null,
    learningGoal: base?.learning_goal || null,
    wordProgress,
    lessonAttempts,
  };
}

export async function syncProgress(progress: ProgressState) {
  if (!supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('user_progress').upsert({
    user_id: user.id,
    xp: progress.xp,
    streak: progress.streak,
    hearts: progress.hearts,
    completed_lessons: progress.completedLessons,
    daily_answers: progress.dailyAnswers,
    last_active_date: progress.lastActiveDate,
    learning_goal: progress.learningGoal,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });

  const wordRows = Object.values(progress.wordProgress).map((word) => ({
    user_id: user.id,
    word_id: word.wordId,
    lesson_id: word.lessonId,
    stage: word.stage,
    correct_count: word.correctCount,
    incorrect_count: word.incorrectCount,
    repetitions: word.repetitions,
    interval_days: word.intervalDays,
    next_review_at: word.nextReviewAt,
    last_reviewed_at: word.lastReviewedAt,
  }));
  if (wordRows.length) await supabase.from('word_progress').upsert(wordRows, { onConflict: 'user_id,word_id' });

  const attemptRows = progress.lessonAttempts.map((attempt) => ({
    id: attempt.id,
    user_id: user.id,
    lesson_id: attempt.lessonId,
    passed: attempt.passed,
    total_words: attempt.totalWords,
    correct_words: attempt.correctWords,
    mistakes: attempt.mistakes,
    accuracy: attempt.accuracy,
    xp_earned: attempt.xpEarned,
    completed_at: attempt.completedAt,
  }));
  if (attemptRows.length) await supabase.from('lesson_attempts').upsert(attemptRows, { onConflict: 'id' });
}
