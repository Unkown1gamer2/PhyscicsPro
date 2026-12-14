# Copilot Instructions for Physics Pro

## Project shape
- This is a static HTML/vanilla-JS web app, not a framework app. The main entry points are top-level pages such as `index.html`, `videos.html`, `past-papers.html`, `multi-learn-hub.html`, and `multi-learn-player.html`.
- The Node/Express server in `server/index.js` serves the root app and explicit route aliases (`/`, `/login`, `/demo`, `/past-papers`, `/multi-learn`, `/videos`, `/exam-questions`, `/quick-learn`, `/notes`, `/progress`). Keep route names aligned with the actual HTML filenames.
- Shared UI is injected at runtime: `assets/js/script.js` loads `components/header.html` and `components/footer.html` into `#navigation` and `#footer` during `DOMContentLoaded`.
- Styling is primarily Tailwind via CDN plus custom CSS in `assets/css/style.css`; each page includes its own `<script type="module" src="assets/js/...">` after the markup.

## Data flow and conventions
- Most content is data-driven JSON loaded over `fetch()`, not hardcoded in the page: `assets/videos-data.json` drives the video library, `assets/multi-learn-questions.json` drives question packs, and pages read/write `localStorage` for theme/progress/timers.
- Follow the existing pattern: page script initializes on `document.addEventListener('DOMContentLoaded', ...)`, fetches JSON, then renders DOM elements with `createElement` or `innerHTML`.
- `multi-learn-player.js` is the reference implementation for content lookup: it reads `?videoId=...`, matches against `page_url` suffixes in `videos-data.json`, then finds the corresponding question pack by `item.id === currentVideoId`.
- `multi-learn-hub.js` groups content by `main_topic` and `sub_topic` before rendering accordion cards; preserve that structure when adding new learning content.

## Workflow
- Run the app with `npm install` once, then `npm start` (or `npm run dev`), which starts the Express server on port 5000.
- There is no test runner or build pipeline in `package.json`; validation is primarily manual browser verification and static code checks.
- If you add a new page or route, update both the HTML file and the Express route list in `server/index.js` so the server can serve it correctly.
- If you change shared UI or theme behavior, edit `assets/js/script.js` and the matching header/footer markup; other pages rely on the shared initialization.

## Project-specific patterns
- Use ES modules (`import`/`export`) in scripts when needed, but keep page scripts simple and DOM-centric; do not introduce a framework or build step unless the project explicitly requires it.
- Preserve the app’s “static site + JSON data + localStorage state” architecture. The product is content-heavy and intentionally simple rather than API-driven.
- Prefer consistent IDs and `data-testid` attributes when adding interactive controls, because repeated UI patterns across the site rely on them (`theme-toggle`, `timer-icon`, `button-signout`, etc.).

## Examples to follow
- `assets/js/script.js`: shared app setup, theme toggle, timer, shared navigation behavior.
- `assets/js/multi-learn-hub.js`: content grouping and navigation from topic tree to player page.
- `assets/js/multi-learn-player.js`: fetch media + question data, render answer logic, persist progress to `localStorage`.
- `assets/videos-data.json` and `assets/multi-learn-questions.json`: canonical source data; keep IDs and topic names consistent with page URLs and question keys.
