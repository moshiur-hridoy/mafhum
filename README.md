# মাফহুম — Quran learning webapp

মাফহুম একটি নতুন, web-first Quran vocabulary learning product। লক্ষ্য: Duolingo-এর মতো short lesson, visible progress এবং rewarding practice loop দিয়ে কুরআনের high-frequency Arabic শব্দ শেখানো।

এই project পুরনো `learning-quran` repository থেকে আলাদা এবং নিজস্ব Git repository হিসেবে শুরু হয়েছে। UI-তে familiar learning-product patterns ব্যবহার করা হয়েছে—clear path, XP, streak, hearts, daily goal—কিন্তু visual language নিজস্ব রাখা হয়েছে।

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

তারপর `http://localhost:3000` খুলুন। Supabase keys না দিলেও local prototype চলবে; progress আপাতত Redux + LocalStorage-এ থাকবে।

Content check চালাতে:

```bash
npm run validate:content
```

এটি ২৫টি lesson, ১২৫টি word এবং প্রতিটি meaning exercise-এর semantic ৪-option pool যাচাই করে।

## Supabase setup

1. Supabase-এ নতুন project তৈরি করুন।
2. `.env.local`-এ `VITE_SUPABASE_URL` এবং Supabase-এর publishable key বসান (`VITE_SUPABASE_PUBLISHABLE_KEY`; পুরনো project হলে `VITE_SUPABASE_ANON_KEY`-ও কাজ করবে)।
3. Supabase SQL Editor-এ [`supabase/schema.sql`](supabase/schema.sql) রান করুন।
4. একই editor-এ [`supabase/seed.sql`](supabase/seed.sql) রান করুন—এতে ২৫ lesson এবং ১২৫টি word insert হবে।
5. `audio_url` এবং context columns-এ reviewed content যোগ করুন। Audio চালানোর আগে `audio_verified` এবং context দেখানোর আগে `context_verified`-কে `true` করতে হবে; empty বা unverified content হলে app browser pronunciation fallback বা no-context state ব্যবহার করবে। Quran Foundation-এর word audio path (`wbw/...`) দিলে app সেটিকে `https://audio.qurancdn.com/`-এর সঙ্গে resolve করবে, আর failure হলে browser pronunciation fallback ব্যবহার করবে।
6. Signed-in user থাকলে app progress Supabase-এ load ও sync করবে।
7. Google sign-in চালু করতে Supabase Dashboard-এর Authentication → Providers → Google-এ provider enable করুন। Google Cloud-এর Web OAuth client-এ local origin (`http://localhost:3000`) এবং production origin-কে Authorized JavaScript origins হিসেবে দিন।
8. Supabase Authentication → URL Configuration-এ Site URL production origin দিন এবং app-এর local ও production origins Redirect URLs allow list-এ যোগ করুন। Supabase যে Auth callback URL দেখাবে, সেটিই Google Cloud-এর Authorized redirect URIs-এ বসান।

## Product foundation

- React + TypeScript + Vite
- Redux Toolkit for learning state
- Supabase client, ১২৫-word seed এবং RLS-ready schema
- Word-level mastery history, spaced-review timestamps এবং lesson-attempt tracking
- Review queue, mastery-aware dashboard analytics এবং achievement milestones
- Arabic pronunciation button with verified audio URL support and browser fallback
- Three rotating practice types: meaning, Arabic recall এবং transliteration
- Optional Supabase Google OAuth or magic-link account for cross-device progress loading
- Local-first progress fallback
- Responsive premium dashboard
- Lesson path, XP, streak, hearts, daily goal
- Arabic typography and Bengali-first copy

## Next build slices

1. Curate and verify the 125-word ayah context/audio dataset
2. Add richer exercise variants and adaptive difficulty
3. Add a consent-based social layer only if the product needs it
