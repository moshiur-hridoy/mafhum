export type PartOfSpeech = 'noun' | 'verb' | 'particle';

export interface Word {
  id: string;
  arabic: string;
  transliteration: string;
  meaning: string;
  bengaliMeaning: string;
  sourceWordNumber?: number;
  sourcePage?: number;
  occurrenceCount?: number;
  root?: string;
  partOfSpeech?: PartOfSpeech;
  options?: string[];
  optionGroup?: string;
  example?: string;
  audioUrl?: string;
  context?: {
    arabic: string;
    translationBn: string;
    translationEn: string;
    reference: string;
  };
  combinations?: string[];
}

export interface Lesson {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  status: 'completed' | 'current' | 'locked';
  reviewStatus?: 'needs_review' | 'verified';
  words: Word[];
}

export type MasteryStage = 'new' | 'learning' | 'familiar' | 'mastered';

export interface WordProgress {
  wordId: string;
  lessonId: string;
  stage: MasteryStage;
  correctCount: number;
  incorrectCount: number;
  repetitions: number;
  intervalDays: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
}

export interface LessonAttempt {
  id: string;
  lessonId: string;
  passed: boolean;
  totalWords: number;
  correctWords: number;
  mistakes: number;
  accuracy: number;
  xpEarned: number;
  completedAt: string;
}

export type LearningGoal = 'understand-quran' | 'daily-five' | 'remember-words';
