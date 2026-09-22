import { readFile, writeFile } from 'node:fs/promises';

const course = JSON.parse(await readFile(new URL('../src/data/course.json', import.meta.url), 'utf8'));
const sqlString = (value) => value == null ? 'null' : `'${String(value).replaceAll("'", "''")}'`;
const sqlNumber = (value) => Number.isFinite(value) ? String(value) : 'null';
const sqlArray = (values = []) => `array[${values.map(sqlString).join(', ')}]::text[]`;
const semanticGroup = (id) => {
  if (id <= 9) return 'demonstratives-and-relatives';
  if (id <= 18) return 'space-and-direction';
  if (id <= 25) return 'core-nouns';
  if (id <= 32) return 'time-and-abstract-nouns';
  if (id <= 42) return 'prepositions';
  if (id <= 51) return 'question-words';
  if (id <= 59) return 'particles-and-negation';
  if (id <= 73) return 'people-and-things';
  if (id <= 91) return 'actions';
  if (id <= 100) return 'pronouns';
  return 'common-expressions';
};
const meaningParts = (value) => {
  const match = value.match(/^(.*?)\s*\((.*)\)$/);
  return { meaning: match?.[1] || value, bengaliMeaning: match?.[2] || value };
};
const normalizeArabic = (value) => value.normalize('NFD').replace(/[\u0640\p{M}]/gu, '');
const normalizeMeaning = (value) => value.trim().replace(/\s+/g, ' ');
const contextMatches = (word) => word.example && word.arabic.split('/').some((target) => normalizeArabic(word.example.arabic).includes(normalizeArabic(target.trim())));
const optionsAreValid = (word) => {
  const answer = normalizeMeaning(meaningParts(word.correct_meaning).bengaliMeaning);
  const options = (word.options || []).map((value) => normalizeMeaning(value.match(/\(([^()]*)\)\s*$/)?.[1] || value));
  return options.length === 3 && new Set(options).size === 3 && !options.includes(answer);
};

if (course.lessons.length !== 25 || course.lessons.some((lesson) => lesson.words.length !== 5)) {
  throw new Error('Expected 25 lessons with exactly 5 words each; fix course.json before generating SQL.');
}

const lessonRows = course.lessons.map((lesson) => {
  const lessonWords = lesson.words;
  const verified = lessonWords.every((word) => word.source_page && word.source_word_number && word.example?.translation_bn && word.example?.translation_en && contextMatches(word) && optionsAreValid(word));
  return `  (${[
    sqlString(`foundations-${String(lesson.id).padStart(2, '0')}`),
    sqlNumber(lesson.id),
    sqlString(lesson.title),
    sqlString(lesson.day),
    sqlString(lesson.description || null),
    sqlString(verified ? 'verified' : 'needs_review'),
  ].join(', ')})`;
});

const wordRows = course.lessons.flatMap((lesson) => lesson.words).map((word) => {
  const { meaning, bengaliMeaning } = meaningParts(word.correct_meaning);
  const context = word.example;
  const contextVerified = Boolean(context?.translation_bn && context?.translation_en && contextMatches(word));
  const wordVerified = Boolean(word.source_page && word.source_word_number && word.occurrence_count && word.root && word.part_of_speech && contextVerified && optionsAreValid(word));
  return `  (${[
    sqlString(`word-${word.id}`),
    sqlString(word.arabic),
    sqlString(word.spelling),
    sqlString(meaning),
    sqlString(bengaliMeaning),
    sqlArray(word.options),
    sqlString(word.option_group || semanticGroup(word.id)),
    sqlNumber(word.source_word_number),
    sqlNumber(word.source_page),
    sqlNumber(word.occurrence_count),
    sqlString(word.root),
    sqlString(word.part_of_speech),
    sqlString(word.gender),
    sqlString(word.source || 'understand-quran-125-words'),
    sqlString(context?.arabic),
    sqlString(context?.translation_en || context?.translation),
    sqlString(context?.translation_bn),
    sqlString(context?.translation_en || context?.translation),
    sqlString(context?.reference),
    contextVerified ? 'true' : 'false',
    sqlString(wordVerified ? 'verified' : 'needs_review'),
  ].join(', ')})`;
});

const lessonWordRows = course.lessons.flatMap((lesson) => lesson.words.map((word, index) => (
  `  (${sqlString(`foundations-${String(lesson.id).padStart(2, '0')}`)}, ${sqlString(`word-${word.id}`)}, ${index + 1})`
)));
const lessonIds = course.lessons.map((lesson) => sqlString(`foundations-${String(lesson.id).padStart(2, '0')}`)).join(', ');

const output = `-- Generated from src/data/course.json by scripts/generate-supabase-seed.mjs.
-- Apply supabase/schema.sql first, then run this file in the Supabase SQL Editor.
-- Rows without complete source metadata and a matching bilingual context are marked needs_review.
begin;

insert into public.lessons (id, number, title, subtitle, description, review_status) values
${lessonRows.join(',\n')}
on conflict (id) do update set
  number = excluded.number,
  title = excluded.title,
  subtitle = excluded.subtitle,
  description = excluded.description,
  review_status = excluded.review_status;

insert into public.words (
  id, arabic, transliteration, meaning, bengali_meaning, options, option_group,
  source_word_number, source_page, occurrence_count, root, part_of_speech, gender, source,
  context_arabic, context_translation, context_translation_bn, context_translation_en,
  context_reference, context_verified, review_status
) values
${wordRows.join(',\n')}
on conflict (id) do update set
  arabic = excluded.arabic,
  transliteration = excluded.transliteration,
  meaning = excluded.meaning,
  bengali_meaning = excluded.bengali_meaning,
  options = excluded.options,
  option_group = excluded.option_group,
  source_word_number = excluded.source_word_number,
  source_page = excluded.source_page,
  occurrence_count = excluded.occurrence_count,
  root = excluded.root,
  part_of_speech = excluded.part_of_speech,
  gender = excluded.gender,
  source = excluded.source,
  context_arabic = excluded.context_arabic,
  context_translation = excluded.context_translation,
  context_translation_bn = excluded.context_translation_bn,
  context_translation_en = excluded.context_translation_en,
  context_reference = excluded.context_reference,
  context_verified = excluded.context_verified,
  review_status = excluded.review_status;

delete from public.lesson_words where lesson_id in (${lessonIds});

insert into public.lesson_words (lesson_id, word_id, position) values
${lessonWordRows.join(',\n')};

commit;
`;

await writeFile(new URL('../supabase/seed.sql', import.meta.url), output);
console.log(`Generated SQL seed for ${course.lessons.length} lessons and ${wordRows.length} words (${lessonWordRows.length} ordered lesson links).`);
