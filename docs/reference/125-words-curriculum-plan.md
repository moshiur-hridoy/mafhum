# 125-word curriculum plan

Status: discovery plan based on the provided *125 Words of the Qur'an* book. The current app data has not been replaced yet.

## What the book gives us

The book is not only a word list. Each of its 125 profile pages gives Mafhum the ingredients for a richer learning loop:

1. Word identity: Arabic, translation, transliteration, and book order.
2. Importance: the number of Qur'anic occurrences and the cumulative coverage signal.
3. Grammar: root and noun/verb/particle classification.
4. Understanding: a Qur'anic example, word-by-word gloss, and recurring combinations.

The current app only uses a small subset of this information. We should preserve the book's order and verified facts first, then add gamification around them.

## Proposed course structure

Keep the book's 125 words as the source of truth:

- 25 lessons;
- 5 words per lesson;
- 5 course levels/worlds, each containing 5 lessons;
- level names should be assigned after the 125 words are normalized and grouped by the book's grammar/meaning data, instead of guessing from OCR.

Each lesson becomes a multi-stage micro-course. This is the user's requested progression:

### Stage 1 — Vocabulary

Introduce each word before asking the learner to recall it.

- Large Arabic word with audio.
- Bengali meaning, English translation, and transliteration.
- Occurrence badge: “Qur'an-এ X বার”.
- Root and noun/verb/particle badge.
- One short Qur'anic example from the book.
- A visible “শিখে নিন” explanation and an optional hint.

The five words should return in spaced order: first recognition, then a second pass, then a delayed recall pass. A new learner should never be forced to guess an unfamiliar word without a learning cue.

### Stage 2 — Word matching

Move from recognition to recall using the same five words.

- Match Bengali meaning to Arabic.
- Match transliteration to Arabic.
- Use four unique, semantically related options when a multiple-choice exercise is used.
- Keep hints available, but reduce the bonus rather than blocking learning when a hint is used.
- Repeat missed words near the end of the stage.

### Stage 3 — Sentence / Ayah matching

Use the book's example instead of inventing unrelated sentences.

- Find the target word inside the Arabic example.
- Match the short phrase to its translation.
- Match word-by-word glosses in the correct order.
- Show the full ayah reference only after the learner attempts it.
- Allow a partial hint: highlight the target word or reveal one gloss, not the whole answer immediately.

### Stage 4 — Lesson checkpoint

Keep the existing exam idea as the final gate:

- all five words appear in a shuffled matching board;
- one mistake marks the attempt as failed but gives useful feedback;
- a second mistake sends the learner back to practice;
- only a clean pass unlocks the next lesson;
- the result screen shows accuracy, XP, words reviewed, and the next recommended action.

This makes the exam meaningful because the learner has already seen every word in several contexts.

## Target lesson length

The current 5-question flow is too short. The new target should be:

- Vocabulary stage: 15 spaced questions/cards across the five words;
- Word matching stage: 5–8 interactions;
- Sentence stage: 3–5 short ayah interactions;
- Checkpoint: one five-pair exam.

The first two stages should take roughly 2–3 minutes at a normal pace. The full lesson, including sentence practice and the checkpoint, may take 4–6 minutes. This is long enough for memory formation without making one session feel heavy.

## Data model to add

The existing `words` data should be extended with verified source fields:

```ts
type PartOfSpeech = 'noun' | 'verb' | 'particle';

interface SourceWordProfile {
  sourceName: 'understand-quran-125-words';
  sourcePage: number;
  sourceWordNumber: number;
  occurrenceCount: number;
  root?: string;
  partOfSpeech: PartOfSpeech;
  exampleArabic?: string;
  exampleTranslation?: string;
  exampleReference?: string;
  wordByWordGloss?: { arabic: string; translation: string }[];
  combinations?: string[];
  verified: boolean;
}
```

Supabase should store these fields on `words` or in a one-to-one `word_source_profiles` table. A separate source profile keeps the learning content clean and makes future source editions easier to support.

## Source verification rules

OCR is useful for discovery, not for publishing Arabic learning content. Before importing each row:

1. Verify Arabic spelling and diacritics against the PDF.
2. Verify occurrence count, root, and part of speech.
3. Verify the English translation and transliteration.
4. Verify the ayah reference and word-by-word gloss.
5. Add reviewed audio and mark it as verified.
6. Only then publish the row to the app curriculum.

This is especially important for Arabic text, roots, diacritics, and small grammatical particles.

## Gamification and learning psychology

- Give a small completion reward for each stage, with the largest reward for the checkpoint.
- Do not punish a first-time hint with a lost heart; use a smaller XP bonus instead.
- Celebrate a clean recall streak across the five words.
- Bring missed words back within the same lesson before showing the exam.
- After completion, schedule the five words for spaced review at 1, 3, 7, and 14 days.
- Use occurrence count as a “why this matters” signal, not as a ranking pressure.

## Implementation order

1. Normalize and manually verify the 125 book profiles.
2. Add the source fields to the local type/data model and Supabase schema.
3. Replace the current generic 125-word seed with the verified book order.
4. Build the Vocabulary stage with source metadata and hints.
5. Build Word matching and missed-word repetition.
6. Build Sentence/Ayah matching from the verified examples.
7. Connect the existing checkpoint, XP, streak, audio, and spaced-review systems.
8. Run content QA: duplicate options, wrong meanings, Arabic rendering, audio, mobile/desktop layout, and lesson unlock rules.

AI is not required for the first release. The authoritative meaning, grammar, occurrence, and ayah data should come from the verified book. AI can be considered later for generating additional practice variants, but every generated variant should be reviewed before learners see it.
