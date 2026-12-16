# whoami - Srushti's Personal Portfolio & Blog

## Project Overview
Static personal portfolio site hosted on GitHub Pages at `awe-srush.github.io/whoami/`. Built with vanilla HTML/CSS/JS, no build tools or frameworks.

## Architecture
- **Static site** on GitHub Pages, repo: `awe-srush/whoami`, branch: `main`
- **No build step** - all HTML/CSS/JS files served directly
- **Admin CMS** (`admin.html`) - custom blog publishing system using GitHub API

## Pages
- `index.html` - Home. Hero (animated SVG girl + orbits, name in Cedarville Cursive), then About / Current Projects / My Timeline / Skills in a `.col` text column. Current Projects = `.flight` list (no pictures): `.fl-item`s alternate left/right, `home.js` draws a winding path around them and a broom (girl riding it) flies it on scroll; My Timeline = `ol.timeline` zig-zag from UW M.S. (top) to AKTU B.Tech (bottom), entries glide in via `home.js`, full bullets inside `<details>`
- `technical-posts.html` - "Writing" page (nav label "Blog"), in its own **pixel-art theme** (`<body class="theme-pixel">`, see below). Navy speech-bubble header (`.px-bubble`, mustard Pixelify Sans "Writing" + VT323 lede "posts organized by categories of my mind." + `.px-aside` "no AI was harmed in the making of these write-ups."), then ONE pixel `.bookcase` with a `section.shelf` per category, top to bottom: **Empirical Department** (`ul.books#posts-empirical`), **Mindfulness** (`#posts-mindfulness`), **How to do Life** (`#posts-life`). The case has a wood crown board with swaying pixel dandelions (`.bloom[data-sprite=flower|puff|bud][data-stem=N]`), drifting `.seed`s and a smooth SVG black cat (`.cat-run > .cat-flip > svg.cat`) driven by `cat.js`: wanders to random spots, then sits / crouch-stretches / looks about (classes `.is-walking/.is-sitting/.is-stretching/.is-looking/.is-hopping`, poses in CSS), hops over dandelions in her path, says "mrrp" (`.cat-say`) on hover; each shelf is a dark `.bookcase-bay` whose brass `h2.shelf-plate` (category name) hangs on two chains at the top, above its books, then a pile of flat books (`a.book.book--{clay|slate|olive|ink|paper}`, newest on top, `--h` = width, `--w` = offset; title in Newsreader serif for legibility, dek in `.book-slip` VT323) under a dashed ghost book ("still being written…" / "still steeping…" / "still figuring it out…"); empty shelves show a potted dandelion (`.shelf-pot[data-sprite=pot]`, hidden once the shelf has a book); a plain `.shelf-board` underneath; `.bookcase-plinth` with more dandelions. Add a new `section.shelf` (and an admin `<option>` whose value matches its `posts-<value>` id) per new category
- `finding-bugs-that-dont-crash.html` (Blog #2), `the-case-of-the-vanishing-memory.html` (Blog #1) - posts
- `admin.html` - CMS editor (Notion-style slash menu + floating toolbar); its own teal styling, not the site theme
- `build-logs.html` - OLD, superseded by technical-posts.html (can delete)

## Design System (ported from `../anon-blog/design-handoff/`, see its PROMPT.md)
- **Feel**: quiet, warm, bookish; faint ink drawings in the margins; content first
- **Colors**: CSS vars on `:root` in `styles.css`: `--paper #F4EFE5`, `--paper-deep`, `--ink #3A3936`, `--ink-muted`, `--clay #CA7B5D` (one accent), `--clay-deep`, `--olive`, `--slate`. Dark theme under `:root[data-theme="dark"]` + `prefers-color-scheme` fallback
- **Fonts**: Cedarville Cursive (`--hand`, ONLY hero title/aside + listing page titles), Newsreader (`--serif`, everything else), JetBrains Mono (`--mono`, small UI 12-13px)
- **Theme**: `theme.js` in `<head>` sets `html[data-theme]`; moon/sun toggle in nav, saved in localStorage `site:theme`
- **Background**: `background.js` draws one fixed `<canvas id="bg">` (contours, gears, motes, margin notes in `NOTE_TEXT`, Bayes sketch in `.bayes-slot`). Hooks: `[data-column]` (text column), `.hero-inner`, `[data-orbit]` dots
- **Cards**: `writing.js` (seeded watercolour covers for `.card-cover[data-seed]`) is no longer loaded by any page
- **Posts**: notebook-paper page via `<body class="theme-notebook">` (graph grid, clay margin rule, punched holes; same fonts/type as the site) with falling autumn leaves (`leaves.js`, `canvas#leaves`) instead of `background.js`. Centred `.post-layout` article + LessWrong-style contents pinned far left (`aside.toc`: rail with ticks, expands on hover; `post.js` marks the current section + read time), `.post-meta` / `.post-title` / `.post-dek`, body in `.prose`, comments, `← All writing` pill + `.bayes-slot`
- **Nav**: girl icon + name left; About, Blog (→ technical-posts.html) + theme toggle right. Post pages' "← All writing" also goes to technical-posts.html. Socials live in the about section and footer
- **Pixel theme (Writing page only)**: light-brown paper `--paper #E6D8BF` (dark: night `#1E1D29`); `solar.js` draws `canvas#solar` (replaces `background.js` there) ONCE, static and sharp at device resolution: the solar system with the sun top-right and orbits sweeping across the page. Light: faint hairline orbits and muted planets on paper. Dark: starry space, glowing sun, planets in colour. Redraws on resize / theme change. `pixel.js` turns `[data-sprite]` character maps into crisp SVG and draws the dandelion/pot sprites and generates the pixel wood textures (`--wood`, `--wood-back`) on `.bookcase`. Fonts: Pixelify Sans + VT323 (loaded on that page only)
- `.nojekyll` present (plain HTML site, no Jekyll)

## Post Template
Generated by `buildPostHTML()` in `admin.html`, which mirrors the hand-written post pages. TOC is built from `<h2>` headings.

## Comment System
- giscus (GitHub Discussions in `awe-srush/whoami`, category "Announcements"); commenters sign in with GitHub
- `comments.js` injects giscus into `.giscus` on post pages, mapping = pathname, follows the theme toggle
- `giscus-light.css` / `giscus-dark.css`: custom paper/clay themes, only applied on the live github.io site (giscus fetches them by URL)
- `script.js` (old localStorage comments) is no longer loaded by any page

## Admin CMS (`admin.html`)
- Auth: GitHub Personal Access Token stored in localStorage (needs Contents read/write permission on `awe-srush/whoami`)
- **Slash menu** (`/`): H1, H2, H3, Paragraph, Bulleted/Numbered List, Blockquote, Code Block, Divider, Table, Image
- **Floating toolbar** (on text select): Bold, Italic, Strikethrough, Link, Code, H1/H2/H3/P
- **Table**: Custom row/col count on insert, right-click context menu for add/delete rows/cols
- **Image**: Uploads to `assets/` via GitHub API, inserts `<img>` tag
- **Preview**: Opens styled preview in new tab with `<base>` tag for relative paths
- **Publish**: Commits post HTML + inserts a `.book` into the chosen category's `ul.books#posts-<category>` (Category select: empirical / mindfulness / life) on technical-posts.html (category select has only "Technical Posts" for now) via GitHub API ("Blog #" field = card number)

## Cache Busting
CSS is linked as `styles.css?v=17` across all pages. Bump version when making CSS changes.

## Key Conventions
- Post bodies use `.prose`; the Writing listing uses `.books` / `.book`
- GoatCounter analytics on all public pages
- All external links: `target="_blank" rel="noreferrer"`
