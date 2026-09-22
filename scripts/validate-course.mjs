import { readFile } from 'node:fs/promises';

const course = JSON.parse(await readFile(new URL('../src/data/course.json', import.meta.url), 'utf8'));
const words = course.lessons.flatMap((lesson) => lesson.words);

function groupFor(id) {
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
}

const meaningOf = (value) => value.match(/\(([^()]*)\)\s*$/)?.[1] || value;
const normalized = (value) => value.trim().replace(/\s+/g, ' ');
const normalizeArabic = (value) => value.normalize('NFD').replace(/[\u0640\p{M}]/gu, '');
const failures = [];

if (course.lessons.length !== 25) failures.push(`expected 25 lessons, found ${course.lessons.length}`);
if (words.length !== 125) failures.push(`expected 125 words, found ${words.length}`);
for (const lesson of course.lessons) {
  if (lesson.words.length !== 5) failures.push(`lesson-${lesson.id} should contain exactly 5 words, found ${lesson.words.length}`);
}
if (new Set(words.map((word) => word.id)).size !== words.length) failures.push('word IDs must be unique');
for (const word of words) {
  const correct = meaningOf(word.correct_meaning);
  const related = words
    .filter((candidate) => candidate.id !== word.id && groupFor(candidate.id) === groupFor(word.id))
    .map((candidate) => meaningOf(candidate.correct_meaning));
  const options = [...new Set(related.map(normalized).filter((value) => value !== normalized(correct)))];
  if (options.length < 3) failures.push(`word-${word.id} has only ${options.length} semantic distractors`);
  const suppliedOptions = (word.options || []).map(meaningOf).map(normalized);
  if (suppliedOptions.length !== 3) failures.push(`word-${word.id} should have exactly 3 supplied distractors`);
  if (new Set(suppliedOptions).size !== suppliedOptions.length) failures.push(`word-${word.id} has duplicate supplied distractors`);
  if (suppliedOptions.includes(normalized(correct))) failures.push(`word-${word.id} repeats the correct answer in its distractors`);
  if (word.example) {
    if (!word.example.translation_bn || !word.example.translation_en) failures.push(`word-${word.id} context needs Bangla and English translations`);
    const targets = word.arabic.split('/').map((target) => normalizeArabic(target.trim()));
    if (!targets.some((target) => normalizeArabic(word.example.arabic).includes(target))) failures.push(`word-${word.id} target is absent from its Arabic context`);
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const contexts = words.filter((word) => word.example).length;
console.log(`Course content valid: ${course.lessons.length} lessons, ${words.length} words, ${contexts} bilingual contexts; other word rows remain reviewable in Supabase.`);
