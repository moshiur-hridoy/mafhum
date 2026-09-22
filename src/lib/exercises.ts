import type { Word } from '../types';

/**
 * Keep meaning distractors inside a small semantic neighbourhood instead of
 * mixing unrelated words from the whole curriculum. The ids are the stable
 * 125-word curriculum ids; Supabase rows use the same word-N convention.
 */
export function semanticGroupForWordId(id: string | number): string {
  const value = Number(String(id).replace(/^word-/, ''));
  if (value <= 9) return 'demonstratives-and-relatives';
  if (value <= 18) return 'space-and-direction';
  if (value <= 25) return 'core-nouns';
  if (value <= 32) return 'time-and-abstract-nouns';
  if (value <= 42) return 'prepositions';
  if (value <= 51) return 'question-words';
  if (value <= 59) return 'particles-and-negation';
  if (value <= 73) return 'people-and-things';
  if (value <= 91) return 'actions';
  if (value <= 100) return 'pronouns';
  return 'common-expressions';
}

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
const displayOption = (value: string) => value.match(/\(([^()]*)\)\s*$/)?.[1] || value;

const uniqueExcluding = (values: string[], answer: string) => [...new Map(values.map((value) => [normalize(value), value])).values()]
  .filter((value) => normalize(value) !== normalize(answer));

const shuffle = <T,>(values: T[]) => values
  .map((value) => ({ value, sort: Math.random() }))
  .sort((a, b) => a.sort - b.sort)
  .map(({ value }) => value);

export function getMeaningOptions(word: Word, wordPool: Word[]): string[] {
  const group = word.optionGroup || semanticGroupForWordId(word.id);
  const curatedOptions = uniqueExcluding((word.options || []).map(displayOption), word.bengaliMeaning);
  if (curatedOptions.length >= 3) return shuffle([word.bengaliMeaning, ...curatedOptions.slice(0, 3)]);

  const relatedMeanings = wordPool
    .filter((item) => item.id !== word.id && (item.optionGroup || semanticGroupForWordId(item.id)) === group)
    .map((item) => item.bengaliMeaning);
  const fallbackMeanings = wordPool.filter((item) => item.id !== word.id).map((item) => item.bengaliMeaning);
  const distractors = uniqueExcluding([...curatedOptions, ...relatedMeanings, ...fallbackMeanings], word.bengaliMeaning).slice(0, 3);

  return shuffle([word.bengaliMeaning, ...distractors]);
}
