# Reelbrain

Share a Reel, a Short, a post with slides, a screenshot or an article. Get the key points. Save them in folders.

## How it works

1. In Instagram or YouTube, tap **Share** and pick **Reelbrain**.
2. Reelbrain adds the link to your queue and closes. You keep scrolling.
3. Open Reelbrain later. Your **Inbox** shows every link, with summaries filling in.
4. Tap **Review**. Read each summary, pick a folder, tap **Save & next**.
5. Find everything again in **Library**, with search.

## Cost: zero

| Part | Service | Cost |
|---|---|---|
| Summaries | Gemini, Groq, OpenRouter or Mistral on free tiers | $0, daily limits |
| Storage | On your phone | $0 |
| Android builds | GitHub Actions on a public repo | $0 |
| iOS builds | GitHub Actions, unsigned | $0 (installing needs AltStore or a $99/yr Apple account) |

Pick a provider in Settings.

| Provider | Cost | Reads | Key |
|---|---|---|---|
| Gemini | Free | Watches video, reads pictures | aistudio.google.com/apikey |
| Groq | Free | Captions and audio (Whisper) | console.groq.com/keys |
| OpenRouter | Free models, about 50 requests a day | Captions | openrouter.ai/keys |
| Mistral | Free Experiment plan, phone check, may train on requests | Captions, pictures | console.mistral.ai/api-keys |
| ChatGPT (OpenAI) | Paid, prepaid credit | Captions, pictures | platform.openai.com/api-keys |
| Claude (Anthropic) | Paid, prepaid credit | Captions, pictures | console.anthropic.com/settings/keys |

- Only Gemini watches video. The others read YouTube captions and Reel audio.
- Claude, ChatGPT, OpenRouter and Mistral cannot hear. For Reels and video files they borrow your Gemini key (or Groq key) to listen first. One free Gemini key covers this.
- Each provider has a model dropdown. Tap Refresh list to load the models your key can use.

## What you can share

| Share | What happens |
|---|---|
| Reel, Short, YouTube video, video file | One note from speech, screen text, description and comments |
| Instagram post with slides | Every slide is read in order, video slides too. Log in to Instagram in Settings for this |
| Pictures or screenshots, up to 20 | One note for all of them. Long scrolling screenshots are cut into readable pieces |
| Post or article from another site | The words of the page. Some sites hide them. Then share a screenshot |
| Plain text | A clean note |

Groq and OpenRouter cannot see pictures, so Reelbrain uses your Gemini, Mistral, ChatGPT or Claude key for those.

## Notes

The Notes tab lists every saved note in one table. Tap a column head to sort by title, folder or date. Search covers titles, summaries, points and tags. Folder chips filter the table.

- Create: tap **Write** in the Inbox or **New note** in Notes. Save your words as they are, or tap **Tidy with AI**.
- Read: tap a row.
- Update: open a note and tap the pencil. Edit the title, summary, points, tags, link and folder.
- Delete: open a note and tap the bin. Or long-press rows to select several, then move or delete them together.

## Note versions

One note, several versions. The AI builds each one as a small web page from the finished note, in a style you pick: Fun page, Cheat sheet, Do it with me, Study cards or Magazine.

- Every note starts as a plain note. Tap **Note types** to pick another one. The AI makes it then.
- Change one: tap **Change** and say what you want.
- Edit a style: tap its pencil. Every style is a prompt. Rewrite it, let the AI improve it, or reset it.
- Add your own style, with your own prompt and one of three looks.
- Want one for every new note? Tick it in Settings. You also pick which AI makes them there. Each version costs one AI request.

## What a note costs

Each note shows the tokens it used and the price in US dollars, with one line per version. Settings shows the total. The app reads the token counts from the AI's reply and multiplies them by the list prices in `app/src/cost.ts`. It is an estimate, and it skips discounts. On a free tier you pay nothing. OpenRouter reports its own charge, so that one is exact. A model without a known price shows its tokens and "price unknown".

The code:

- `app/src/styles.ts` holds the starting prompts and the prompt that improves prompts.
- `app/src/page.ts` holds the rules every page follows, and the cleanup.
- `app/src/pageKit.ts` holds the colors, parts, looks and tap behavior.
- `app/src/components/PageView.tsx` shows the page. Pages have no internet access, run only our script, and open only links that were in the note.

## Background work (Android)

Android freezes a hidden app within seconds. While the queue has work, Reelbrain runs a foreground service with a small "Summarizing" notification, so summaries finish while you keep scrolling. A second notification tells you when they are ready. The code is in `app/modules/reelbrain-keep-alive` and `app/src/background.ts`.

## Instagram login

Instagram hides most Reels from visitors without a login. In Settings, tap **Log in to Instagram** and sign in on Instagram's own page. Reelbrain then opens each Reel in a hidden in-app browser with your session and reads the video address from the page. Your password goes to Instagram only. The cookies stay in the phone's WebView.

Instagram's rules forbid automated access. A few Reels a day is low risk, but use a spare account if you worry.

If Instagram hides the video, Reelbrain summarizes the caption and says so.

### Instagram not working? Use the video file

Save the Reel to your phone, then either:
- open it in Gallery or Files, tap Share and pick Reelbrain, or
- open Reelbrain and tap **Pick a video from your phone**.

Reelbrain summarizes the file with either provider. Gemini watches the video, and
files over 14 MB go through Gemini's upload API (up to 100 MB). Groq transcribes
the audio and needs files under 25 MB. Reelbrain deletes the video once the notes are ready.

Busy servers (503, 429) are retried three times with growing waits. If an item still fails because of a busy server or a network drop, Reelbrain retries it again at 2, 5, 15 and 30 minutes while the app is open or when you reopen it. If the model
stays busy, Reelbrain switches to a lighter fallback model, then reports a clear error.

## Download the APK

Every push to `main` builds the APK and updates the **Latest build** release. Open the repo on your phone, tap Releases, download the APK and install it. Push a tag like `v1.0.6` for a versioned release.

## First run

1. Install the APK.
2. Open **Settings**, pick a provider, follow the three steps shown, paste the key, tap **Save**.

The key stays on your phone. It never goes into the APK or the repo.

## Build

GitHub Actions builds a new APK on every push to `main`. Get it from the
**Actions** tab, under **Artifacts**. Push a tag like `v1.0.1` to attach the APK
to a GitHub Release.

### Signing key (do this once)

Every APK must use the same key, or Android refuses to update and you lose your notes.

1. Repo **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `ANDROID_KEYSTORE_BASE64`. Value: the text from `recap-signing-key.txt`.

### iOS

Run **iOS IPA (unsigned)** from the Actions tab. You get an unsigned `.ipa` to
sideload with AltStore or Sideloadly.

### Local dev

```bash
cd app
npm install
npm run web        # browser preview (YouTube only; browsers block Instagram)
npx expo prebuild -p android && npx expo run:android   # needs Android Studio
```

Sharing into the app needs a real build. Expo Go can't receive shares.

## Code map

```
app/
  app/                 screens (Expo Router)
    (tabs)/index.tsx   Inbox: queue, paste box, Review button
    (tabs)/notes.tsx folders and search
    (tabs)/settings.tsx provider, key and model dropdown
    review.tsx         step through summaries, save to folder
    shared.tsx         "Added to queue" screen after a share
  src/
    summarize.ts       picks the provider, retries, falls back to a lighter model
    gemini.ts          Gemini calls
    llm.ts             Chat calls for OpenAI-style APIs and Claude, plus speech-to-text
    youtube.ts         YouTube captions
    instagram.ts       Instagram Reel lookup
    files.ts           copies shared or picked videos into app storage
    retry.ts           retry with backoff, error types
    providers.ts       provider names, key links, setup steps, model lists
    store.tsx          local storage and the processing queue
    links.ts           URL parsing
```

## Next

- Google sign-in and cloud sync (Supabase) so the website and phone share notes
- Website on Vercel

## Website

The marketing site is in `site/`. It is plain HTML and CSS with two scenes: the reel wheel (three.js, `src/wheel.js`) and the sample video (Skia through CanvasKit, `src/jar.js`). `src/data.js` holds the twelve sample reels.

- Change a script: `cd site && npm install && npm run build`. The built files in `site/js` are committed, so hosting needs no build step.
- Refresh the app screenshots: export the app for web, then run `node shots.cjs`.
- Host it: point Vercel at this repo with `site` as the root directory and no framework.
