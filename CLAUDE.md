# whoami - Srushti's Personal Portfolio & Blog

## Project Overview
Static personal portfolio site hosted on GitHub Pages at **https://srushtichaukhande.dev** (custom domain via the `CNAME` file; `awe-srush.github.io/whoami/` redirects there). Domain registered at Cloudflare Registrar; DNS at Cloudflare with records set to "DNS only" (grey cloud) so GitHub can issue the HTTPS certificate. Built with vanilla HTML/CSS/JS, no build tools or frameworks.

## Architecture
- **Static site** on GitHub Pages, repo: `awe-srush/whoami`, branch: `main`
- **No build step** - all HTML/CSS/JS files served directly (except `desk/`, a separate app)
- **Admin CMS** (`admin.html`) - custom blog publishing system using GitHub API

## Pages
- `index.html` - Home. Hero (animated SVG girl + orbits, name in Cedarville Cursive), then About / Current Projects / My Timeline / Skills in a `.col` text column. Skills section ends with a "currently on repeat" YouTube embed (`figure.on-repeat`, youtube-nocookie iframe 200x200 (YouTube's minimum; must stay visible, never hide it), `start=0&end=30&enablejsapi=1`; `song.js` starts it with sound on the first click/tap/keypress anywhere on the page; song: Ariana Grande "like i do", official Topic upload, video id `Pjq0RF3og-4`). Current Projects = `.flight` list (no pictures): `.fl-item`s alternate left/right, `home.js` draws a winding path around them and a broom (girl riding it) flies it on scroll; My Timeline = `ol.timeline` zig-zag from UW M.S. (top) to AKTU B.Tech (bottom), entries glide in via `home.js`, full bullets inside `<details>`
- `blog.html` (served at **/blog**) - "Writing" page (nav label "Blog"), in its own **pixel-art theme** (`<body class="theme-pixel">`, see below). Navy speech-bubble header (`.px-bubble`, mustard Pixelify Sans "Writing" + VT323 lede "posts organized by categories of my mind." + `.px-aside` "no AI was harmed in the making of these write-ups."), then ONE pixel `.bookcase` with a `section.shelf` per category, top to bottom: **Empirical Department** (`ul.books#posts-empirical`), **Mindfulness** (`#posts-mindfulness`), **How to do Life** (`#posts-life`). The case has a wood crown board with swaying pixel dandelions (`.bloom[data-sprite=flower|puff|bud][data-stem=N]`), drifting `.seed`s and a smooth SVG black cat (`.cat-run > .cat-flip > svg.cat`) driven by `cat.js`: wanders to random spots, then sits / crouch-stretches / looks about (classes `.is-walking/.is-sitting/.is-stretching/.is-looking/.is-hopping`, poses in CSS), hops over dandelions in her path, says "mrrp" (`.cat-say`) on hover; each shelf is a dark `.bookcase-bay` whose brass `h2.shelf-plate` (category name) hangs on two chains at the top, above its books, then a pile of flat books (`a.book.book--{clay|slate|olive|ink|paper}`, newest on top, `--h` = width, `--w` = offset; title in Newsreader serif for legibility, dek in `.book-slip` VT323) under a dashed ghost book ("still being written…" / "still steeping…" / "still figuring it out…"); empty shelves show a potted dandelion (`.shelf-pot[data-sprite=pot]`, hidden once the shelf has a book); a plain `.shelf-board` underneath; `.bookcase-plinth` with more dandelions. Add a new `section.shelf` (and an admin `<option>` whose value matches its `posts-<value>` id) per new category
- `finding-bugs-that-dont-crash.html` (Blog #2), `the-case-of-the-vanishing-memory.html` (Blog #1) - posts
- `studio.html` (served at **/studio**) - public writing room: `space.js` deep-space canvas (Milky Way, planet rim bottom-right, shooting stars, the girl launched off the rim tumbling away), glass writing page (`studio.css`, Fraunces + Source Serif 4), `studio.js` editor. Not linked from the site; `noindex`
- `admin.html` - OLD token-based CMS editor, superseded by the desk (delete once the desk has published a real post) (Notion-style slash menu + floating toolbar); its own teal styling, not the site theme
- `build-logs.html` - OLD, superseded by blog.html (can delete)

## Design System (ported from `../anon-blog/design-handoff/`, see its PROMPT.md)
- **Feel**: quiet, warm, bookish; faint ink drawings in the margins; content first
- **Colors**: CSS vars on `:root` in `styles.css`: `--paper #F4EFE5`, `--paper-deep`, `--ink #3A3936`, `--ink-muted`, `--clay #CA7B5D` (one accent), `--clay-deep`, `--olive`, `--slate`. Dark theme under `:root[data-theme="dark"]` + `prefers-color-scheme` fallback
- **Fonts**: Cedarville Cursive (`--hand`, ONLY hero title/aside + listing page titles), Newsreader (`--serif`, everything else), JetBrains Mono (`--mono`, small UI 12-13px)
- **Theme**: `theme.js` in `<head>` sets `html[data-theme]` to the page's default on every load: dark where `<html data-default-theme="dark">` (Writing page, posts, admin post template), light otherwise (home). Moon/sun toggle in nav switches the current page only; nothing is saved (no localStorage, no system-setting follow)
- **Background**: `background.js` draws one fixed `<canvas id="bg">` (contours, gears, motes, margin notes in `NOTE_TEXT`, Bayes sketch in `.bayes-slot`). Hooks: `[data-column]` (text column), `.hero-inner`, `[data-orbit]` dots
- **Cards**: `writing.js` (seeded watercolour covers for `.card-cover[data-seed]`) is no longer loaded by any page
- **Posts**: same world as the Writing page via `<body class="theme-pixel theme-post">`: light-brown paper + static `canvas#solar` (`solar.js`), the post on a solid page card (`article.post`, 3px brown edge, pixel drop shadow) with pixel dandelions on its top edge (`.post-blooms`, drawn by `pixel.js`). Header is a full-width navy `.px-bubble.post-bubble` (small-caps `.post-meta`: shelf tag, date, Blog #N; mustard `.post-title`; italic `.post-dek`). **Post type is serif, no pixel fonts**: Fraunces (`--head-serif`) for title/h2/h3/comments heading, Source Serif 4 (`--read-serif`) for body `.prose`, meta, dek, TOC, button. h2 gets a clay pixel marker; inline code as clay chips, `pre` as a navy terminal window with three dots; square pixel list bullets. LessWrong-style contents rail pinned far left (`aside.toc`, `post.js` marks the current section + read time), giscus comments, `.px-btn` "← back to the bookshelf"
- **Nav**: girl icon + name left; About, Blog (→ /blog) + theme toggle right. Post pages' "← back to the bookshelf" also goes to /blog. Socials live in the about section and footer
- **Pixel theme (Writing page only)**: light-brown paper `--paper #E6D8BF` (dark: night `#1E1D29`); `solar.js` draws `canvas#solar` (replaces `background.js` there) ONCE, static and sharp at device resolution: the solar system with the sun top-right and orbits sweeping across the page. Light: faint hairline orbits and muted planets on paper. Dark: starry space, glowing sun, planets in colour. Redraws on resize / theme change. `pixel.js` turns `[data-sprite]` character maps into crisp SVG and draws the dandelion/pot sprites and generates the pixel wood textures (`--wood`, `--wood-back`) on `.bookcase`. Fonts: Pixelify Sans + VT323 (loaded on that page only)
- `.nojekyll` present (plain HTML site, no Jekyll)

## Post Template
Generated by `buildPostHTML()` in `admin.html`, which mirrors the hand-written post pages. TOC is built from `<h2>` headings.

## The desk (`desk/`, https://write.srushtichaukhande.dev)
Srushti's private writing page; not linked from the site. The one part of the repo WITH a build step (Vite + React + TipTap 3) and a server (Cloudflare Worker, free plan). Setup, secrets, tests: `desk/README.md`.
- **Sign-in**: 8-digit code emailed to the `OWNER_EMAIL` secret only; session cookie for 30 days (`worker/auth.ts`)
- **Page**: white dotted page, pushpin, yellow ruler toolbar, drafts as pinned cards; the night sky behind it all is the studio's `space.js`, imported from the repo root. Fraunces + Source Serif 4 (no handwriting fonts). Code windows (`CodeWindow.tsx`), photos, stickers, highlighter, `/` menu (blocks + links to other posts)
- **Drafts** in D1, pictures in KV; saves carry a `rev`, so an old window can't overwrite newer words; unsaved words are kept in localStorage
- **Publishing**: `worker/render.ts` (JSON → allow-listed HTML) and `worker/compose.ts` (same job as `tools/publish.py`: newest post as template + book in `blog.html`), one commit via `worker/github.ts`. Posts carry `<meta name="desk-page">`; the desk only ever overwrites pages with its own id there. If a post's markup changes (`.prose`, `.toc-nav`, `.post-meta`, `.post-title`, `.post-dek`, `ul.books#posts-*`), run `npm test` in `desk/`
- **Site side**: `.term`, `.photo`, `.sticker`, `mark.hl-*`, `hr.wavy` styles at the end of `styles.css`; `assets/stickers/`; copy buttons in `post.js`. New shelf = also add it to `SHELVES` in `desk/shared/types.ts`

## Writing & publishing (studio → tools/publish.py)
The public studio still works for visitors and as a second route.
- **Studio** (`/studio`): anyone can write; drafts autosave in that browser's IndexedDB (db `studio`, stores `drafts`, `meta`), never uploaded. Drafts list at `#/`, a draft at `#/d/<id>`. Editor: `/` slash menu (H2, H3, text, lists, quote, code, divider, table, image), selection toolbar, markdown shortcuts at line start (`# `, `## `, `- `, `1. `, `> `, ` ``` ` + Enter, `---` + Enter), ⌘K link, ⌘S save, paste from Docs/Word cleaned, images resized in-browser (max 1600px) and kept inside the draft as data URIs. **Download .docx** for everyone (lazy-loads `docx@9.17.0` IIFE from jsDelivr).
- **Srushti's browser**: open `/studio?me` once (remembered in localStorage `studio:me`; `?me=off` undoes). Adds **Save for publishing**: writes `<slug>.json` ({title, words, updated, studioId, html}) into a folder she picks once (the repo's `drafts/`, gitignored) via the File System Access API (Chrome); other browsers download the JSON instead.
- **Publishing (done with Claude)**: `python3 tools/publish.py drafts/<slug>.json --shelf empirical|mindfulness|life --desc "..." [--date "Month YYYY"] [--number N] [--slug s] [--title t] [--force]`. Builds `<slug>.html` from the newest other post (so it tracks the current post design), images → `assets/posts/<slug>/fig-N.ext`, H2 ids + contents rail, external links new tab, book added to the top of `ul.books#posts-<shelf>` in `blog.html` (colour `SPINES[number % 5]`, size from a hash of the slug). Next Blog # is automatic; republishing (`--force`) keeps the number and replaces the book. It never commits: preview locally, then commit + push.

## Comment System
- giscus (GitHub Discussions in `awe-srush/whoami`, category "Announcements"); commenters sign in with GitHub
- `comments.js` injects giscus into `.giscus` on post pages, mapping = specific term from the path without `.html` (so `/post` and `/post.html` share one thread), follows the theme toggle
- `giscus-light.css` / `giscus-dark.css`: custom themes matching the post page card (navy buttons, mustard text, Source Serif 4), only applied on the live https site (giscus fetches them by URL, resolved relative to the page)
- `script.js` (old localStorage comments) is no longer loaded by any page

## Admin CMS (`admin.html`)
- Auth: GitHub Personal Access Token stored in localStorage (needs Contents read/write permission on `awe-srush/whoami`)
- **Slash menu** (`/`): H1, H2, H3, Paragraph, Bulleted/Numbered List, Blockquote, Code Block, Divider, Table, Image
- **Floating toolbar** (on text select): Bold, Italic, Strikethrough, Link, Code, H1/H2/H3/P
- **Table**: Custom row/col count on insert, right-click context menu for add/delete rows/cols
- **Image**: Uploads to `assets/` via GitHub API, inserts `<img>` tag
- **Preview**: Opens styled preview in new tab with `<base>` tag for relative paths
- **Publish**: Commits post HTML + inserts a `.book` (href `/<slug>`) into the chosen category's `ul.books#posts-<category>` (Category select: empirical / mindfulness / life) on technical-posts.html (category select has only "Technical Posts" for now) via GitHub API ("Blog #" field = card number)

## Cache Busting
CSS is linked as `styles.css?v=23` across all pages. Bump version when making CSS changes.

## Clean URLs
GitHub Pages serves `/name` from `name.html`, so every internal link is extension-less and root-relative: `/` (home), `/blog`, `/<post-slug>`. Files on disk keep `.html`. `technical-posts.html` is now only a redirect stub to `/blog` for old links. Local preview with `python3 -m http.server` does NOT resolve `/blog`-style links (use `npx serve`, which does).

## Key Conventions
- Post bodies use `.prose`; the Writing listing uses `.books` / `.book`
- GoatCounter analytics on all public pages
- Internal links: `/`, `/blog`, `/<slug>` (never `something.html`)
- All external links: `target="_blank" rel="noreferrer"`
