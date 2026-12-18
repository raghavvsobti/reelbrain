# Recap

Share a Reel or a Short. Get the key points. Save them in folders.

## How it works

1. In Instagram or YouTube, tap **Share** and pick **Recap**.
2. Recap adds the link to your queue and closes. You keep scrolling.
3. Open Recap later. Your **Inbox** shows every link, with summaries filling in.
4. Tap **Review**. Read each summary, pick a folder, tap **Save & next**.
5. Find everything again in **Library**, with search.

## Cost: zero

| Part | Service | Cost |
|---|---|---|
| Summaries | Google Gemini or Groq, free tiers | $0, daily limits |
| Storage | On your phone | $0 |
| Android builds | GitHub Actions on a public repo | $0 |
| iOS builds | GitHub Actions, unsigned | $0 (installing needs AltStore or a $99/yr Apple account) |

Pick a provider in Settings.

| | Gemini | Groq |
|---|---|---|
| YouTube | Watches the video from the link | Reads the captions. Fails on videos with none |
| Instagram | Phone downloads the Reel, Gemini watches it | Phone downloads the Reel, Whisper transcribes it |
| Key | aistudio.google.com/apikey | console.groq.com/keys |

If Instagram hides the video, Recap summarizes the caption and says so.

### Instagram not working? Use the video file

Save the Reel to your phone, then either:
- open it in Gallery or Files, tap Share and pick Recap, or
- open Recap and tap **Pick a video from your phone**.

Recap summarizes the file with either provider. Gemini watches the video, and
files over 14 MB go through Gemini's upload API (up to 100 MB). Groq transcribes
the audio and needs files under 25 MB. Recap deletes the video once the notes are ready.

Busy servers (503, 429) are retried three times with growing waits. If the model
stays busy, Recap switches to a lighter fallback model, then reports a clear error.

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
2. Name: `ANDROID_KEYSTORE_BASE64`. Value: the text from `recap.keystore.base64.txt`.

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
    (tabs)/library.tsx folders and search
    (tabs)/settings.tsx provider, key and model dropdown
    review.tsx         step through summaries, save to folder
    shared.tsx         "Added to queue" screen after a share
  src/
    summarize.ts       picks the provider, retries, falls back to a lighter model
    gemini.ts          Gemini calls
    groq.ts            Groq chat and Whisper calls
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
