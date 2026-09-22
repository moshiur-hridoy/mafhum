import { configureStore, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { syncProgress } from './lib/progressSync';
import type { LearningGoal, LessonAttempt, MasteryStage, WordProgress } from './types';

export interface ProgressState {
  xp: number;
  streak: number;
  hearts: number;
  completedLessons: string[];
  dailyAnswers: number;
  lastActiveDate: string | null;
  wordProgress: Record<string, WordProgress>;
  lessonAttempts: LessonAttempt[];
  learningGoal: LearningGoal | null;
}

const blankProgress = (): ProgressState => ({
  xp: 0,
  streak: 1,
  hearts: 5,
  completedLessons: [],
  dailyAnswers: 0,
  lastActiveDate: null,
  wordProgress: {},
  lessonAttempts: [],
  learningGoal: null,
});

const saved = JSON.parse(localStorage.getItem('mafhum-progress') || 'null') as Partial<ProgressState> | null;
const initialState: ProgressState = {
  ...blankProgress(),
  ...saved,
  completedLessons: saved?.completedLessons ?? [],
  wordProgress: saved?.wordProgress ?? {},
  lessonAttempts: saved?.lessonAttempts ?? [],
  learningGoal: saved?.learningGoal ?? null,
};

const intervalFor = (repetitions: number) => [1, 3, 7, 14, 30][Math.min(repetitions - 1, 4)] || 1;
const stageFor = (repetitions: number): MasteryStage => repetitions >= 4 ? 'mastered' : repetitions >= 2 ? 'familiar' : 'learning';
const reviewDate = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const dateKey = (date = new Date()) => date.toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

const touchStreak = (state: ProgressState) => {
  const today = dateKey();
  if (state.lastActiveDate === today) return;
  state.streak = state.lastActiveDate && daysBetween(state.lastActiveDate, today) === 1 ? state.streak + 1 : 1;
  state.lastActiveDate = today;
};

const progressSlice = createSlice({
  name: 'progress',
  initialState,
  reducers: {
    answerQuestion(state, action: PayloadAction<{ correct: boolean; wordId?: string; lessonId?: string }>) {
      touchStreak(state);
      state.dailyAnswers += 1;
      if (action.payload.correct) state.xp += 10;
      else state.hearts = Math.max(0, state.hearts - 1);
      if (action.payload.wordId && action.payload.lessonId) {
        const previous = state.wordProgress[action.payload.wordId] || {
          wordId: action.payload.wordId,
          lessonId: action.payload.lessonId,
          stage: 'new' as MasteryStage,
          correctCount: 0,
          incorrectCount: 0,
          repetitions: 0,
          intervalDays: 1,
          nextReviewAt: new Date().toISOString(),
          lastReviewedAt: null,
        };
        const repetitions = action.payload.correct ? previous.repetitions + 1 : 0;
        const intervalDays = action.payload.correct ? intervalFor(repetitions) : 1;
        state.wordProgress[action.payload.wordId] = {
          ...previous,
          stage: action.payload.correct ? stageFor(repetitions) : 'learning',
          correctCount: previous.correctCount + (action.payload.correct ? 1 : 0),
          incorrectCount: previous.incorrectCount + (action.payload.correct ? 0 : 1),
          repetitions,
          intervalDays,
          nextReviewAt: reviewDate(intervalDays),
          lastReviewedAt: new Date().toISOString(),
        };
      }
    },
    completeLesson(state, action: PayloadAction<string>) {
      if (!state.completedLessons.includes(action.payload)) {
        state.completedLessons.push(action.payload);
        state.xp += 25;
      }
    },
    recordLessonAttempt(state, action: PayloadAction<LessonAttempt>) {
      state.lessonAttempts.push(action.payload);
    },
    setLearningGoal(state, action: PayloadAction<LearningGoal>) {
      state.learningGoal = action.payload;
    },
    replaceProgress(_state, action: PayloadAction<Partial<ProgressState>>) {
      const incoming = action.payload;
      return {
        ...blankProgress(),
        ...incoming,
        xp: typeof incoming.xp === 'number' ? incoming.xp : 0,
        streak: typeof incoming.streak === 'number' ? incoming.streak : 1,
        hearts: typeof incoming.hearts === 'number' ? incoming.hearts : 5,
        dailyAnswers: typeof incoming.dailyAnswers === 'number' ? incoming.dailyAnswers : 0,
        lastActiveDate: incoming.lastActiveDate || null,
        completedLessons: incoming.completedLessons || [],
        wordProgress: incoming.wordProgress || {},
        lessonAttempts: incoming.lessonAttempts || [],
        learningGoal: incoming.learningGoal || null,
      };
    },
    hydrateProgress(state, action: PayloadAction<Partial<ProgressState>>) {
      const remote = action.payload;
      if (typeof remote.xp === 'number') state.xp = Math.max(state.xp, remote.xp);
      if (typeof remote.streak === 'number') state.streak = Math.max(state.streak, remote.streak);
      if (typeof remote.hearts === 'number') state.hearts = remote.hearts;
      if (typeof remote.dailyAnswers === 'number') state.dailyAnswers = Math.max(state.dailyAnswers, remote.dailyAnswers);
      if (remote.lastActiveDate && (!state.lastActiveDate || remote.lastActiveDate > state.lastActiveDate)) state.lastActiveDate = remote.lastActiveDate;
      if (remote.completedLessons) state.completedLessons = [...new Set([...state.completedLessons, ...remote.completedLessons])];
      if (remote.wordProgress) {
        Object.entries(remote.wordProgress).forEach(([wordId, incoming]) => {
          const current = state.wordProgress[wordId];
          const incomingTime = incoming.lastReviewedAt ? new Date(incoming.lastReviewedAt).getTime() : 0;
          const currentTime = current?.lastReviewedAt ? new Date(current.lastReviewedAt).getTime() : 0;
          if (!current || incomingTime >= currentTime) state.wordProgress[wordId] = incoming;
        });
      }
      if (remote.lessonAttempts) {
        const attempts = new Map(state.lessonAttempts.map((attempt) => [attempt.id, attempt]));
        remote.lessonAttempts.forEach((attempt) => attempts.set(attempt.id, attempt));
        state.lessonAttempts = [...attempts.values()].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
      }
      if (remote.learningGoal) state.learningGoal = remote.learningGoal;
    },
    restoreHearts(state) { state.hearts = 5; },
  },
});

export const { answerQuestion, completeLesson, hydrateProgress, recordLessonAttempt, replaceProgress, restoreHearts, setLearningGoal } = progressSlice.actions;
export const store = configureStore({ reducer: { progress: progressSlice.reducer } });
store.subscribe(() => {
  const progress = store.getState().progress;
  localStorage.setItem('mafhum-progress', JSON.stringify(progress));
  void syncProgress(progress);
});
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
