# Supabase curriculum setup

The curriculum uses three editable tables:

- `lessons`: one row per lesson.
- `words`: one row per Arabic word, including Bangla/English meanings, occurrence data, options, and verified Ayah context.
- `lesson_words`: the ordered link between lessons and words. Change `position` to reorder a lesson without duplicating the word.

## Initialize the project

In the Supabase Dashboard for the Mafhum project, open **SQL Editor** and run these files in order:

1. `supabase/schema.sql`
2. `supabase/seed.sql`

The seed is generated from `src/data/course.json`. Regenerate it with `npm run supabase:seed:generate` after editing that file. It upserts lesson and word content and replaces only the ordered links for the `foundations-01` through `foundations-25` course.

The app's anon key is read-only for curriculum data; it cannot create tables or run this import. Do not put a service-role key in the browser app or commit one to the repository. Run the SQL from the signed-in Dashboard SQL Editor.

## Editing and reviewing content

Use **Table Editor** to correct one row at a time. Edit word definitions, answer distractors, and context in `words`; edit lesson title/day metadata in `lessons`; edit word membership/order in `lesson_words`. Ayah translations are separate columns: `context_translation_bn` is shown first, and `context_translation_en` second. Set `context_verified` only after confirming the target word occurs in the Arabic context and both translations refer to that same context.

`review_status` makes unfinished source review visible in the tables. The current local curriculum contains 125 rows and 25 ordered lessons, but only the first five rows have book page/frequency/root metadata and verified bilingual contexts. Other rows are imported as `needs_review`; do not treat them as book-verified. The first five Allah/Satan/Huwa/Hum/Anta context associations have been checked for target-word presence. After correcting rows in Supabase, do not rerun the seed unless you also update `src/data/course.json`, because the seed intentionally mirrors that file.

There is a known source-order mismatch starting at word 6: the book's word 6 is **Anā** (PDF page 13), while the current draft's word 6 is **Ulā'ika**. This is why lesson 2 onward stays locked until its words and mappings are reviewed against the book. The Allah example on the current screen does match its Ayah context: بِاللَّهِ appears in the displayed phrase.
