import { lessons as localLessons } from '../data/course';
import { semanticGroupForWordId } from './exercises';
import { supabase } from './supabase';
import type { Lesson, Word } from '../types';

export async function loadLessons(): Promise<Lesson[]> {
  if (!supabase) return localLessons;
  const [{ data: lessonRows, error: lessonError }, { data: linkRows, error: linkError }, { data: wordRows, error: wordError }] = await Promise.all([
    supabase.from('lessons').select('id, number, title, subtitle, review_status').order('number'),
    supabase.from('lesson_words').select('lesson_id, word_id, position').order('position'),
    supabase.from('words').select('id, arabic, transliteration, meaning, bengali_meaning, options, audio_url, audio_verified, occurrence_count, root, part_of_speech, source_word_number, source_page, option_group, context_arabic, context_translation, context_translation_bn, context_translation_en, context_reference, context_verified').order('id'),
  ]);
  if (lessonError || linkError || wordError || !lessonRows?.length || !wordRows?.length) return localLessons;

  const words = new Map<string, Word>(wordRows.map((word): [string, Word] => [word.id, {
    id: word.id,
    arabic: word.arabic,
    transliteration: word.transliteration,
    meaning: word.meaning,
    bengaliMeaning: word.bengali_meaning,
    optionGroup: word.option_group || semanticGroupForWordId(word.id),
    options: word.options || undefined,
    audioUrl: word.audio_verified && word.audio_url ? word.audio_url : undefined,
    occurrenceCount: word.occurrence_count || undefined,
    root: word.root || undefined,
    partOfSpeech: word.part_of_speech || undefined,
    sourceWordNumber: word.source_word_number || undefined,
    sourcePage: word.source_page || undefined,
    context: word.context_verified && word.context_arabic && word.context_translation_bn && word.context_translation_en && word.context_reference ? {
      arabic: word.context_arabic,
      translationBn: word.context_translation_bn,
      translationEn: word.context_translation_en,
      reference: word.context_reference,
    } : undefined,
  }]));
  const links = new Map<string, { word_id: string; position: number }[]>();
  linkRows?.forEach((link) => links.set(link.lesson_id, [...(links.get(link.lesson_id) || []), link]));
  return lessonRows.map((lesson) => ({
    id: lesson.id,
    number: lesson.number,
    title: lesson.title,
    subtitle: lesson.subtitle,
    status: lesson.review_status === 'verified' && lesson.number === 1 ? 'current' : 'locked',
    reviewStatus: lesson.review_status || 'needs_review',
    words: (links.get(lesson.id) || []).sort((a, b) => a.position - b.position).map((link) => words.get(link.word_id)).filter((word): word is Word => Boolean(word)),
  }));
}
