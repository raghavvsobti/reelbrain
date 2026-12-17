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
| Summaries | Google Gemini API, free tier | $0, daily limits |
| Storage | On your phone | $0 |
| Android builds | GitHub Actions on a public repo | $0 |
| iOS builds | GitHub Actions, unsigned | $0 (installing needs AltStore or a $99/yr Apple account) |

Gemini watches YouTube videos straight from the link. For Instagram, your phone
downloads the public Reel and sends the video to Gemini. If Instagram hides the
video, Recap summarizes the caption and says so.

## First run

1. Install the APK.
2. Open **Settings**, tap **Open Google AI Studio**, create a free key, paste it, tap **Save**.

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
    (tabs)/settings.tsx Gemini key
    review.tsx         step through summaries, save to folder
    shared.tsx         "Added to queue" screen after a share
  src/
    summarize.ts       Gemini calls, Instagram fetch
    store.tsx          local storage and the processing queue
    links.ts           URL parsing
```

## Next

- Google sign-in and cloud sync (Supabase) so the website and phone share notes
- Website on Vercel
