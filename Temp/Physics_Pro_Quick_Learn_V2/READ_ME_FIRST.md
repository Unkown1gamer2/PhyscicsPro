# Physics Pro — Quick Learn V2: Short videos, widescreen player

## What changed

The previous prototype used a **portrait 9:16 Shorts-style phone frame** but populated it with clips from landscape videos. V2 fixes the mismatch:

- A **responsive 16:9 landscape player** with right-side up/down arrows, keyboard navigation and mobile touch gestures outside the YouTube iframe.
- A mixed feed with **All / Year 1 / Year 2 / Options** and topic filtering.
- **14 curated standalone short YouTube lessons**, mostly about 4–6 minutes long (shortest 3:40; longest 6:59). No chopped-up 15-minute video chapters and no claim that these are native Shorts.
- **7 original topic-aligned quiz checkpoints**, inserted after every two videos. Quizzes are *not* yet checked against the exact video transcripts.
- A separate widescreen quiz layout (2-column options on desktop, single-column on mobile), rather than trying to squeeze the questions into a phone frame.
- An automated importer that finds **short standalone videos from YouTube channels and playlists**, rather than requiring portrait Shorts.

The source catalogue is derived from publicly indexed YouTube links on https://inklearning.co.uk/physics/videos/ (InkPhysics) plus two ZPhysics videos. These video URLs, their stated lengths and topic descriptions were checked against the index, but **the actual YouTube embeds were NOT successfully played in this environment**. The site may still encounter unavailable, region-restricted or embedding-disabled videos; the player offers an external YouTube fallback. Review the exact videos before treating them as published educational content.

## Install into the existing Physics Pro project

1. **Back up the project** before overwriting any Quick Learn files.
2. Extract this ZIP into a separate temporary directory.
3. Give VS Code AI the `VSCODE_AI_INTEGRATION_PROMPT.txt` from this package and the extracted files.
4. Let VS Code AI replace **only Quick Learn-specific** HTML, CSS, JS, data, tools and tests. Do not touch shared header/footer/navigation, Notes, Videos, MultiLearn, etc.
5. Open the existing `http://localhost:5000/quick-learn` route, test at desktop and mobile sizes, and check YouTube playback for the first few videos.
6. Before a public launch, review all quiz answers against the actual video content, and remove or replace anything that fails playback or topic suitability.

## Automate adding more short videos

From your project root:

```bash
python -m pip install -r tools/requirements.txt
python tools/import_videos.py --max-videos 100 --min-duration 60 --max-duration 420 --transcripts
```

The importer reads `assets/data/quick-learn/sources.json`, currently configured with InkPhysics, ZPhysics, Physics Online and Science Shorts channel pages. It uses `yt-dlp` to retrieve video metadata, ignores known long videos, avoids duplicate IDs, attempts to classify topics and stages new candidates in `review_queue.json`. It does **not** download video files or publish unreviewed candidates. Some channels may block extraction; failures are reported rather than hidden.

For optional transcript-grounded AI quiz drafts (requires an API key and incurs API costs):

```bash
python tools/import_videos.py --max-videos 100 --transcripts --ai
```

Never put your API key in website files or Git. `OPENAI_API_KEY` must be set as a terminal environment variable. This step is optional and depends on accessible transcripts.

To publish a candidate, review the video itself, confirm its duration and AQA relevance, check the quiz and `playbackVerified`, set `approved:true`, then run:

```bash
python tools/publish_reviewed.py
```

**Both landscape and portrait videos are accepted** if they pass review and run 60–420 seconds. The V2 demo entries remain marked `playbackVerified:false` until you test them yourself. No user data is saved beyond the current session.

## Testing and limits

- Python data tests: 5 passed.
- Node frontend smoke test: passed after updating expectations for the 14-video feed.
- JavaScript syntax and Python compilation: passed.
- Chromium screenshot/browser playback: attempted but blocked in this environment; test in your VS Code preview/browser.
- The supplied files are an **integration package**, not a modification of your live website.
- YouTube may set cookies or use similar technologies once loaded. The player asks the user to enable playback before contacting YouTube.
