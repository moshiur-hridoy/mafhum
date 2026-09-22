import type { Lesson, PartOfSpeech, Word } from '../types';
import rawCourse from './course.json';
import { semanticGroupForWordId } from '../lib/exercises';

const splitMeaning = (value: string) => {
  const match = value.match(/^(.*?)\s*\((.*)\)$/);
  return { meaning: match?.[1] || value, bengaliMeaning: match?.[2] || value };
};

type RawWord = {
  id: number;
  arabic: string;
  spelling: string;
  correct_meaning: string;
  options: string[];
  source_word_number?: number;
  source_page?: number;
  occurrence_count?: number;
  root?: string;
  part_of_speech?: PartOfSpeech;
  option_group?: string;
  example?: {
    arabic: string;
    translation?: string;
    translation_bn?: string;
    translation_en?: string;
    reference: string;
  };
};

type RawLesson = { id: number; day: string; title: string; description?: string; words: RawWord[] };

export const lessons: Lesson[] = (rawCourse.lessons as RawLesson[]).map((lesson) => ({
  id: `foundations-${String(lesson.id).padStart(2, '0')}`,
  number: lesson.id,
  title: lesson.title,
  subtitle: lesson.day,
  status: lesson.id === 1 ? 'current' : 'locked',
  reviewStatus: lesson.words.every((word) => word.source_page && word.source_word_number && word.example?.translation_bn && word.example?.translation_en) ? 'verified' : 'needs_review',
  words: lesson.words.map((word) => ({
    id: `word-${word.id}`,
    arabic: word.arabic,
    transliteration: word.spelling,
    sourceWordNumber: word.source_word_number,
    sourcePage: word.source_page,
    occurrenceCount: word.occurrence_count,
    root: word.root,
    partOfSpeech: word.part_of_speech,
    optionGroup: word.option_group || semanticGroupForWordId(word.id),
    options: word.options,
    ...splitMeaning(word.correct_meaning),
    ...(word.example ? { context: {
      arabic: word.example.arabic,
      translationBn: word.example.translation_bn || '',
      translationEn: word.example.translation_en || word.example.translation || '',
      reference: word.example.reference,
    } } : {}),
  })),
}));
