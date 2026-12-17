/* Studio: write among the stars.
   Drafts are kept in this browser (IndexedDB) and never uploaded. Anyone can write here
   and download their draft as a Word file. Srushti's browser (opened once with ?me) also
   gets "Save for publishing", which writes the draft as JSON into a folder on her laptop
   (the site's drafts/ folder) so it can be published from there.

   Routes: #/            the drafts list
           #/d/<id>      writing a draft */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const editor = $('editor'), titleEl = $('title'), statusEl = $('status');
  const slash = $('slash'), tools = $('tools'), tableMenu = $('tableMenu');
  const DOCX_URL = 'https://cdn.jsdelivr.net/npm/docx@9.17.0/dist/index.iife.js';
  const isMac = /Mac|iP(hone|ad)/.test(navigator.platform);

  document.execCommand('defaultParagraphSeparator', false, 'p');

  // ---------- me (Srushti) ----------
  const params = new URLSearchParams(location.search);
  try {
    if (params.has('me')) {
      if (params.get('me') === 'off') localStorage.removeItem('studio:me');
      else localStorage.setItem('studio:me', '1');
      history.replaceState(null, '', location.pathname + location.hash);
    }
  } catch { /* storage blocked: just no handoff button */ }
  const isMe = (() => { try { return localStorage.getItem('studio:me') === '1'; } catch { return false; } })();
  $('btnHandoff').hidden = !isMe;

  // ---------- storage (IndexedDB) ----------
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open('studio', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('drafts', { keyPath: 'id' });
        req.result.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function store(name, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(name, mode);
      const req = fn(tx.objectStore(name));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
    });
  }
  const getDraft = (id) => store('drafts', 'readonly', (s) => s.get(id));
  const allDrafts = () => store('drafts', 'readonly', (s) => s.getAll());
  const putDraft = (d) => store('drafts', 'readwrite', (s) => s.put(d));
  const delDraft = (id) => store('drafts', 'readwrite', (s) => s.delete(id));
  const getMeta = (k) => store('meta', 'readonly', (s) => s.get(k));
  const setMeta = (k, v) => store('meta', 'readwrite', (s) => s.put(v, k));

  // ask the browser to keep this storage even when space runs low
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- small helpers ----------
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const slugify = (t) => (t || '').toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-') || 'untitled';
  const words = () => (editor.innerText.trim().match(/\S+/g) || []).length;
  function ago(ts) {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 10) return 'just now';
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }
  let toastTimer = 0;
  function toast(msg, ms = 3200) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  // ---------- the current draft and autosave ----------
  let current = null, saveTimer = 0, savedAt = 0;

  function setStatus() {
    if (!current) return;
    statusEl.textContent = saveTimer ? 'saving…' : savedAt ? `saved ${ago(savedAt)} · in this browser` : '';
  }
  setInterval(setStatus, 20000);

  function scheduleSave() {
    if (!current) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 500);
    setStatus();
  }
  async function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    const d = current;   // hold on to this draft even if the view changes mid-save
    if (!d) return;
    d.title = titleEl.value.trim();
    d.html = editor.innerHTML;
    d.words = words();
    d.updated = Date.now();
    try {
      await putDraft(d);
      if (d === current) savedAt = d.updated;
    } catch (err) {
      toast('Could not save in this browser: ' + (err && err.message || err), 6000);
    }
    setStatus();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) saveNow(); });
  addEventListener('pagehide', () => { if (saveTimer) saveNow(); });

  // ---------- views ----------
  // one view change at a time, so a quick New → type → Drafts can't interleave
  let routing = Promise.resolve();
  function route() { routing = routing.then(doRoute, doRoute); return routing; }
  async function doRoute() {
    hidePops();
    if (saveTimer) await saveNow();
    const m = location.hash.match(/^#\/d\/([\w-]+)/);
    if (m) return openDraft(m[1]);
    if (location.hash === '' || location.hash === '#') {
      const list = await allDrafts();
      if (!list.length) return newDraft(true);
    }
    return showList();
  }
  addEventListener('hashchange', route);

  async function showList() {
    current = null;
    $('editorView').hidden = true;
    $('draftsView').hidden = false;
    $('btnDocx').hidden = true; $('btnHandoff').hidden = true;
    $('dock').hidden = true; $('hush').hidden = true;
    const list = (await allDrafts()).sort((a, b) => b.updated - a.updated);
    statusEl.textContent = list.length ? `${list.length} draft${list.length > 1 ? 's' : ''} in this browser` : '';
    const ul = $('draftsList');
    ul.textContent = '';
    if (!list.length) {
      ul.innerHTML = '<li class="drafts-empty">No drafts yet. The sky is wide open.</li>';
      return;
    }
    const tmp = document.createElement('div');
    for (const d of list) {
      tmp.innerHTML = d.html || '';
      const snip = tmp.innerText.trim().replace(/\s+/g, ' ').slice(0, 140);
      const li = document.createElement('li');
      li.className = 'draft-row';
      li.innerHTML = `<button class="draft-open" type="button"><span class="draft-title"></span><span class="draft-meta"></span><span class="draft-snip"></span></button><button class="draft-del" type="button">delete</button>`;
      li.querySelector('.draft-title').textContent = d.title || 'Untitled';
      li.querySelector('.draft-meta').textContent = `edited ${ago(d.updated)} · ${d.words || 0} words`;
      li.querySelector('.draft-snip').textContent = snip;
      li.querySelector('.draft-open').addEventListener('click', () => { location.hash = '#/d/' + d.id; });
      li.querySelector('.draft-del').addEventListener('click', async () => {
        if (!confirm(`Delete "${d.title || 'Untitled'}"? This can't be undone.`)) return;
        await delDraft(d.id);
        showList();
      });
      ul.appendChild(li);
    }
  }

  async function newDraft(replace) {
    const d = { id: newId(), title: '', html: '<p><br></p>', words: 0, created: Date.now(), updated: Date.now() };
    await putDraft(d);
    const target = '#/d/' + d.id;
    if (replace) { history.replaceState(null, '', location.pathname + target); return openDraft(d.id); }
    location.hash = target;
  }

  async function openDraft(id) {
    const d = await getDraft(id);
    if (!d) { toast('That draft is not in this browser.'); location.hash = '#/'; return; }
    current = d;
    savedAt = d.updated;
    $('draftsView').hidden = true;
    $('editorView').hidden = false;
    $('btnDocx').hidden = false; $('btnHandoff').hidden = !isMe;
    $('dock').hidden = false; $('hush').hidden = false;
    titleEl.value = d.title || '';
    fitTitle();
    editor.innerHTML = d.html || '<p><br></p>';
    refresh();
    setStatus();
    (d.title ? editor : titleEl).focus();
    if (d.title) placeCaretAtEnd(editor);
  }

  $('btnDrafts').addEventListener('click', () => { location.hash = '#/'; });
  $('btnNew').addEventListener('click', () => newDraft());
  $('btnNew2').addEventListener('click', () => newDraft());

  // ---------- title ----------
  function fitTitle() { titleEl.style.height = 'auto'; titleEl.style.height = titleEl.scrollHeight + 'px'; }
  titleEl.addEventListener('input', () => { fitTitle(); scheduleSave(); });
  titleEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && titleEl.selectionStart === titleEl.value.length)) {
      e.preventDefault();
      editor.focus();
      placeCaret(editor.firstElementChild || editor, true);
    }
  });
  addEventListener('resize', fitTitle);

  // ---------- editor basics ----------
  function ensureBlock() {
    if (!editor.firstChild || editor.innerHTML === '<br>') editor.innerHTML = '<p><br></p>';
  }
  function refresh() {
    ensureBlock();
    const empty = !editor.innerText.trim() && !editor.querySelector('img, table, hr, pre');
    editor.classList.toggle('is-empty', empty);
    const n = words();
    $('count').textContent = `${n} word${n === 1 ? '' : 's'} · ${Math.max(1, Math.round(n / 230))} min read`;
  }
  editor.addEventListener('input', () => { refresh(); scheduleSave(); if (slashOpen) filterSlash(); });

  function selRange() { const s = getSelection(); return s.rangeCount ? s.getRangeAt(0) : null; }
  function currentBlock() {
    const r = selRange();
    if (!r) return null;
    let n = r.startContainer;
    if (n === editor) n = editor.childNodes[r.startOffset] || editor.lastChild;
    while (n && n.parentNode !== editor) n = n.parentNode;
    return n && n.nodeType === 1 ? n : null;
  }
  function placeCaret(el, atStart) {
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(!!atStart);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function placeCaretAtEnd(el) { placeCaret(el, false); }
  // turn a paragraph into a one-item list (the browser's own list command can nest it inside the <p>)
  function makeList(block, tag) {
    const list = document.createElement(tag);
    const li = document.createElement('li');
    li.innerHTML = block.textContent.trim() ? block.innerHTML : '<br>';
    list.appendChild(li);
    block.replaceWith(list);
    placeCaret(li, false);
  }
  function insertAfterBlock(nodes) {
    const block = currentBlock();
    const p = document.createElement('p'); p.innerHTML = '<br>';
    const all = [...nodes, p];
    if (block) {
      const empty = !block.textContent.trim() && !block.querySelector('img') && /^(P|BLOCKQUOTE|H2|H3)$/.test(block.tagName);
      block.after(...all);
      if (empty) block.remove();
    } else editor.append(...all);
    placeCaret(p, true);
    refresh(); scheduleSave();
    return all;
  }

  // ---------- keyboard: shortcuts, markdown, code blocks ----------
  const MD = { '#': ['block', 'h2'], '##': ['block', 'h3'], '###': ['block', 'h3'], '>': ['block', 'blockquote'],
    '-': ['list', 'insertUnorderedList'], '*': ['list', 'insertUnorderedList'], '1.': ['list', 'insertOrderedList'] };

  editor.addEventListener('keydown', (e) => {
    const mod = isMac ? e.metaKey : e.ctrlKey;

    if (slashOpen) {
      const items = visibleSlash();
      if (e.key === 'ArrowDown') { e.preventDefault(); slashIndex = (slashIndex + 1) % items.length; markSlash(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); slashIndex = (slashIndex - 1 + items.length) % items.length; markSlash(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); if (items[slashIndex]) runSlash(items[slashIndex].dataset.cmd); return; }
      if (e.key === 'Escape') { e.preventDefault(); closeSlash(); return; }
    }

    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); addLink(); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow().then(() => toast('Saved in this browser.')); return; }

    // a picked image: Backspace / Delete removes it
    const picked = editor.querySelector('img.is-picked');
    if (picked && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); picked.remove(); refresh(); scheduleSave(); return; }

    const block = currentBlock();

    // code blocks: Enter adds a line; Enter on an empty last line leaves the block
    if (block && block.tagName === 'PRE' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const text = block.textContent;
      if (text.endsWith('\n\n') || text === '\n') {
        block.textContent = text.replace(/\n+$/, '');
        const p = document.createElement('p'); p.innerHTML = '<br>';
        block.after(p); placeCaret(p, true);
      } else {
        document.execCommand('insertText', false, '\n');
        if (!block.textContent.endsWith('\n')) document.execCommand('insertText', false, '\n');
      }
      refresh(); scheduleSave();
      return;
    }

    // Enter at the end of a quote or heading continues in plain text, not another quote
    if (block && /^(BLOCKQUOTE|H2|H3)$/.test(block.tagName) && e.key === 'Enter' && !e.shiftKey) {
      const r = selRange();
      const tail = r && document.createRange();
      if (tail) { tail.selectNodeContents(block); tail.setStart(r.endContainer, r.endOffset); }
      if (r && r.collapsed && !tail.toString().length) {
        e.preventDefault();
        const p = document.createElement('p'); p.innerHTML = '<br>';
        if (!block.textContent.trim()) block.replaceWith(p); else block.after(p);
        placeCaret(p, true);
        refresh(); scheduleSave();
        return;
      }
    }

    // markdown at the start of a line: "# ", "## ", "- ", "1. ", "> ", and ``` then Enter
    if (block && (e.key === ' ' || e.key === 'Enter') && block.tagName === 'P') {
      const text = block.textContent;
      const r = selRange();
      const atEnd = r && r.collapsed && r.endOffset === (r.endContainer.textContent || '').length;
      if (atEnd && e.key === 'Enter' && text === '```') { e.preventDefault(); const pre = document.createElement('pre'); pre.textContent = '\n'; block.replaceWith(pre); placeCaret(pre, true); refresh(); scheduleSave(); return; }
      if (atEnd && e.key === 'Enter' && text === '---') { e.preventDefault(); block.textContent = ''; insertAfterBlock([document.createElement('hr')]); return; }
      if (atEnd && e.key === ' ' && MD[text]) {
        e.preventDefault();
        const [kind, val] = MD[text];
        if (kind === 'list') {
          block.innerHTML = '<br>';   // drop the typed "-" / "1."
          makeList(block, val === 'insertOrderedList' ? 'ol' : 'ul');
        } else {
          block.innerHTML = '<br>';
          placeCaret(block, true);
          document.execCommand('formatBlock', false, `<${val}>`);
        }
        refresh(); scheduleSave();
        return;
      }
    }

    if (e.key === '/' && !mod && block && !block.textContent.trim()) setTimeout(openSlash, 0);
  });

  // ---------- slash menu ----------
  let slashOpen = false, slashIndex = 0, slashBlock = null;
  const slashItems = [...slash.querySelectorAll('.slash-item')];
  const visibleSlash = () => slashItems.filter((i) => !i.hidden);

  function openSlash() {
    slashBlock = currentBlock();
    const r = selRange();
    if (!r || !slashBlock) return;
    const rect = r.getBoundingClientRect();
    const box = rect.width || rect.height ? rect : slashBlock.getBoundingClientRect();
    slash.style.top = (box.bottom + scrollY + 6) + 'px';
    slash.style.left = (box.left + scrollX) + 'px';
    slashOpen = true; slashIndex = 0;
    filterSlash();
    slash.classList.add('is-open');
  }
  function closeSlash() { slashOpen = false; slash.classList.remove('is-open'); }
  function filterSlash() {
    if (!slashBlock || !editor.contains(slashBlock)) return closeSlash();
    const m = slashBlock.textContent.match(/\/([^/]*)$/);
    if (!m) return closeSlash();
    const q = m[1].toLowerCase();
    slashItems.forEach((i) => { i.hidden = !i.textContent.toLowerCase().includes(q); });
    if (!visibleSlash().length) return closeSlash();
    slashIndex = Math.min(slashIndex, visibleSlash().length - 1);
    markSlash();
  }
  function markSlash() { slashItems.forEach((i) => i.classList.remove('is-active')); const v = visibleSlash()[slashIndex]; if (v) v.classList.add('is-active'); }
  slash.addEventListener('mousedown', (e) => { e.preventDefault(); const it = e.target.closest('.slash-item'); if (it) runSlash(it.dataset.cmd); });

  function runSlash(cmd) {
    closeSlash();
    // remove the "/query" text that opened the menu
    if (slashBlock) {
      slashBlock.innerHTML = slashBlock.innerHTML.replace(/\/[^/<]*$/, '') || '<br>';
      if (!slashBlock.textContent) slashBlock.innerHTML = '<br>';
      placeCaret(slashBlock, false);
    }
    applyBlock(cmd);
  }

  // block actions, shared by the slash menu and the dock
  function applyBlock(cmd) {
    editor.focus();
    const cur = currentBlock();
    switch (cmd) {
      case 'h2': case 'h3': case 'p': case 'blockquote':
        // pressing the same block style again turns it back into plain text
        document.execCommand('formatBlock', false, cur && cur.tagName.toLowerCase() === cmd && cmd !== 'p' ? '<p>' : `<${cmd}>`);
        break;
      case 'ul': case 'ol': { const b = currentBlock(); if (b && b.tagName === 'P') makeList(b, cmd); else document.execCommand(cmd === 'ul' ? 'insertUnorderedList' : 'insertOrderedList'); break; }
      case 'hr': insertAfterBlock([document.createElement('hr')]); break;
      case 'code': {
        const pre = document.createElement('pre'); pre.textContent = '\n';
        const block = currentBlock();
        if (block && !block.textContent.trim()) block.replaceWith(pre); else (block ? block.after(pre) : editor.append(pre));
        placeCaret(pre, true);
        break;
      }
      case 'table': insertTable(3, 3); break;
      case 'image': pickImage(); break;
    }
    refresh(); scheduleSave();
  }

  // ---------- tables ----------
  function insertTable(rows, cols) {
    const t = document.createElement('table');
    for (let r = 0; r < rows; r++) {
      const tr = t.insertRow();
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement(r ? 'td' : 'th');
        cell.innerHTML = r ? '<br>' : `Column ${c + 1}`;
        tr.appendChild(cell);
      }
    }
    insertAfterBlock([t]);
    placeCaret(t.rows[0].cells[0], false);
  }
  let menuCell = null;
  editor.addEventListener('contextmenu', (e) => {
    const cell = e.target.closest('td, th');
    if (!cell) return;
    e.preventDefault();
    menuCell = cell;
    tableMenu.style.top = (e.pageY + 4) + 'px';
    tableMenu.style.left = (e.pageX + 4) + 'px';
    tableMenu.classList.add('is-open');
  });
  tableMenu.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const b = e.target.closest('button');
    if (!b || !menuCell) return;
    const table = menuCell.closest('table'), row = menuCell.parentElement;
    const ci = menuCell.cellIndex, n = row.cells.length;
    const newRow = () => { const tr = document.createElement('tr'); for (let i = 0; i < n; i++) { const td = document.createElement('td'); td.innerHTML = '<br>'; tr.appendChild(td); } return tr; };
    const addCol = (after) => [...table.rows].forEach((r, i) => { const c = document.createElement(i ? 'td' : 'th'); c.innerHTML = i ? '<br>' : 'Column'; const ref = r.cells[ci]; after ? ref.after(c) : ref.before(c); });
    switch (b.dataset.t) {
      case 'rowAbove': row.before(newRow()); break;
      case 'rowBelow': row.after(newRow()); break;
      case 'colLeft': addCol(false); break;
      case 'colRight': addCol(true); break;
      case 'delRow': table.rows.length > 1 ? row.remove() : table.remove(); break;
      case 'delCol': n > 1 ? [...table.rows].forEach((r) => r.cells[ci] && r.cells[ci].remove()) : table.remove(); break;
      case 'delTable': table.remove(); break;
    }
    tableMenu.classList.remove('is-open');
    menuCell = null;
    refresh(); scheduleSave();
  });

  // ---------- images: resized in the browser, kept inside the draft ----------
  let imageRange = null;
  function pickImage() { imageRange = selRange() && selRange().cloneRange(); $('imagePick').click(); }
  $('imagePick').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) await insertImageFile(file, imageRange);
  });

  async function shrink(file) {
    if (file.type === 'image/gif' || file.type === 'image/svg+xml') return readAsDataURL(file);   // keep animation / vectors
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / bmp.width);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return file.type === 'image/png' && file.size < 600000 ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
  }
  function readAsDataURL(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  async function insertImageFile(file, range) {
    if (!file.type.startsWith('image/')) return;
    try {
      const src = await shrink(file);
      const img = document.createElement('img');
      img.src = src;
      img.alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
      insertAfterBlock([img]);
    } catch (err) {
      toast('That image could not be added: ' + (err && err.message || err));
    }
  }
  editor.addEventListener('click', (e) => {
    editor.querySelectorAll('img.is-picked').forEach((i) => i.classList.remove('is-picked'));
    if (e.target.tagName === 'IMG') e.target.classList.add('is-picked');
  });
  editor.addEventListener('dragover', (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) e.preventDefault(); });
  editor.addEventListener('drop', async (e) => {
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    const pos = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    for (const f of files) await insertImageFile(f, pos);
  });

  // ---------- paste: keep structure, drop the styling from Docs / Word / web pages ----------
  const KEEP = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'S', 'STRIKE', 'DEL', 'A', 'CODE', 'PRE', 'BLOCKQUOTE', 'BR', 'HR', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'IMG']);
  const RENAME = { H1: 'h2', H4: 'h3', STRONG: 'b', EM: 'i', STRIKE: 's', DEL: 's', DIV: 'p' };
  function clean(node, out) {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) { out.appendChild(document.createTextNode(child.textContent)); continue; }
      if (child.nodeType !== 1) continue;
      let tag = child.tagName;
      const st = child.getAttribute('style') || '';
      // Google Docs wraps everything in <b style="font-weight:normal">; spans carry the real bold/italic
      if (tag === 'B' && /font-weight:\s*(normal|400)/.test(st)) { clean(child, out); continue; }
      if (tag === 'SPAN') {
        let target = out;
        if (/font-weight:\s*(bold|[6-9]00)/.test(st)) { const b = document.createElement('b'); target.appendChild(b); target = b; }
        if (/font-style:\s*italic/.test(st)) { const i = document.createElement('i'); target.appendChild(i); target = i; }
        clean(child, target);
        continue;
      }
      if (!KEEP.has(tag) && !RENAME[tag]) { clean(child, out); continue; }
      const el = document.createElement(RENAME[tag] || tag.toLowerCase());
      if (tag === 'A' && child.getAttribute('href')) el.setAttribute('href', child.getAttribute('href'));
      if (tag === 'IMG') { if (!child.getAttribute('src')) continue; el.setAttribute('src', child.getAttribute('src')); el.setAttribute('alt', child.getAttribute('alt') || ''); }
      clean(child, el);
      out.appendChild(el);
    }
    return out;
  }
  editor.addEventListener('paste', async (e) => {
    const cd = e.clipboardData;
    const files = [...cd.files].filter((f) => f.type.startsWith('image/'));
    if (files.length && !cd.getData('text/html')) { e.preventDefault(); for (const f of files) await insertImageFile(f, selRange()); return; }
    const block = currentBlock();
    if (block && block.tagName === 'PRE') { e.preventDefault(); document.execCommand('insertText', false, cd.getData('text/plain')); return; }
    const html = cd.getData('text/html');
    if (!html) return;   // plain text: the browser's own paste is fine
    e.preventDefault();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const frag = clean(doc.body, document.createElement('div'));
    document.execCommand('insertHTML', false, frag.innerHTML);
    refresh(); scheduleSave();
  });

  // ---------- formatting toolbar on selection ----------
  function showTools() {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed || !editor.contains(s.anchorNode)) return tools.classList.remove('is-open');
    const rect = s.getRangeAt(0).getBoundingClientRect();
    if (!rect.width) return tools.classList.remove('is-open');
    tools.classList.add('is-open');
    tools.style.top = (rect.top + scrollY - tools.offsetHeight - 8) + 'px';
    tools.style.left = Math.max(8, rect.left + scrollX + rect.width / 2 - tools.offsetWidth / 2) + 'px';
    tools.querySelectorAll('[data-fmt]').forEach((b) => {
      if (['bold', 'italic', 'strikeThrough'].includes(b.dataset.fmt)) b.classList.toggle('is-on', document.queryCommandState(b.dataset.fmt));
    });
  }
  document.addEventListener('selectionchange', () => { if (!slashOpen) requestAnimationFrame(showTools); });
  function applyInline(fmt) {
    if (fmt === 'link') return addLink();
    if (fmt === 'code') {
      const r = selRange();
      if (!r || r.collapsed || !editor.contains(r.commonAncestorContainer)) { toast('Select some text first, then make it code.'); return; }
      const inside = (r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement).closest('code');
      if (inside && editor.contains(inside)) inside.replaceWith(...inside.childNodes);   // press again to undo
      else { const c = document.createElement('code'); c.appendChild(r.extractContents()); r.insertNode(c); }
    } else document.execCommand(fmt);
    refresh(); scheduleSave();
  }
  tools.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.fmt) applyInline(b.dataset.fmt);
    else if (b.dataset.block) applyBlock(b.dataset.block);
    showTools();
  });

  // ---------- the dock ----------
  const dock = $('dock');
  dock.addEventListener('mousedown', (e) => e.preventDefault());   // keep the caret / selection where it is
  dock.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    // if the caret isn't in the writing yet, start at the end of it
    const s = getSelection();
    if (!s.rangeCount || !editor.contains(s.anchorNode)) { editor.focus(); placeCaretAtEnd(editor.lastElementChild || editor); }
    if (b.dataset.fmt) applyInline(b.dataset.fmt);
    else applyBlock(b.dataset.cmd);
    markDock();
  });
  function markDock() {
    const s = getSelection();
    const inEditor = s.rangeCount && editor.contains(s.anchorNode);
    const block = inEditor ? currentBlock() : null;
    const tag = block ? block.tagName.toLowerCase() : '';
    dock.querySelectorAll('button').forEach((b) => {
      let on = false;
      if (inEditor && ['bold', 'italic', 'strikeThrough'].includes(b.dataset.fmt)) on = document.queryCommandState(b.dataset.fmt);
      else if (inEditor && b.dataset.cmd && ['h2', 'h3', 'blockquote', 'ul', 'ol'].includes(b.dataset.cmd)) on = tag === b.dataset.cmd;
      b.classList.toggle('is-on', on);
    });
  }
  document.addEventListener('selectionchange', () => requestAnimationFrame(markDock));
  function addLink() {
    const r = selRange();
    if (!r || r.collapsed) { toast('Select some text first, then add the link.'); return; }
    const saved = r.cloneRange();
    const url = prompt('Link to (https://…):', 'https://');
    if (!url || url === 'https://') return;
    const s = getSelection(); s.removeAllRanges(); s.addRange(saved);
    document.execCommand('createLink', false, url.trim());
    refresh(); scheduleSave();
  }

  function hidePops() { closeSlash(); tools.classList.remove('is-open'); tableMenu.classList.remove('is-open'); }
  document.addEventListener('mousedown', (e) => {
    if (!slash.contains(e.target)) closeSlash();
    if (!tableMenu.contains(e.target)) tableMenu.classList.remove('is-open');
  });

  // ---------- Word (.docx) export ----------
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('could not load the Word exporter')); document.head.appendChild(s); });
  }
  function loadImage(src) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('image did not load')); im.src = src; });
  }
  // Word takes png / jpg / gif / bmp; anything else (webp, svg…) is redrawn as png first
  async function imageBytes(src) {
    const im = await loadImage(src);
    let mime, buf;
    if (src.startsWith('data:')) {
      const [head, b64] = src.split(',');
      mime = head.slice(5).split(';')[0];
      const bin = atob(b64);
      buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    } else {
      const blob = await (await fetch(src)).blob();
      mime = blob.type;
      buf = new Uint8Array(await blob.arrayBuffer());
    }
    const type = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/bmp': 'bmp' }[mime];
    if (!type) {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      c.getContext('2d').drawImage(im, 0, 0);
      return imageBytes(c.toDataURL('image/png'));
    }
    const scale = Math.min(1, 600 / im.naturalWidth);
    return { buf, type, width: Math.round(im.naturalWidth * scale), height: Math.round(im.naturalHeight * scale) };
  }

  async function toDocx() {
    if (!window.docx) await loadScript(DOCX_URL);
    const D = window.docx;
    let listInstance = 0;

    async function runs(node, style = {}) {
      const out = [];
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          if (n.textContent) out.push(new D.TextRun({ text: n.textContent, bold: style.b, italics: style.i, strike: style.s,
            font: style.code ? 'Courier New' : undefined, color: style.code ? '9C3D1F' : undefined, style: style.link ? 'Hyperlink' : undefined }));
          continue;
        }
        if (n.nodeType !== 1) continue;
        const t = n.tagName;
        if (t === 'BR') { out.push(new D.TextRun({ break: 1 })); continue; }
        if (t === 'IMG') { out.push(...await imageRun(n)); continue; }
        if (t === 'UL' || t === 'OL') continue;   // nested lists are handled as their own paragraphs
        const next = { ...style, b: style.b || t === 'B' || t === 'STRONG', i: style.i || t === 'I' || t === 'EM', s: style.s || t === 'S' || t === 'DEL', code: style.code || t === 'CODE' };
        if (t === 'A' && n.getAttribute('href')) out.push(new D.ExternalHyperlink({ link: n.getAttribute('href'), children: await runs(n, { ...next, link: true }) }));
        else out.push(...await runs(n, next));
      }
      return out;
    }
    async function imageRun(img) {
      try {
        const { buf, type, width, height } = await imageBytes(img.getAttribute('src'));
        return [new D.ImageRun({ type, data: buf, transformation: { width, height }, altText: { name: img.alt || 'image', description: img.alt || '', title: img.alt || '' } })];
      } catch {
        return [new D.TextRun({ text: `[image: ${img.alt || 'could not be included'}]`, italics: true })];
      }
    }
    async function list(el, level, out) {
      const ordered = el.tagName === 'OL';
      const instance = ++listInstance;
      for (const li of el.children) {
        if (li.tagName !== 'LI') continue;
        out.push(new D.Paragraph({ children: await runs(li), ...(ordered ? { numbering: { reference: 'numbers', level, instance } } : { bullet: { level } }) }));
        for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') await list(sub, Math.min(level + 1, 3), out);
      }
    }
    async function blocks(container) {
      const out = [];
      for (const el of container.children) {
        const t = el.tagName;
        if (t === 'H1' || t === 'H2') out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: await runs(el) }));
        else if (t === 'H3' || t === 'H4') out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: await runs(el) }));
        else if (t === 'UL' || t === 'OL') await list(el, 0, out);
        else if (t === 'BLOCKQUOTE') {
          const inner = el.querySelector('p') ? [...el.children] : [el];
          for (const q of inner) out.push(new D.Paragraph({ children: await runs(q, { i: true }), indent: { left: 720 },
            border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: 'C9A14E', space: 10 } } }));
        } else if (t === 'PRE') {
          for (const line of el.textContent.replace(/\n$/, '').split('\n')) {
            out.push(new D.Paragraph({ children: [new D.TextRun({ text: line || ' ', font: 'Courier New', size: 20 })], shading: { fill: 'F1F1F4' }, spacing: { after: 0 } }));
          }
          out.push(new D.Paragraph({ children: [] }));
        } else if (t === 'HR') {
          out.push(new D.Paragraph({ children: [], border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: 'AAAAAA', space: 1 } } }));
        } else if (t === 'TABLE') {
          const rows = [];
          for (const tr of el.rows) {
            const cells = [];
            for (const c of tr.cells) cells.push(new D.TableCell({ children: [new D.Paragraph({ children: await runs(c, { b: c.tagName === 'TH' }) })] }));
            rows.push(new D.TableRow({ children: cells }));
          }
          out.push(new D.Table({ rows, width: { size: 100, type: D.WidthType.PERCENTAGE } }));
          out.push(new D.Paragraph({ children: [] }));
        } else if (t === 'IMG') out.push(new D.Paragraph({ alignment: D.AlignmentType.CENTER, children: await imageRun(el) }));
        else out.push(new D.Paragraph({ children: await runs(el) }));
      }
      return out;
    }

    const title = titleEl.value.trim() || 'Untitled';
    const doc = new D.Document({
      creator: 'Studio · srushtichaukhande.dev',
      title,
      styles: { default: { document: { run: { font: 'Georgia', size: 24 }, paragraph: { spacing: { after: 160, line: 300 } } } } },
      numbering: { config: [{ reference: 'numbers', levels: [0, 1, 2, 3].map((level) => ({
        level, format: D.LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: D.AlignmentType.START,
        style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
      })) }] },
      sections: [{ children: [new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: [new D.TextRun(title)] }), ...await blocks(editor)] }],
    });
    return { blob: await D.Packer.toBlob(doc), name: slugify(title) + '.docx' };
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  $('btnDocx').addEventListener('click', async () => {
    if (!current) return;
    const btn = $('btnDocx');
    btn.disabled = true; btn.textContent = 'Preparing…';
    try {
      await saveNow();
      const { blob, name } = await toDocx();
      download(blob, name);
      toast(`Downloaded ${name}`);
    } catch (err) {
      toast('The Word file could not be made: ' + (err && err.message || err), 6000);
    } finally {
      btn.disabled = false; btn.textContent = 'Download .docx';
    }
  });

  // ---------- Srushti only: save the draft into a folder on her laptop for publishing ----------
  async function writableFolder() {
    let dir = await getMeta('handoffDir');
    if (dir && (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      if ((await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') dir = null;
    }
    if (!dir) {
      toast('Choose the "drafts" folder inside your site project (whoami/drafts).', 6000);
      dir = await showDirectoryPicker({ id: 'studio-drafts', mode: 'readwrite' });
      await setMeta('handoffDir', dir);
    }
    return dir;
  }
  $('btnHandoff').addEventListener('click', async () => {
    if (!current) return;
    await saveNow();
    const name = slugify(current.title) + '.json';
    const payload = JSON.stringify({ title: current.title, words: current.words, updated: new Date(current.updated).toISOString(), studioId: current.id, html: current.html }, null, 2);
    try {
      if ('showDirectoryPicker' in window) {
        const dir = await writableFolder();
        const fh = await dir.getFileHandle(name, { create: true });
        const w = await fh.createWritable();
        await w.write(payload);
        await w.close();
        toast(`Saved ${dir.name}/${name}. Tell Claude to publish it.`, 6000);
      } else {
        download(new Blob([payload], { type: 'application/json' }), name);
        toast(`Downloaded ${name}. Move it into whoami/drafts/ to publish.`, 6000);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      toast('Could not save for publishing: ' + (err && err.message || err), 6000);
    }
  });

  // ---------- the stars: pause / play ----------
  const motionBtn = $('btnMotion');
  function setMotion(still) {
    if (window.SpaceBG) window.SpaceBG.setPaused(still);
    motionBtn.innerHTML = still ? '&#9654;' : '&#10074;&#10074;';
    motionBtn.setAttribute('aria-pressed', String(still));
    motionBtn.setAttribute('aria-label', still ? 'Let the stars move' : 'Pause the stars');
    try { localStorage.setItem('studio:still', still ? '1' : '0'); } catch { /* fine */ }
  }
  motionBtn.addEventListener('click', () => setMotion(!(window.SpaceBG && window.SpaceBG.paused)));
  try {
    const pref = localStorage.getItem('studio:still');
    if (pref !== null) setMotion(pref === '1');
    else if (window.SpaceBG && window.SpaceBG.paused) setMotion(true);
  } catch { /* fine */ }

  route();
})();
