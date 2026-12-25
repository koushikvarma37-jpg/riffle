# Riffle

Turns words, one photo, or a first and last photo into a short film.

| Model | Cost | Limits |
| --- | --- | --- |
| Wan 2.2 (Apache 2.0) on Hugging Face's shared GPUs | Free | About 2 GPU minutes a day per visitor, 5 with a free account. Up to 5 s, 480p, no sound. The app must stay open. |
| HappyWan, HappyWan Prime through OpenRouter | From $0.05 a second | Up to 15 s in the app, 1080p, sound. Keeps going if the app closes. |

## Run it

    npm install
    npm run dev        http://localhost:5173
    npm test           limits, keys, refusals, database rules
    npm run desktop    the desktop app

## Put it online

1. `npx vercel login`, then `npx vercel --prod` in this folder.
2. That is enough for the free engine and for people using their own OpenRouter key.
3. Optional, to pay for strangers' HappyWan clips: run `supabase/schema.sql` in Supabase, then add the values from
   `.env.example` in Vercel under Settings, Environment Variables, and deploy again. Without Supabase the server
   refuses to spend your key on anyone but you.

On iPhone: open the site in Safari, tap Share, then Add to Home Screen.

## Before a public launch

- Copy the three Hugging Face Spaces to your own account and set `SPACE_WORDS`, `SPACE_PHOTO` and `SPACE_PAIR`.
  The defaults are other people's demos and can change or disappear.
- Vercel's free plan does not allow ads. Move to a paid plan or another host before turning them on.
- Photos with people go to HappyWan only, because Alibaba screens for nude and sexual edits. Keep that rule.

## Where things are

    src/scene     the flipbook, the landscape and the cyclist, all drawn in code
    src/ui        the screens
    src/lib       free.ts (Wan 2.2), api.ts (HappyWan), people.ts (person check), store.ts (clips on this device)
    server        request checks, spending limits, OpenRouter
    api           the same server on Vercel
    electron      the desktop app
