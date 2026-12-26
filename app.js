/**
 * Lletres - visualitzador de lletres per paràgrafs.
 * Carrega .txt o text enganxat i mostra un paràgraf a la vegada.
 * Suporta múltiples cançons (separades per títol # H1).
 * Desa la configuració i l'última sessió per restaurar-les en obrir de nou.
 */
(() => {
  'use strict';

  // ---------- State ----------
  const state = {
    songs: [],        // [{ title: string, paragraphs: string[] }]
    songIndex: 0,
    index: 0,         // paragraph index within current song
    docName: 'Cap lletra carregada',
    fontSize: 64,
    textWidth: 900,
    theme: 'dark',
    autoFit: true,
    fadeMs: 200,
  };

  const STORAGE_KEY = 'lletres-config-v1';
  const SESSION_KEY = 'lletres-session-v1';

  // ---------- Elements ----------
  const el = {
    app: document.getElementById('app'),
    panel: document.getElementById('panel'),
    closePanelBtn: document.getElementById('closePanelBtn'),
    openPanelBtn: document.getElementById('openPanelBtn'),
    fileInput: document.getElementById('fileInput'),
    pasteInput: document.getElementById('pasteInput'),
    loadPasteBtn: document.getElementById('loadPasteBtn'),
    saveTxtBtn: document.getElementById('saveTxtBtn'),
    loadStatus: document.getElementById('loadStatus'),
    fontSize: document.getElementById('fontSize'),
    fontSizeValue: document.getElementById('fontSizeValue'),
    textWidth: document.getElementById('textWidth'),
    widthValue: document.getElementById('widthValue'),
    themePicker: document.getElementById('themePicker'),
    autoFit: document.getElementById('autoFit'),
    fadeDuration: document.getElementById('fadeDuration'),
    fadeValue: document.getElementById('fadeValue'),
    songName: document.getElementById('songName'),
    progressText: document.getElementById('progressText'),
    progressFill: document.getElementById('progressFill'),
    lyricViewport: document.getElementById('lyricViewport'),
    lyricFrame: document.getElementById('lyricFrame'),
    lyricContent: document.getElementById('lyricContent'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
  };

  // ---------- Utilities ----------
  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function setStatus(msg, kind) {
    el.loadStatus.textContent = msg || '';
    el.loadStatus.className = 'status' + (kind ? ' ' + kind : '');
  }

  function saveConfig() {
    const data = {
      fontSize: state.fontSize,
      textWidth: state.textWidth,
      theme: state.theme,
      autoFit: state.autoFit,
      fadeMs: state.fadeMs,
      panelHidden: el.app.classList.contains('panel-hidden'),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {
      /* ignore storage errors */
    }
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.fontSize === 'number') state.fontSize = clamp(data.fontSize, 28, 120);
      if (typeof data.textWidth === 'number') state.textWidth = clamp(data.textWidth, 480, 1600);
      if (typeof data.theme === 'string') state.theme = data.theme;
      if (typeof data.autoFit === 'boolean') state.autoFit = data.autoFit;
      if (typeof data.fadeMs === 'number') state.fadeMs = clamp(Math.round(data.fadeMs), 0, 2000);
      if (data.panelHidden === true) el.app.classList.add('panel-hidden');
    } catch (_) {
      /* ignore */
    }
  }

  /** Save the current text + position so reopening resumes where we left off. */
  function saveSession() {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        text: el.pasteInput.value || songsToText(state.songs),
        docName: state.docName,
        songIndex: state.songIndex,
        index: state.index,
      }));
    } catch (_) {
      /* ignore storage errors (quota, private mode, etc.) */
    }
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data.text !== 'string' || !data.text.trim()) return null;
      return data;
    } catch (_) {
      return null;
    }
  }

  // ---------- Parsing ----------
  function normalizeText(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .trim();
  }

  function makeBlock(text, kind, sub) {
    const b = { t: String(text || '').trim(), k: (kind === 'title' || kind === 'sub' || kind === 'section') ? kind : 'p' };
    if (kind === 'title' && sub) b.sub = String(sub).trim();
    return b;
  }

  function blockText(block) {
    if (block == null) return '';
    if (typeof block === 'string') return block;
    return String(block.t || '');
  }

  function blockKind(block) {
    if (block && typeof block === 'object') {
      if (block.k === 'sub' || block.k === 'title' || block.k === 'section') return block.k;
    }
    return 'p';
  }

  function blockSub(block) {
    if (block && typeof block === 'object' && typeof block.sub === 'string') return block.sub;
    return '';
  }

  /**
   * Split text into display blocks (paragraphs / stanzas).
   * A blank line separates blocks. Single line breaks inside a block are kept.
   * ## -> subtitle block, ### -> section label (estrofa/tornada/etc).
   */
  function parseParagraphs(text) {
    const clean = normalizeText(text);
    if (!clean) return [];
    const chunks = clean.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
    const out = [];
    for (const chunk of chunks) {
      const lines = chunk.split('\n');
      const buf = [];
      const flushBuf = () => {
        if (buf.length) { out.push(makeBlock(buf.join('\n').trim(), 'p')); buf.length = 0; }
      };
      for (const raw of lines) {
        const line = raw.trimEnd();
        const m3 = line.match(/^###\s*(.+?)\s*#*\s*$/);
        if (m3) { flushBuf(); out.push(makeBlock(m3[1].trim(), 'section')); continue; }
        const m2 = line.match(/^##(?!#)\s*(.+?)\s*#*\s*$/);
        if (m2) { flushBuf(); out.push(makeBlock(m2[1].trim(), 'sub')); continue; }
        buf.push(line);
      }
      flushBuf();
    }
    return out.filter((b) => blockText(b).length > 0);
  }

  /**
   * Parse text into songs.
   * "# "  = song title (starts a new song, shown as a big title slide).
   * "## " = subtitle (shown on the same screen as the title, smaller).
   * "### " = section label (estrofa/tornada/..., shown smaller, its own slide).
   * If no H1 is found, the whole text becomes a single song.
   */
  function parseSongs(text, fallbackName) {
    const clean = normalizeText(text);
    if (!clean) return [];

    const lines = clean.split('\n');
    const songs = [];
    let current = null;
    let buf = [];
    let sawH1 = false;
    let pendingTitle = null; // {title, sub} waiting to become first block

    function ensureSong() {
      if (!current) current = { title: fallbackName || 'Lletra', paragraphs: [] };
      return current;
    }
    function flushTitle() {
      if (pendingTitle && current) {
        current.paragraphs.push(makeBlock(pendingTitle.title, 'title', pendingTitle.sub || ''));
        pendingTitle = null;
      }
    }
    function flushBuf() {
      if (!current) return;
      const block = buf.join('\n').trim();
      if (block) {
        flushTitle(); // title slide must come before body content
        const parts = block.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
        for (const p of parts) current.paragraphs.push(makeBlock(p, 'p'));
      }
      buf = [];
    }

    for (const rawLine of lines) {
      const line = rawLine.replace(/\s+$/, '');
      const m1 = line.match(/^#(?!#)\s*(.+?)\s*#*\s*$/);
      if (m1) {
        sawH1 = true;
        if (current) { flushBuf(); flushTitle(); songs.push(current); }
        current = { title: m1[1].trim(), paragraphs: [] };
        pendingTitle = { title: m1[1].trim(), sub: '' };
        buf = [];
        continue;
      }
      const m2 = line.match(/^##(?!#)\s*(.+?)\s*#*\s*$/);
      if (m2) {
        ensureSong();
        // If subtitle comes right after a title (no content yet), attach to title slide
        if (pendingTitle && current.paragraphs.length === 0 && buf.join('').trim() === '') {
          pendingTitle.sub = m2[1].trim();
        } else {
          flushTitle();
          flushBuf();
          // standalone subtitle block (mid-song)
          current.paragraphs.push(makeBlock(m2[1].trim(), 'sub'));
        }
        continue;
      }
      const m3 = line.match(/^###\s*(.+?)\s*#*\s*$/);
      if (m3) {
        ensureSong();
        flushTitle();
        flushBuf();
        current.paragraphs.push(makeBlock(m3[1].trim(), 'section'));
        continue;
      }
      ensureSong();
      buf.push(line);
    }

    if (current) {
      flushBuf();
      flushTitle();
      songs.push(current);
    }

    const nonEmpty = songs.filter((s) => s.paragraphs.length > 0);
    if (nonEmpty.length > 0) return nonEmpty;

    // Titles with no body: show title slide
    if (sawH1 && songs.length > 0) {
      return songs.map((s) => ({ title: s.title, paragraphs: [makeBlock(s.title, 'title', '')] }));
    }

    return [];
  }

  function nameFromFilename(name) {
    return String(name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Lletra';
  }

  function slugify(name) {
    return String(name || 'lletres')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'lletres';
  }

  // ---------- Model helpers ----------
  function currentSong() {
    if (state.songs.length === 0) return null;
    return state.songs[clamp(state.songIndex, 0, state.songs.length - 1)] || null;
  }

  function currentParagraphs() {
    const s = currentSong();
    return s ? s.paragraphs : [];
  }

  function totalSongs() { return state.songs.length; }
  function totalParagraphs() { return currentParagraphs().length; }

  function setSongs(songs, docName) {
    state.songs = (songs || []).filter((s) => s && Array.isArray(s.paragraphs) && s.paragraphs.length > 0)
      .map((s) => ({ title: String(s.title || 'Cançó').trim() || 'Cançó', paragraphs: s.paragraphs.slice() }));
    state.songIndex = 0;
    state.index = 0;
    state.docName = docName || (state.songs[0] ? state.songs[0].title : 'Lletra');
  }

  // ---------- Loading ----------
  function loadSongs(songs, docName, sourceText) {
    const clean = (songs || []).filter((s) => s && s.paragraphs && s.paragraphs.length > 0);
    if (clean.length === 0) {
      setStatus("No s'ha trobat cap text.", 'error');
      return false;
    }
    setSongs(clean, docName);
    // Populate the edit box so the loaded content can be modified.
    if (typeof sourceText === 'string') {
      el.pasteInput.value = sourceText;
    } else {
      el.pasteInput.value = songsToText(state.songs);
    }
    render(true);
    const sCount = state.songs.length;
    const pCount = state.songs.reduce((n, s) => n + s.paragraphs.length, 0);
    const parts = [];
    parts.push(sCount + ' cançó' + (sCount === 1 ? '' : 'ns'));
    parts.push(pCount + ' paràgraf' + (pCount === 1 ? '' : 's'));
    setStatus('Carregat: ' + parts.join(', ') + '.', 'ok');
    if (window.innerWidth <= 860) {
      el.app.classList.add('panel-hidden');
      saveConfig();
    }
    return true;
  }

  function loadText(text, name) {
    const songs = parseSongs(text, name || 'Lletra');
    return loadSongs(songs, name || 'Lletra', text);
  }

  function parseJsonSongs(obj, fallbackName) {
    let items = null;
    let docName = fallbackName || 'Lletres';
    if (Array.isArray(obj)) {
      items = obj;
    } else if (obj && typeof obj === 'object') {
      if (Array.isArray(obj.songs)) {
        items = obj.songs;
        if (typeof obj.name === 'string' && obj.name.trim()) docName = obj.name.trim();
        else if (typeof obj.title === 'string' && obj.title.trim()) docName = obj.title.trim();
      } else if (typeof obj.text === 'string') {
        const title = (typeof obj.title === 'string' && obj.title.trim()) ? obj.title.trim() : docName;
        return { songs: [{ title, paragraphs: parseParagraphs(obj.text) }], docName: title };
      } else {
        return null;
      }
    } else {
      return null;
    }

    const songs = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (typeof it === 'string') {
        const paras = parseParagraphs(it);
        if (paras.length) songs.push({ title: 'Cançó ' + (i + 1), paragraphs: paras });
        continue;
      }
      if (!it || typeof it !== 'object') continue;
      const title = (typeof it.title === 'string' && it.title.trim())
        ? it.title.trim()
        : (typeof it.name === 'string' && it.name.trim() ? it.name.trim() : ('Cançó ' + (i + 1)));
      let paras = [];
      if (Array.isArray(it.paragraphs)) {
        paras = it.paragraphs.map((p) => {
          if (typeof p === 'string') {
            const t = p.trim();
            if (!t) return null;
            const m3 = t.match(/^###\s*(.+?)\s*#*\s*$/);
            if (m3) return makeBlock(m3[1], 'section');
            const m2 = t.match(/^##(?!#)\s*(.+?)\s*#*\s*$/);
            if (m2) return makeBlock(m2[1], 'sub');
            const m1 = t.match(/^#(?!#)\s*(.+?)\s*#*\s*$/);
            if (m1) return makeBlock(m1[1], 'title', '');
            return makeBlock(t, 'p');
          }
          if (p && typeof p === 'object') {
            const t = String(p.t || p.text || '').trim();
            if (!t) return null;
            const k = (p.k === 'sub' || p.kind === 'sub') ? 'sub'
              : (p.k === 'section' || p.kind === 'section') ? 'section'
              : (p.k === 'title' || p.kind === 'title') ? 'title' : 'p';
            return makeBlock(t, k, p.sub || p.subtitle || '');
          }
          return null;
        }).filter(Boolean);
      } else if (typeof it.text === 'string') {
        // If the text already contains # headings, parse fully; otherwise treat as body under this title.
        if (/^#(?!#)\s*/m.test(it.text)) {
          const parsed = parseSongs(it.text, title);
          if (parsed.length === 1) {
            paras = parsed[0].paragraphs;
          } else if (parsed.length > 1) {
            // multiple songs inside one item: flatten into separate songs
            for (const ps of parsed) songs.push(ps);
            continue;
          } else {
            paras = parseParagraphs(it.text);
          }
        } else {
          // Body text (our export format): may start with ## subtitle for the title slide
          const body = parseParagraphs(it.text);
          // If first block is a subtitle, fold it into the title slide
          let sub = '';
          let rest = body;
          if (body.length > 0 && blockKind(body[0]) === 'sub') {
            sub = blockText(body[0]);
            rest = body.slice(1);
          }
          paras = [makeBlock(title, 'title', sub), ...rest];
        }
      } else if (typeof it.lyrics === 'string') {
        if (/^#(?!#)\s*/m.test(it.lyrics)) {
          const parsed = parseSongs(it.lyrics, title);
          if (parsed.length > 0) { for (const ps of parsed) songs.push(ps); continue; }
        }
        const body = parseParagraphs(it.lyrics);
        let sub = '';
        let rest = body;
        if (body.length > 0 && blockKind(body[0]) === 'sub') { sub = blockText(body[0]); rest = body.slice(1); }
        paras = [makeBlock(title, 'title', sub), ...rest];
      }
      // Ensure there is a title slide at start
      if (paras.length > 0 && blockKind(paras[0]) !== 'title') {
        paras.unshift(makeBlock(title, 'title', ''));
      }
      if (paras.length === 0) {
        paras = [makeBlock(title, 'title', '')];
      }
      if (paras.length) songs.push({ title, paragraphs: paras });
    }
    return { songs, docName };
  }

  function loadFromJsonText(text, fallbackName) {
    let obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      setStatus('El fitxer JSON no és vàlid.', 'error');
      return false;
    }
    const parsed = parseJsonSongs(obj, fallbackName);
    if (!parsed) {
      setStatus('Format JSON no reconegut. Usa { "songs": [ { "title": "...", "text": "..." } ] }.', 'error');
      return false;
    }
    // Convert to editable text form so the user can modify it in the textarea.
    const docName = parsed.docName || fallbackName || 'Lletres';
    const songs = (parsed.songs || []).filter((s) => s && s.paragraphs && s.paragraphs.length > 0);
    const asText = songsToText(songs);
    return loadSongs(songs, docName, asText);
  }

  async function loadFromFile(file) {
    if (!file) return;
    setStatus('Llegint arxiu...', '');
    try {
      const text = await file.text();
      const name = nameFromFilename(file.name);
      loadText(text, name);
    } catch (err) {
      console.error(err);
      setStatus("No s'ha pogut llegir l'arxiu.", 'error');
    }
  }

  function loadFromPaste() {
    const text = el.pasteInput.value;
    if (!text.trim()) {
      setStatus('Enganxa primer el text de la lletra.', 'error');
      el.pasteInput.focus();
      return;
    }
    loadText(text, 'Lletra enganxada');
  }

  function blocksToText(blocks) {
    const out = [];
    for (const b of (blocks || [])) {
      const k = blockKind(b);
      if (k === 'title') {
        // Title is stored in the song title field; keep attached subtitle as body content.
        const sub = blockSub(b);
        if (sub) out.push('## ' + sub);
        continue;
      } else if (k === 'sub') {
        out.push('## ' + blockText(b));
      } else if (k === 'section') {
        out.push('### ' + blockText(b));
      } else {
        const t = blockText(b);
        if (t) out.push(t);
      }
    }
    return out.join('\n\n');
  }

  function songToText(song) {
    const lines = [];
    lines.push('# ' + (song.title || 'Cançó'));
    const blocks = song.paragraphs || [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const k = blockKind(b);
      if (k === 'title') {
        const sub = blockSub(b);
        if (sub) lines.push('\n## ' + sub);
        // don't duplicate the # title itself
      } else if (k === 'sub') {
        lines.push('\n## ' + blockText(b));
      } else if (k === 'section') {
        lines.push('\n### ' + blockText(b));
      } else {
        const t = blockText(b);
        if (t) lines.push('\n' + t);
      }
    }
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function songsToText(songs) {
    return (songs || []).map(songToText).filter(Boolean).join('\n\n');
  }

  function saveAsTxt() {
    const text = (el.pasteInput.value || '').trim() || songsToText(state.songs);
    if (!text.trim()) {
      setStatus('No hi ha cap text per desar.', 'error');
      return;
    }
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slugify(state.docName || 'lletres') + '.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus('Text desat (.txt).', 'ok');
  }

  // ---------- Rendering ----------
  let transitionToken = 0;

  function currentParagraph() {
    const paras = currentParagraphs();
    if (paras.length === 0) return null;
    const idx = clamp(state.index, 0, paras.length - 1);
    return paras[idx];
  }

  function setLyricContent(blockOrNull) {
    el.lyricContent.classList.remove('is-subtitle', 'is-title', 'is-section');
    el.lyricContent.style.fontSize = '';
    if (blockOrNull === null) {
      el.lyricContent.innerHTML =
        '<p class="placeholder">Carrega un arxiu <strong>.txt</strong> o enganxa una lletra des del menú.</p>' +
        '<p class="placeholder subtle">Després prem <kbd>Espai</kbd> per avançar. <kbd>↑</kbd>/<kbd>↓</kbd> canvia de cançó.</p>';
      return;
    }
    const kind = blockKind(blockOrNull);
    if (kind === 'title') {
      el.lyricContent.classList.add('is-title');
      const main = document.createElement('div');
      main.className = 'lyric-title-main';
      main.textContent = blockText(blockOrNull);
      el.lyricContent.innerHTML = '';
      el.lyricContent.appendChild(main);
      const sub = blockSub(blockOrNull);
      if (sub) {
        const subEl = document.createElement('div');
        subEl.className = 'lyric-title-sub';
        subEl.textContent = sub;
        el.lyricContent.appendChild(subEl);
      }
      return;
    }
    if (kind === 'sub') {
      el.lyricContent.classList.add('is-subtitle');
      el.lyricContent.textContent = blockText(blockOrNull);
      return;
    }
    if (kind === 'section') {
      el.lyricContent.classList.add('is-section');
      el.lyricContent.textContent = blockText(blockOrNull);
      return;
    }
    el.lyricContent.textContent = blockText(blockOrNull);
  }

  function syncMeta() {
    const song = currentSong();
    const paras = currentParagraphs();
    const total = paras.length;
    const hasContent = total > 0;
    const idx = clamp(state.index, 0, Math.max(0, total - 1));
    state.index = idx;

    if (song) {
      const prefix = state.songs.length > 1 ? (state.songIndex + 1) + '/' + state.songs.length + ' · ' : '';
      el.songName.textContent = prefix + song.title;
    } else {
      el.songName.textContent = state.docName || 'Cap lletra carregada';
    }

    el.progressText.textContent = hasContent ? (idx + 1) + ' / ' + total : '0 / 0';
    const pct = hasContent ? ((idx + 1) / total) * 100 : 0;
    el.progressFill.style.width = pct.toFixed(2) + '%';
    el.prevBtn.disabled = !hasContent || idx === 0;
    el.nextBtn.disabled = !hasContent || idx >= total - 1;
  }

  function render(immediate) {
    syncMeta();
    saveSession();
    const block = currentParagraph();
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fade = (!immediate && !reduceMotion) ? (Number(state.fadeMs) || 0) : 0;

    const token = ++transitionToken;

    if (fade <= 0) {
      el.lyricContent.classList.remove('is-fading');
      setLyricContent(block);
      requestAnimationFrame(() => { if (token === transitionToken) fitText(); });
      return;
    }

    el.lyricContent.classList.add('is-fading');
    window.setTimeout(() => {
      if (token !== transitionToken) return;
      setLyricContent(block);
      fitText();
      void el.lyricContent.offsetWidth;
      el.lyricContent.classList.remove('is-fading');
    }, fade);
  }

  /**
   * Shrink font size (down to a floor) until the current paragraph fits
   * inside the available viewport. Only active when autoFit is enabled.
   */
  function fitText() {
    // Title/section/subtitle use their own CSS clamp sizes; don't override.
    if (el.lyricContent.classList.contains('is-subtitle') ||
        el.lyricContent.classList.contains('is-title') ||
        el.lyricContent.classList.contains('is-section')) {
      el.lyricContent.style.fontSize = '';
      return;
    }
    const base = state.fontSize;
    el.lyricContent.style.fontSize = base + 'px';

    if (!state.autoFit || totalParagraphs() === 0) return;

    const available = el.lyricViewport.clientHeight - 16;
    if (available <= 0) return;

    let size = base;
    const minSize = 20;
    const step = 2;
    let guard = 120;
    while (el.lyricContent.scrollHeight > available && size > minSize && guard-- > 0) {
      size -= step;
      el.lyricContent.style.fontSize = size + 'px';
    }
  }

  function applyTheme() {
    document.body.classList.remove('theme-light', 'theme-sepia');
    if (state.theme === 'light') document.body.classList.add('theme-light');
    else if (state.theme === 'sepia') document.body.classList.add('theme-sepia');

    const buttons = el.themePicker.querySelectorAll('.seg');
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme') === state.theme);
    });
  }

  function applyFontSize() {
    state.fontSize = clamp(Number(el.fontSize.value) || 64, 28, 120);
    el.fontSize.value = String(state.fontSize);
    el.fontSizeValue.textContent = state.fontSize + ' px';
    updateRangeFill(el.fontSize);
    document.documentElement.style.setProperty('--lyric-size', state.fontSize + 'px');
    fitText();
  }

  function applyWidth() {
    state.textWidth = clamp(Number(el.textWidth.value) || 900, 480, 1600);
    el.textWidth.value = String(state.textWidth);
    el.widthValue.textContent = state.textWidth + ' px';
    updateRangeFill(el.textWidth);
    document.documentElement.style.setProperty('--lyric-width', state.textWidth + 'px');
    fitText();
  }

  function applyFade() {
    state.fadeMs = clamp(Math.round(Number(el.fadeDuration.value) || 0), 0, 2000);
    el.fadeDuration.value = String(state.fadeMs);
    el.fadeValue.textContent = state.fadeMs + ' ms';
    updateRangeFill(el.fadeDuration);
    document.documentElement.style.setProperty('--fade-ms', state.fadeMs + 'ms');
  }

  function updateRangeFill(input) {
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const val = Number(input.value) || 0;
    const pct = ((val - min) / (max - min)) * 100;
    input.style.setProperty('--fill', pct + '%');
  }

  function syncControls() {
    el.fontSize.value = String(state.fontSize);
    el.textWidth.value = String(state.textWidth);
    el.fadeDuration.value = String(state.fadeMs);
    el.autoFit.checked = state.autoFit;
    applyFontSize();
    applyWidth();
    applyFade();
    applyTheme();
  }

  // ---------- Navigation ----------
  function next() {
    const paras = currentParagraphs();
    if (paras.length === 0) return;
    if (state.index < paras.length - 1) {
      state.index += 1;
      render();
    }
  }

  function prev() {
    const paras = currentParagraphs();
    if (paras.length === 0) return;
    if (state.index > 0) {
      state.index -= 1;
      render();
    }
  }

  function nextSong() {
    if (state.songs.length === 0) return;
    if (state.songIndex < state.songs.length - 1) {
      state.songIndex += 1;
      state.index = 0;
      render();
    }
  }

  function prevSong() {
    if (state.songs.length === 0) return;
    if (state.songIndex > 0) {
      state.songIndex -= 1;
      state.index = 0;
      render();
    }
  }

  function goFirst() {
    if (totalParagraphs() === 0) return;
    state.index = 0;
    render();
  }

  function goLast() {
    const paras = currentParagraphs();
    if (paras.length === 0) return;
    state.index = paras.length - 1;
    render();
  }

  function togglePanel() {
    el.app.classList.toggle('panel-hidden');
    saveConfig();
  }

  function openPanel() {
    el.app.classList.remove('panel-hidden');
    saveConfig();
  }

  function closePanel() {
    el.app.classList.add('panel-hidden');
    saveConfig();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const target = document.documentElement;
      if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }
  }

  function isEditableTarget(target) {
    if (!target) return false;
    const tag = (target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    if (target.isContentEditable) return true;
    return false;
  }

  // ---------- Events ----------
  function bindEvents() {
    el.fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      loadFromFile(file);
      e.target.value = '';
    });

    el.loadPasteBtn.addEventListener('click', loadFromPaste);
    el.saveTxtBtn.addEventListener('click', saveAsTxt);

    el.fontSize.addEventListener('input', () => {
      applyFontSize();
      saveConfig();
    });
    el.textWidth.addEventListener('input', () => {
      applyWidth();
      saveConfig();
    });
    el.fadeDuration.addEventListener('input', () => {
      applyFade();
      saveConfig();
    });
    el.autoFit.addEventListener('change', () => {
      state.autoFit = el.autoFit.checked;
      saveConfig();
      fitText();
    });

    el.themePicker.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme]');
      if (!btn) return;
      state.theme = btn.getAttribute('data-theme');
      applyTheme();
      saveConfig();
    });

    el.prevBtn.addEventListener('click', prev);
    el.nextBtn.addEventListener('click', next);
    el.openPanelBtn.addEventListener('click', openPanel);
    el.closePanelBtn.addEventListener('click', closePanel);
    el.fullscreenBtn.addEventListener('click', toggleFullscreen);

    el.lyricViewport.addEventListener('click', (e) => {
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.toString()) return;
      if (e.button !== 0) return;
      next();
    });

    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      const inField = isEditableTarget(e.target);

      if (e.key === 'Escape') {
        if (window.innerWidth <= 860 && !el.app.classList.contains('panel-hidden')) {
          closePanel();
          e.preventDefault();
        }
        return;
      }

      if (inField) return;

      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        next();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        prev();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        nextSong();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        prevSong();
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        goFirst();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        goLast();
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        togglePanel();
        return;
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { fitText(); }, 60);
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => fitText()).catch(() => {});
    }

    // Save everything when the window/tab closes or is hidden
    const saveAll = () => { saveConfig(); saveSession(); };
    window.addEventListener('pagehide', saveAll);
    window.addEventListener('beforeunload', saveAll);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveAll();
    });
  }

  // ---------- Init ----------
  function init() {
    loadConfig();
    syncControls();
    bindEvents();

    const saved = loadSession();
    if (saved) {
      // Restore the last session: config is already applied, now text + position.
      loadText(saved.text, saved.docName || 'Lletres');
      state.songIndex = clamp(Number(saved.songIndex) || 0, 0, Math.max(0, state.songs.length - 1));
      state.index = clamp(Number(saved.index) || 0, 0, Math.max(0, currentParagraphs().length - 1));
      render(true);
      setStatus('Sessió recuperada (configuració, text i posició).', 'ok');
      return;
    }

    // Demo content (shows # title, ## subtitle, ### section)
    const demo = [
      '# Benvinguda',
      '## Com utilitzar l\'app',
      'Carrega un arxiu .txt o .json, o enganxa el text directament\ndes del menú de l\'esquerra.',
      'Ajusta la mida de la lletra fins que et sigui còmode.\nSi "Ajusta automàticament" està activat, el paràgraf\ns\'encongirà perquè càpiga sencer a la pantalla.',
      '',
      '# Com funciona',
      '## Guia ràpida',
      '### Navegació',
      'Prem la barra espaiadora o la fletxa dreta\nper passar al paràgraf següent.',
      'Fes servir les fletxes amunt i avall\nper canviar de cançó (títols amb #).',
      '### Format',
      '# Títol de cançó\n## Subtítol (sota el títol)\n### Secció (estrofa, tornada...)',
      'Pots desar el text com a fitxer .txt\ni tornar-lo a carregar més tard.',
      '',
      '# Bon assaig 🎶',
      '## A tocar!',
      'Que vagi bé l\'assaig!'
    ].join('\n');

    loadText(demo, 'Demo');
    // keep panel visible on first load (loadText may hide on small screens)
    // but respect saved config; only force-visible on wide first run if no config
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
