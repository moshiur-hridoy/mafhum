import type { Lesson, Word, WordProgress } from '../types';

export interface ReviewItem {
  word: Word;
  lesson: Lesson;
  progress: WordProgress;
}

export function getDueReviewItems(lessons: Lesson[], wordProgress: Record<string, WordProgress>, now = new Date()): ReviewItem[] {
  return lessons
    .flatMap((lesson) => lesson.words.map((word) => ({ word, lesson, progress: wordProgress[word.id] })))
    .filter((item): item is ReviewItem => Boolean(item.progress))
    .filter((item) => new Date(item.progress.nextReviewAt).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.progress.nextReviewAt).getTime() - new Date(b.progress.nextReviewAt).getTime());
}

export function getLearnedWordCount(wordProgress: Record<string, WordProgress>) {
  return Object.keys(wordProgress).length;
}
