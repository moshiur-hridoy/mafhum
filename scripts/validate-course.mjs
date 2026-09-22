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
const failures = [];

if (course.lessons.length !== 25) failures.push(`expected 25 lessons, found ${course.lessons.length}`);
if (words.length !== 125) failures.push(`expected 125 words, found ${words.length}`);
for (const word of words) {
  const correct = meaningOf(word.correct_meaning);
  const related = words
    .filter((candidate) => candidate.id !== word.id && groupFor(candidate.id) === groupFor(word.id))
    .map((candidate) => meaningOf(candidate.correct_meaning));
  const options = [...new Set(related.map(normalized).filter((value) => value !== normalized(correct)))];
  if (options.length < 3) failures.push(`word-${word.id} has only ${options.length} semantic distractors`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(`Course content valid: ${course.lessons.length} lessons, ${words.length} words, 4-option semantic groups ready.`);
