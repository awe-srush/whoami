#!/usr/bin/env python3
"""Publish a studio draft as a blog post.

The studio's "Save for publishing" button writes drafts/<name>.json. This turns one of
those into a post page and puts its book on a shelf of /blog. It never commits or pushes:
look at the result locally first, then commit.

    python3 tools/publish.py drafts/my-draft.json --shelf mindfulness \
        --desc "One line for the book and under the title." [--date "December 2026"]
        [--number 3] [--slug my-post] [--title "Override"] [--force]

What it does, the same way every time:
  * builds <slug>.html from the newest existing post (so it always matches the current
    post design): title, description, shelf tag, date, Blog #, contents rail from the H2s
  * pulls images out of the draft into assets/posts/<slug>/fig-N.<ext>
  * gives H2s ids for the contents rail; external links open in a new tab
  * adds the book to the top of ul.books#posts-<shelf> in blog.html, with the same
    colour / size rules the desk uses (desk/worker/compose.ts)
"""
import argparse, base64, datetime, glob, html, json, os, re, sys

SHELVES = {'empirical': 'empirical department', 'mindfulness': 'mindfulness', 'life': 'how to do life'}
SPINES = ['clay', 'slate', 'olive', 'ink', 'paper']
EXT = {'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg'}
BLOCKS = r'p|h2|h3|ul|ol|blockquote|pre|table|hr|figure'


def slugify(text):
    s = re.sub(r'[^a-z0-9\s-]', '', text.lower()).strip()
    return re.sub(r'-+', '-', re.sub(r'\s+', '-', s)) or 'untitled'


def js_hash(s):   # same as the JS: h = (h * 31 + code) >>> 0
    h = 0
    for ch in s:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h


def shelved(root):
    """{slug: Blog #} for every book on /blog."""
    blog = open(os.path.join(root, 'blog.html'), encoding='utf-8').read()
    return {m.group(1): int(m.group(2)) for m in
            re.finditer(r'<a class="book[^"]*" href="/([\w-]+)"[^>]*>\s*<span class="book-num">No\. (\d+)</span>', blog)}


def newest_post(root, books, exclude):
    """The most recently published other post page, used as the template."""
    candidates = [(n, s) for s, n in books.items() if s != exclude and os.path.exists(os.path.join(root, s + '.html'))]
    if not candidates:
        sys.exit('No existing post found to use as a template.')
    n, s = max(candidates)
    return os.path.join(root, s + '.html')


def clean_body(body, slug, root):
    # editor-only bits
    body = re.sub(r'\sclass="is-picked"', '', body)
    body = re.sub(r'<p><br></p>\s*$', '', body.strip())
    body = re.sub(r'(<p><br></p>\s*)+$', '', body)

    # images out of the draft and into real files
    img_dir = os.path.join(root, 'assets', 'posts', slug)
    count = 0

    def save_img(m):
        nonlocal count
        mime, data = m.group(1), m.group(2)
        count += 1
        os.makedirs(img_dir, exist_ok=True)
        name = f'fig-{count}.{EXT.get(mime, "png")}'
        with open(os.path.join(img_dir, name), 'wb') as f:
            f.write(base64.b64decode(data))
        return f'src="assets/posts/{slug}/{name}" loading="lazy"'
    body = re.sub(r'src="data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)"', save_img, body)

    # H2s get ids for the contents rail
    toc, seen = [], set()

    def h2(m):
        text = re.sub(r'<[^>]+>', '', m.group(2)).strip()
        hid = slugify(html.unescape(text))[:60] or 'section'
        base, i = hid, 2
        while hid in seen:
            hid, i = f'{base}-{i}', i + 1
        seen.add(hid)
        toc.append((hid, text))
        return f'<h2 id="{hid}">{m.group(2)}</h2>'
    body = re.sub(r'<h2(\s[^>]*)?>(.*?)</h2>', h2, body, flags=re.S)

    # external links open in a new tab
    def link(m):
        attrs = m.group(1)
        if re.search(r'href="https?://', attrs) and 'target=' not in attrs:
            attrs += ' target="_blank" rel="noreferrer"'
        return f'<a{attrs}>'
    body = re.sub(r'<a(\s[^>]*)>', link, body)

    # one block per line, indented like the hand-written posts; code blocks are left exactly as written
    pres = []
    body = re.sub(r'<pre[\s>].*?</pre>', lambda m: pres.append(m.group(0)) or f'\x00PRE{len(pres) - 1}\x00', body, flags=re.S)
    body = re.sub(rf'</({BLOCKS})>\s*', lambda m: f'</{m.group(1)}>\n', body)
    body = re.sub(r'(<hr>|\x00PRE\d+\x00)\s*', r'\1\n', body)
    lines = [l for l in body.split('\n') if l.strip()]
    body = '\n'.join('          ' + l for l in lines)
    body = re.sub(r'\x00PRE(\d+)\x00', lambda m: pres[int(m.group(1))], body)
    return body, toc, count


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('draft')
    ap.add_argument('--shelf', required=True, choices=SHELVES)
    ap.add_argument('--desc', required=True, help='one line, shown on the book and under the title')
    ap.add_argument('--date', default=datetime.date.today().strftime('%B %Y'))
    ap.add_argument('--number', type=int)
    ap.add_argument('--slug')
    ap.add_argument('--title')
    ap.add_argument('--force', action='store_true', help='overwrite an existing post with the same slug')
    ap.add_argument('--root', default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    a = ap.parse_args()

    root = a.root
    draft = json.load(open(a.draft, encoding='utf-8'))
    title = (a.title or draft.get('title') or '').strip()
    if not title:
        sys.exit('The draft has no title; pass --title.')
    slug = a.slug or slugify(title)
    out = os.path.join(root, slug + '.html')
    if os.path.exists(out) and not a.force:
        sys.exit(f'{slug}.html already exists (use --force to overwrite, or --slug for a new address).')

    books = shelved(root)
    template_path = newest_post(root, books, slug)
    # a republished post keeps its number; a new one gets the next
    number = a.number or books.get(slug) or max(books.values(), default=0) + 1
    page = open(template_path, encoding='utf-8').read()
    body, toc, n_imgs = clean_body(draft.get('html', ''), slug, root)

    t, d = html.escape(title, quote=False), html.escape(a.desc, quote=False)
    page = re.sub(r'<title>.*?</title>', lambda m: f'<title>{t} | Srushti Chaukhande</title>', page, count=1)
    page = re.sub(r'<meta name="description" content="[^"]*" />', lambda m: f'<meta name="description" content="{html.escape(a.desc)}" />', page, count=1)
    rail = [f'          <a class="toc-link toc-head" href="#post-top"><span class="toc-text">{t}</span><span class="toc-time"></span></a>']
    rail += [f'          <a class="toc-link" href="#{hid}" data-section="{hid}"><span class="toc-text">{text}</span></a>' for hid, text in toc]
    rail.append('          <a class="toc-link toc-comments" href="#comments"><span class="toc-text">&darr; Comments</span></a>')
    page = re.sub(r'(<nav class="toc-nav">\n).*?(\n\s*</nav>)', lambda m: m.group(1) + '\n'.join(rail) + m.group(2), page, count=1, flags=re.S)
    page = re.sub(r'<p class="post-meta">.*?</p>', lambda m: f'<p class="post-meta"><span class="tag">{SHELVES[a.shelf]}</span><span>{html.escape(a.date)}</span><span class="num">Blog #{number}</span></p>', page, count=1)
    page = re.sub(r'<h1 class="post-title">.*?</h1>', lambda m: f'<h1 class="post-title">{t}</h1>', page, count=1, flags=re.S)
    page = re.sub(r'<p class="post-dek">.*?</p>', lambda m: f'<p class="post-dek">{d}</p>', page, count=1, flags=re.S)
    page = re.sub(r'(<div class="prose">\n).*?(\n\s*</div>\n\n\s*<section class="comments-section")',
                  lambda m: m.group(1) + body + '\n' + m.group(2).lstrip('\n'), page, count=1, flags=re.S)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(page)

    # the book
    blog_path = os.path.join(root, 'blog.html')
    blog = open(blog_path, encoding='utf-8').read()
    blog = re.sub(rf'\s*<li><a class="book[^"]*" href="/{re.escape(slug)}".*?</a></li>', '', blog, flags=re.S)   # republishing replaces it
    h = js_hash(slug)
    short_date = re.sub(r'^(\w{3})\w*', r'\1', a.date)
    book = (f'\n                <li><a class="book book--{SPINES[number % len(SPINES)]}" href="/{slug}" style="--h: {248 + h % 46}px; --w: {68 + (h >> 8) % 16}px">\n'
            f'                  <span class="book-num">No. {number}</span>\n'
            f'                  <span class="book-title">{t}</span>\n'
            f'                  <span class="book-date">{html.escape(short_date)}</span>\n'
            f'                  <span class="book-slip">{d}<em>Read &rarr;</em></span>\n'
            f'                </a></li>')
    opener = f'<ul class="books" id="posts-{a.shelf}">'
    if opener not in blog:
        sys.exit(f'No shelf "{a.shelf}" found in blog.html.')
    blog = blog.replace(opener, opener + book, 1)
    blog = blog.replace(opener + book + '</ul>', opener + book + '\n              </ul>', 1)   # an empty shelf's first book
    with open(blog_path, 'w', encoding='utf-8') as f:
        f.write(blog)

    words = len(re.sub(r'<[^>]+>', ' ', body).split())
    print(f'Published (locally) "{title}"')
    print(f'  page:   {slug}.html  ->  https://srushtichaukhande.dev/{slug}')
    print(f'  shelf:  {SHELVES[a.shelf]}  ·  Blog #{number}  ·  {a.date}')
    print(f'  body:   {words} words, {len(toc)} sections, {n_imgs} image(s){" in assets/posts/" + slug + "/" if n_imgs else ""}')
    print(f'  template: {os.path.basename(template_path)}')


if __name__ == '__main__':
    main()
