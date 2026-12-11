/* Xinrui Zhou — a personal index, drawn as a 1-bit timeline.
 * No build step, no dependencies. */
(() => {
  'use strict';

  const SITE = window.SITE || {};
  const USER = SITE.github || 'nyxioe';
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ───────── helpers ───────── */

  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const utc = iso => new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  const fmtDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } },
  };
  const session = {
    get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* storage unavailable */ } },
  };
  const el = (tag, attrs = {}, text) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  };
  const svgEl = (tag, attrs = {}, text) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  };
  // Draw a tiny bitmap ("#" = ink) as a crisp SVG icon.
  function pixelIcon(rows) {
    let rects = '';
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '#') rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }));
    return `<svg class="px" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
  }

  // Draw a larger bitmap ("#" = ink) as one SVG, merging runs of ink into single rects.
  function bitmapSVG(rows, label) {
    const w = rows[0].length, h = rows.length;
    let rects = '';
    rows.forEach((row, y) => {
      for (let x = 0; x < w; x++) {
        if (row[x] !== '#') continue;
        let end = x;
        while (row[end + 1] === '#') end++;
        rects += `<rect x="${x}" y="${y}" width="${end - x + 1}" height="1"/>`;
        x = end;
      }
    });
    const node = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': label });
    node.innerHTML = rects;
    return node;
  }

  // Pages, in menu order. The key is the hash route.
  const PAGES = [
    ['about', 'About'],
    ['reading', 'Reading'],
    ['kitchen', 'Kitchen'],
    ['work', 'Chapters'],
    ['visitors', 'Visitors'],
  ];
  const PAGE_NAME = Object.fromEntries(PAGES.map(([k, v]) => [`#/${k}`, v]));


  /* ───────── The timeline (home) ───────── */

  // 1-bit fills: [id, tile size, ink rects]. Mirrors .pat-0 … .pat-5 in styles.css.
  const PATTERNS = [
    ['tl-p0', 4, [[0, 0, 4, 4]]],
    ['tl-p1', 4, [[0, 0, 2, 2], [2, 2, 2, 2]]],
    ['tl-p2', 4, [[0, 0, 4, 2]]],
    ['tl-p3', 8, [[0, 0, 2, 2], [2, 2, 2, 2], [4, 4, 2, 2], [6, 6, 2, 2]]],
    ['tl-p4', 4, [[0, 0, 2, 2]]],
    ['tl-p5', 4, [[0, 0, 2, 4]]],
  ];
  // Past chapters in time order: checker, stripes, diagonal, sparse dots (the pause), then around again.
  // The open-ended chapter (now) is always solid.
  const CHAPTER_FILL = ['tl-p1', 'tl-p2', 'tl-p3', 'tl-p4', 'tl-p5'];
  const HABIT_DASH = ['6 2', '2 2', '8 2 2 2', '4 4'];
  const FADE_MS = 450;

  // Drawn at the SVG's real width, so text is always its CSS size (no scaling).
  function geometry(width) {
    const W = Math.max(280, width);
    return W < 600
      ? { compact: true, W, X0: 14, X1: W - 14, TOP: 64, LANE: 52, AXIS_GAP: 46, V_GAP: 54, V_STEP: 30 }
      : { compact: false, W, X0: 204, X1: W - 34, TOP: 52, LANE: 46, AXIS_GAP: 34, V_GAP: 42, V_STEP: 26 };
  }

  /* The little me (SITE.walker) who walks the axis from the start of the timeline to "now" each time
   * it plays, then stands by the cursor. Drawn in 2 px pixels like the rest; the position snaps to them.
   * With reduced motion it is simply standing there. Survives rebuilds: a resize mid-walk carries on. */
  const WALK_PX = 2;
  const STEP_MS = 160;                 // one frame of the walk
  function createWalker(sprite) {
    const frames = (sprite && Array.isArray(sprite.frames) ? sprite.frames : []).filter(f => Array.isArray(f) && f.length);
    const w = frames.length ? Math.max(...frames.flat().map(r => r.length)) * WALK_PX : 0;
    const h = frames.length ? Math.max(...frames.map(f => f.length)) * WALK_PX : 0;
    let node = null, poses = [], from = 0, to = 0, feet = 0;
    let shown = false, p = 1, walked = 0, ms = 0, raf = 0, last = 0;

    // One frame as runs of ink and paper pixels.
    function pose(rows) {
      const g = svgEl('g');
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const c = row[x];
          if (c !== '#' && c !== 'o') continue;
          let end = x;
          while (row[end + 1] === c) end++;
          g.append(svgEl('rect', { class: c === '#' ? 'tl-me-ink' : 'tl-me-paper', x: x * WALK_PX, y: y * WALK_PX, width: (end - x + 1) * WALK_PX, height: WALK_PX }));
          x = end;
        }
      });
      return g;
    }
    function place() {
      if (!node) return;
      const x = from + Math.round(p * Math.max(0, to - from) / WALK_PX) * WALK_PX;
      node.setAttribute('transform', `translate(${x} ${feet - h})`);
      node.setAttribute('visibility', shown ? 'visible' : 'hidden');
      const f = p < 1 ? Math.floor(walked / STEP_MS) % poses.length : poses.length - 1;
      poses.forEach((g, i) => g.setAttribute('visibility', i === f ? 'inherit' : 'hidden'));
    }
    function tick(now) {
      const dt = last ? Math.min(100, now - last) : 0;
      last = now;
      walked += dt;
      p = Math.min(1, p + dt / ms);
      place();
      raf = p < 1 ? requestAnimationFrame(tick) : 0;
    }
    return {
      height: h,
      // Called by each build: where the axis runs and where its feet go, in the SVG's units.
      mount(layer, x0, x1, y) {
        if (!frames.length) return;
        from = x0; to = x1 - w; feet = y;
        node = svgEl('g', { class: 'tl-me', 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' });
        poses = frames.map(pose);
        node.append(...poses);
        layer.append(node);
        place();
      },
      walk() {
        if (!frames.length) return;
        shown = true;
        cancelAnimationFrame(raf);
        raf = 0;
        if (reduceMotion.matches) { p = 1; place(); return; }
        // Faster across a wide timeline, but never a sprint or a crawl.
        ms = clamp(Math.max(0, to - from) / 160, 2.5, 5) * 1000;
        p = 0; walked = 0; last = 0;
        place();
        raf = requestAnimationFrame(tick);
      },
    };
  }

  function createTimeline(svg, lens) {
    let items = [];          // animated nodes: { node, key, delay }
    let started = null;      // when the first reveal began (performance.now())
    let wantShow = false;    // the home view is visible, so reveal as soon as there is something to show
    let life = null;
    let lastW = 0;
    let stripTimer = 0;
    const seen = new Set();  // keys already revealed once
    const walker = createWalker(SITE.walker);

    const lensK = lens.querySelector('.lens-kicker');
    const lensT = lens.querySelector('.lens-title');
    const lensM = lens.querySelector('.lens-meta');
    const lensMore = lens.querySelector('.lens-more');
    function setLens(kicker, title, meta, more, on = true) {
      lensK.textContent = kicker; lensT.textContent = title; lensM.textContent = meta;
      lensMore.hidden = !more;
      if (more) { lensMore.href = more; lensMore.textContent = `More on ${PAGE_NAME[more] || 'this'} →`; }
      lens.classList.toggle('on', on);
    }
    function resetLens() {
      setLens('Up close', 'Hover over or tap the timeline.',
        'Each bar is a chapter. The dashed lines are habits I’ve kept since before 2026.', null, false);
    }
    function clear() {
      svg.classList.remove('dim');
      svg.querySelectorAll('.on, .lit').forEach(n => n.classList.remove('on', 'lit'));
      resetLens();
    }
    function highlight(lit, on, kicker, title, meta, more) {
      clear();
      svg.classList.add('dim');
      for (const n of lit) n.classList.add('lit');
      on.classList.add('on');
      setLens(kicker, title, meta, more);
    }
    function examine(node, show, label) {
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'button');
      if (label) node.setAttribute('aria-label', label);
      node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
      node.addEventListener('focus', show);
      node.addEventListener('blur', e => { if (!lens.contains(e.relatedTarget)) clear(); });
      node.addEventListener('click', show);
    }

    /* Reveal */
    function prep(list) {
      for (const { node } of list) { node.classList.remove('tl-in'); node.classList.add('tl-pre'); }
    }
    function run(list) {
      if (!list.length) return;
      if (reduceMotion.matches) { for (const { node } of list) node.classList.remove('tl-pre'); return; }
      void svg.getBoundingClientRect(); // commit the hidden state so the fade has a start
      let longest = 0;
      for (const { node, delay } of list) {
        node.style.setProperty('--d', `${Math.round(delay)}ms`);
        node.classList.add('tl-in');
        node.classList.remove('tl-pre');
        longest = Math.max(longest, delay);
      }
      clearTimeout(stripTimer);
      stripTimer = setTimeout(() => svg.querySelectorAll('.tl-in').forEach(n => n.classList.remove('tl-in')), longest + FADE_MS + 60);
    }
    function start() {
      started = performance.now();
      for (const it of items) seen.add(it.key);
      run(items);
      walker.walk();
    }

    function build(data) {
      life = data;
      const width = Math.round(svg.getBoundingClientRect().width);
      if (!width) return; // hidden; the resize observer builds it once it shows
      lastW = width;
      const G = geometry(width);
      const { X0, X1, TOP, LANE, W } = G;
      svg.replaceChildren();
      clear();
      items = [];
      const r = seeded(20200101);
      const tStart = utc(life.start || '2020-01-01').getTime();
      const tEnd = Date.now();
      const xOf = d => Math.round(X0 + clamp((d.getTime() - tStart) / (tEnd - tStart), 0, 1) * (X1 - X0));
      const track = (node, key, delay) => items.push({ node, key, delay });

      const chapters = (life.limbs || [])
        .map(l => ({ ...l, start: utc(l.start), end: l.end === 'now' ? null : utc(l.end) }))
        .sort((a, b) => a.start - b.start);
      const vines = life.vines || [];
      const marks = life.marks || [];
      // Room above the axis for the walker: clear of the last bar, and on narrow screens of the names under it.
      const walkRoom = walker.height ? walker.height + 1 + (G.compact ? 30 : 10) : 0;
      const axisY = TOP + (chapters.length - 1) * LANE + 16 + Math.max(G.AXIS_GAP, walkRoom);
      const vTop = axisY + G.V_GAP;
      const height = vTop + Math.max(0, vines.length - 1) * G.V_STEP + 22;
      svg.setAttribute('viewBox', `0 0 ${W} ${height}`);

      // Pattern tiles
      const defs = svgEl('defs');
      for (const [id, size, rects] of PATTERNS) {
        const p = svgEl('pattern', { id, width: size, height: size, patternUnits: 'userSpaceOnUse' });
        p.append(svgEl('rect', { class: 'pp', width: size, height: size }));
        for (const [x, y, w, h] of rects) p.append(svgEl('rect', { class: 'pk', x, y, width: w, height: h }));
        defs.append(p);
      }
      svg.append(defs);

      const layers = {};
      for (const name of ['grid', 'rows', 'leaves', 'vines', 'marks', 'walker', 'now']) {
        layers[name] = svgEl('g', { class: `layer-${name}` });
        svg.append(layers[name]);
      }

      /* Year gridlines and labels. On narrow screens, every other year. */
      const lastYear = new Date(tEnd).getUTCFullYear();
      for (let yr = new Date(tStart).getUTCFullYear(); yr <= lastYear; yr++) {
        const d = new Date(Date.UTC(yr, 0, 1));
        if (d.getTime() < tStart) continue;
        const x = xOf(d);
        layers.grid.append(svgEl('line', { class: 'tl-grid', x1: x, y1: TOP - 26, x2: x, y2: axisY }));
        if (!G.compact || yr % 2 === 0) {
          layers.grid.append(svgEl('text', { class: 'tl-year', x, y: axisY + 22, 'text-anchor': 'middle' }, String(yr)));
        }
      }
      layers.grid.append(svgEl('line', { class: 'tl-axis', x1: X0, y1: axisY, x2: X1, y2: axisY }));

      /* Chapter rows */
      chapters.forEach((ch, i) => {
        const cy = TOP + i * LANE + 16;
        const xs = xOf(ch.start);
        const xe = ch.end ? xOf(ch.end) : X1;
        const leaves = ch.leaves || [];
        const span = ch.span || '';
        const g = svgEl('g', { class: 'ch' });
        const [nameAt, spanAt] = G.compact
          ? [{ x: X0, y: cy + 21 }, { x: X1, y: cy + 21, 'text-anchor': 'end' }]
          : [{ x: X0 - 26, y: cy - 1, 'text-anchor': 'end' }, { x: X0 - 26, y: cy + 15, 'text-anchor': 'end' }];
        const fill = ch.end ? CHAPTER_FILL[i % CHAPTER_FILL.length] : 'tl-p0';
        g.append(
          svgEl('rect', { class: 'tl-hit', x: 0, y: cy - 20, width: W, height: G.compact ? 46 : 42 }),
          svgEl('text', { class: 'ch-name', ...nameAt }, ch.name),
          svgEl('text', { class: 'ch-span', ...spanAt }, span),
          svgEl('rect', { class: 'ch-bar', x: xs, y: cy - 4, width: Math.max(8, xe - xs), height: 8, fill: `url(#${fill})` }));
        layers.rows.append(g);
        track(g, `ch:${ch.key}`, 60 + i * 80);

        const lit = [g];
        const count = leaves.length > 1 ? ' The ticks above the bar have more.' : '';
        examine(g, () => highlight(lit, g, `Chapter · ${span}`, ch.name, `${ch.blurb || ''}${count}`.trim(), ch.more),
          `${ch.name}, ${span}. ${ch.blurb || ''}${leaves.length > 1 ? ` Includes ${leaves.map(l => l.title).join(', ')}.` : ''}`);

        // Details are small ticks above the bar. Pointer users can poke them; keyboard and
        // screen-reader users get the same list from the chapter itself, so they are not tab stops.
        const gap = leaves.length ? (xe - xs) / leaves.length : 0;
        leaves.forEach((leaf, j) => {
          const lx = Math.round(xs + gap * (j + 0.5));
          const len = 8 + Math.round(r() * 2) * 2;
          const top = cy - 4 - len;
          const hitW = Math.max(8, Math.min(16, gap));
          const node = svgEl('g', { class: 'ch-leaf' });
          node.append(
            svgEl('rect', { class: 'tl-hit', x: Math.round(lx - hitW / 2), y: top - 6, width: Math.round(hitW), height: len + 8 }),
            svgEl('rect', { class: 'leaf-stem', x: lx - 1, y: top, width: 2, height: len }),
            svgEl('rect', { class: 'leaf-tip', x: lx - 2, y: top - 4, width: 4, height: 4 }));
          layers.leaves.append(node);
          lit.push(node);
          track(node, `leaf:${ch.key}:${leaf.title}`, 220 + i * 80 + j * 30);
          const show = () => highlight(lit, node, leaf.year || span, leaf.title, leaf.text || '', ch.more);
          node.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
          node.addEventListener('click', e => { e.stopPropagation(); show(); });
        });
      });

      /* Habits: dashed threads that started before the timeline does */
      const vineAt = {};
      vines.forEach((vine, i) => {
        const y = vTop + i * G.V_STEP;
        const g = svgEl('g', { class: 'tl-vine-g' });
        g.append(
          svgEl('rect', { class: 'tl-hit', x: 0, y: y - (G.compact ? 22 : 12), width: W, height: G.compact ? 28 : 24 }),
          svgEl('line', { class: 'tl-vine-line', x1: X0, y1: y, x2: X1, y2: y, 'stroke-dasharray': HABIT_DASH[i % HABIT_DASH.length] }),
          // A small arrowhead at the left: the habit runs back past 2026.
          svgEl('path', { class: 'tl-vine-tail', d: `M${X0 - 6} ${y}l5 -4v8z` }),
          svgEl('text', G.compact ? { class: 'tl-vine-label', x: X0, y: y - 8 }
            : { class: 'tl-vine-label', x: X0 - 26, y: y + 4, 'text-anchor': 'end' }, vine.label));
        layers.vines.append(g);
        vineAt[vine.label] = { y, g };
        track(g, `vine:${vine.label}`, 300 + i * 60);
        examine(g, () => highlight([g, ...(g._marks || [])], g, 'Habit · since before 2026', vine.title, vine.text, vine.more),
          `Habit: ${vine.title}. ${vine.text}`);
      });

      /* Personal bests, pinned to their habit on the day */
      marks.forEach((mark, i) => {
        const vine = vineAt[mark.vine];
        if (!vine) return;
        const date = utc(mark.date);
        const x = xOf(date), y = vine.y;
        const g = svgEl('g', { class: 'tl-mark-g' });
        g.append(
          svgEl('rect', { class: 'tl-hit', x: x - 12, y: y - 12, width: 24, height: 24 }),
          svgEl('rect', { class: 'tl-mark', x: x - 5, y: y - 5, width: 10, height: 10 }),
          svgEl('rect', { class: 'tl-mark-dot', x: x - 1, y: y - 1, width: 2, height: 2 }));
        layers.marks.append(g);
        (vine.g._marks ||= []).push(g);
        track(g, `mark:${mark.vine}:${mark.date}`, 520 + i * 60);
        const when = fmtDate.format(date);
        examine(g, () => highlight([vine.g, g], g, `Personal best · ${when}`, mark.title, mark.text || ''),
          `Personal best, ${when}: ${mark.title}. ${mark.text || ''}`);
      });

      /* "Now" at the end of the axis: a blinking cursor */
      const nowG = svgEl('g', { class: 'tl-now', 'aria-hidden': 'true' });
      nowG.append(
        svgEl('line', { class: 'tl-today-line', x1: X1, y1: TOP - 26, x2: X1, y2: axisY }),
        svgEl('rect', { class: 'tl-now-cur', x: X1 - 3, y: axisY - 12, width: 6, height: 11 }),
        svgEl('text', { class: 'tl-now-label', x: X1, y: TOP - 32, 'text-anchor': 'end' }, 'now'));
      layers.now.append(nowG);
      track(nowG, 'now', 600);

      // The walker's feet on the axis (2 px thick, centred on axisY); it stops a step short of the cursor.
      walker.mount(layers.walker, X0, X1 - 3 - 4, axisY - 1);

      // Before the first reveal everything waits hidden. After it, only what is new
      // (or still mid-fade) animates; a rebuild never replays what is already on screen.
      if (started === null) { prep(items); if (wantShow) start(); return; }
      const t = performance.now();
      const fresh = items
        .filter(it => !seen.has(it.key) || started + it.delay + FADE_MS > t)
        .map(it => ({ ...it, delay: Math.max(0, started + it.delay - t) }));
      for (const it of items) seen.add(it.key);
      prep(fresh);
      run(fresh);
    }

    /* Wiring that survives rebuilds */
    const offTimeline = n => !svg.contains(n) && !lens.contains(n);
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && offTimeline(e.relatedTarget)) clear(); });
    lens.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && offTimeline(e.relatedTarget)) clear(); });
    lensMore.addEventListener('blur', e => { if (offTimeline(e.relatedTarget)) clear(); });
    svg.addEventListener('keydown', e => {
      if (e.key === 'Escape') { clear(); document.activeElement?.blur?.(); }
    });
    lens.querySelector('.lens-close')?.addEventListener('click', clear);
    document.addEventListener('pointerdown', e => {
      if (lens.classList.contains('on') && offTimeline(e.target)) clear();
    });
    let pending = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        const w = Math.round(svg.getBoundingClientRect().width);
        if (life && w && Math.abs(w - lastW) >= 2) build(life);
      });
    }).observe(svg);

    return {
      build,
      reset: clear,
      show() {
        wantShow = true;
        if (started === null && items.length) start();
      },
      replay() {
        if (!items.length) return;
        clear();
        started = performance.now();
        prep(items);
        run(items);
        walker.walk();
      },
    };
  }


  /* ───────── Masthead, Now, reading, kitchen ───────── */

  function buildMastheads() {
    for (const head of document.querySelectorAll('[data-masthead]')) {
      const nav = el('nav', { class: 'site-nav', 'aria-label': 'Site' });
      for (const [key, label] of PAGES) nav.append(el('a', { href: `#/${key}`, 'data-page': key }, label));
      head.replaceChildren(
        el('a', { class: 'wordmark', href: '#/' }, SITE.name || 'Home'),
        nav);
    }
  }

  function renderNow() {
    const list = document.querySelector('[data-now]');
    if (list) {
      list.replaceChildren(...(SITE.now || []).map(([label, text]) => {
        const row = el('div');
        row.append(el('dt', {}, label), el('dd', {}, text));
        return row;
      }));
    }
    const stamp = SITE.updated ? `Updated ${SITE.updated}` : '';
    for (const n of document.querySelectorAll('[data-updated]')) n.textContent = stamp;
  }

  function renderAvatar() {
    const card = document.querySelector('[data-avatar]');
    const a = SITE.avatar;
    if (!card) return;
    if (!a || !(a.rows || []).length) { card.remove(); return; }
    const head = el('div', { class: 'avatar-head' });
    head.append(el('span', {}, a.title || ''));
    const screen = el('div', { class: 'avatar-screen' });
    screen.append(bitmapSVG(a.rows, a.alt || SITE.name || 'Portrait'));
    card.replaceChildren(head, screen);
  }

  function renderPersonalIndexes() {
    const reading = document.querySelector('[data-reading-list]');
    const kitchen = document.querySelector('[data-kitchen-list]');
    if (reading) {
      reading.replaceChildren(...(SITE.reading || []).map(book => {
        const item = el('article', { class: 'reading-entry' });
        item.append(el('h3', {}, book.title));
        if (book.original) item.append(el('p', { class: 'reading-original', lang: 'zh' }, book.original));
        item.append(el('p', { class: 'reading-author' }, book.author));
        if (book.note) item.append(el('p', { class: 'reading-note' }, book.note));
        return item;
      }));
    }
    if (kitchen) {
      const data = SITE.kitchen || {};
      const groups = [
        ['Dishes', data.dishes],
        ['Buns and bread', data.pastries],
        ['Dumplings and wontons', data.filled],
      ].filter(([, list]) => (list || []).length);
      const nodes = groups.map(([title, list]) => {
        const section = el('section', { class: 'kitchen-group' });
        const ul = el('ul');
        for (const item of list) ul.append(el('li', {}, item));
        section.append(el('h3', {}, title), ul);
        return section;
      });
      if (data.favoriteFilling) {
        const favorite = el('p', { class: 'kitchen-favorite' });
        favorite.append(el('span', { class: 'mono' }, 'Favorite filling'), document.createTextNode(data.favoriteFilling));
        nodes.push(favorite);
      }
      kitchen.replaceChildren(...nodes);
    }
  }


  // The Chapters page, from the same LIFE.limbs that draw the timeline (newest first).
  function renderChapters() {
    const host = document.querySelector('[data-chapters]');
    if (!host) return;
    const life = window.LIFE || {};
    const section = (label, title) => {
      const sec = el('section', { class: 'work-sec' });
      const h2 = el('h2');
      h2.append(el('span', { class: 'sec-letter' }, label), document.createTextNode(` ${title}`));
      sec.append(h2);
      return sec;
    };
    const nodes = (life.limbs || [])
      .filter(l => l.page)
      .sort((a, b) => utc(b.start) - utc(a.start))
      .map(({ page }) => {
        const sec = section(page.label || '', page.title || '');
        if (page.when) sec.append(el('p', { class: 'when' }, page.when));
        if (page.text) sec.append(el('p', {}, page.text));
        if ((page.list || []).length) {
          const ul = el('ul', { class: 'entries timeline' });
          for (const [when, text] of page.list) {
            const li = el('li');
            li.append(el('span', { class: 'mono' }, when), document.createTextNode(` ${text}`));
            ul.append(li);
          }
          sec.append(ul);
        }
        return sec;
      });
    if ((life.awards || []).length) {
      const sec = section('Awards', 'Recognition');
      const ul = el('ul', { class: 'entries' });
      for (const award of life.awards) ul.append(el('li', {}, award));
      sec.append(ul);
      nodes.push(sec);
    }
    host.replaceChildren(...nodes);
  }


  /* ───────── Visitors: a globe of where people drop in from ───────── */

  // Made-up visits for the preview, until the counter is live. [city, country, lat, lon, weight]
  const SAMPLE_CITIES = [
    ['Shanghai', 'CN', 31.23, 121.47, 30], ['Beijing', 'CN', 39.9, 116.4, 26], ['Shenzhen', 'CN', 22.54, 114.06, 16],
    ['Hangzhou', 'CN', 30.27, 120.16, 14], ['Guangzhou', 'CN', 23.13, 113.26, 10], ['Chengdu', 'CN', 30.57, 104.07, 9],
    ['Nanjing', 'CN', 32.06, 118.8, 7], ['Wuhan', 'CN', 30.59, 114.31, 6], ['Xi’an', 'CN', 34.34, 108.94, 5],
    ['Hong Kong', 'HK', 22.32, 114.17, 9], ['Taipei', 'TW', 25.03, 121.57, 6], ['Singapore', 'SG', 1.35, 103.82, 10],
    ['Tokyo', 'JP', 35.68, 139.69, 9], ['Seoul', 'KR', 37.57, 126.98, 5], ['Bangkok', 'TH', 13.76, 100.5, 2],
    ['Kuala Lumpur', 'MY', 3.14, 101.69, 2], ['Jakarta', 'ID', -6.21, 106.85, 2], ['Bengaluru', 'IN', 12.97, 77.59, 5],
    ['Mumbai', 'IN', 19.08, 72.88, 3], ['Dubai', 'AE', 25.2, 55.27, 2], ['Tel Aviv', 'IL', 32.09, 34.78, 2],
    ['San Francisco', 'US', 37.77, -122.42, 18], ['Seattle', 'US', 47.61, -122.33, 7], ['Los Angeles', 'US', 34.05, -118.24, 6],
    ['New York', 'US', 40.71, -74.01, 12], ['Boston', 'US', 42.36, -71.06, 6], ['Austin', 'US', 30.27, -97.74, 4],
    ['Chicago', 'US', 41.88, -87.63, 4], ['Toronto', 'CA', 43.65, -79.38, 5], ['Vancouver', 'CA', 49.28, -123.12, 4],
    ['Mexico City', 'MX', 19.43, -99.13, 2], ['São Paulo', 'BR', -23.55, -46.63, 2], ['Buenos Aires', 'AR', -34.6, -58.38, 1],
    ['London', 'GB', 51.51, -0.13, 10], ['Dublin', 'IE', 53.35, -6.26, 2], ['Paris', 'FR', 48.86, 2.35, 5],
    ['Berlin', 'DE', 52.52, 13.4, 5], ['Amsterdam', 'NL', 52.37, 4.9, 4], ['Zurich', 'CH', 47.38, 8.54, 3],
    ['Stockholm', 'SE', 59.33, 18.07, 2], ['Madrid', 'ES', 40.42, -3.7, 2], ['Lisbon', 'PT', 38.72, -9.14, 2],
    ['Warsaw', 'PL', 52.23, 21.01, 1], ['Istanbul', 'TR', 41.01, 28.98, 1], ['Cape Town', 'ZA', -33.92, 18.42, 1],
    ['Nairobi', 'KE', -1.29, 36.82, 1], ['Lagos', 'NG', 6.52, 3.38, 1], ['Sydney', 'AU', -33.87, 151.21, 5],
    ['Melbourne', 'AU', -37.81, 144.96, 3], ['Auckland', 'NZ', -36.85, 174.76, 1], ['Reykjavík', 'IS', 64.15, -21.94, 0.5],
  ];
  // In the preview, "you" is a guess from the browser's time zone. The live counter uses Cloudflare's guess.
  const TZ_SPOTS = {
    'Asia/Shanghai': [31.2, 121.5], 'Asia/Chongqing': [29.6, 106.5], 'Asia/Urumqi': [43.8, 87.6],
    'Asia/Hong_Kong': [22.3, 114.2], 'Asia/Macau': [22.2, 113.5], 'Asia/Taipei': [25, 121.6],
    'Asia/Tokyo': [35.7, 139.7], 'Asia/Seoul': [37.6, 127], 'Asia/Singapore': [1.35, 103.8],
    'Asia/Kuala_Lumpur': [3.1, 101.7], 'Asia/Bangkok': [13.8, 100.5], 'Asia/Jakarta': [-6.2, 106.8],
    'Asia/Manila': [14.6, 121], 'Asia/Ho_Chi_Minh': [10.8, 106.6], 'Asia/Saigon': [10.8, 106.6],
    'Asia/Kolkata': [28.6, 77.2], 'Asia/Calcutta': [28.6, 77.2], 'Asia/Dubai': [25.2, 55.3],
    'Asia/Jerusalem': [31.8, 35.2], 'Europe/London': [51.5, -0.1], 'Europe/Dublin': [53.3, -6.3],
    'Europe/Paris': [48.9, 2.4], 'Europe/Berlin': [52.5, 13.4], 'Europe/Amsterdam': [52.4, 4.9],
    'Europe/Brussels': [50.8, 4.4], 'Europe/Madrid': [40.4, -3.7], 'Europe/Lisbon': [38.7, -9.1],
    'Europe/Rome': [41.9, 12.5], 'Europe/Zurich': [47.4, 8.5], 'Europe/Vienna': [48.2, 16.4],
    'Europe/Stockholm': [59.3, 18.1], 'Europe/Oslo': [59.9, 10.8], 'Europe/Copenhagen': [55.7, 12.6],
    'Europe/Helsinki': [60.2, 24.9], 'Europe/Warsaw': [52.2, 21], 'Europe/Prague': [50.1, 14.4],
    'Europe/Istanbul': [41, 29], 'Europe/Moscow': [55.8, 37.6], 'America/New_York': [40.7, -74],
    'America/Toronto': [43.7, -79.4], 'America/Chicago': [41.9, -87.6], 'America/Denver': [39.7, -105],
    'America/Phoenix': [33.4, -112.1], 'America/Los_Angeles': [34.1, -118.2], 'America/Vancouver': [49.3, -123.1],
    'America/Mexico_City': [19.4, -99.1], 'America/Sao_Paulo': [-23.6, -46.6], 'America/Argentina/Buenos_Aires': [-34.6, -58.4],
    'America/Bogota': [4.7, -74.1], 'America/Lima': [-12, -77], 'America/Santiago': [-33.4, -70.7],
    'Australia/Sydney': [-33.9, 151.2], 'Australia/Melbourne': [-37.8, 145], 'Australia/Brisbane': [-27.5, 153],
    'Australia/Perth': [-31.95, 115.9], 'Pacific/Auckland': [-36.8, 174.8], 'Africa/Johannesburg': [-26.2, 28],
    'Africa/Lagos': [6.5, 3.4], 'Africa/Nairobi': [-1.3, 36.8], 'Africa/Cairo': [30, 31.2],
  };
  const POLL_MS = 20000;
  const LOG_MAX = 8;
  const TOP_MAX = 6;
  const TOP_FILLS = ['pat-0', 'pat-1', 'pat-2', 'pat-3', 'pat-4', 'pat-5'];

  const regionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
  const countryName = code => {
    if (!code) return 'Somewhere';
    try { return (regionNames && regionNames.of(code)) || code; } catch { return code; }
  };
  const placeName = p => (p.city ? `${p.city}, ${countryName(p.country)}` : countryName(p.country));
  const placeKey = p => (p.city ? `${p.country}|${p.city}` : `${p.country}|${Math.round(p.lat)},${Math.round(p.lon)}`);
  const fmtInt = n => Math.round(n).toLocaleString('en-US');
  const fmtClock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
  const fmtDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  const plural = (n, one, many) => `${fmtInt(n)} ${n === 1 ? one : many}`;
  const listJoin = items => {
    try { return new Intl.ListFormat('en', { type: 'conjunction' }).format(items); } catch { return items.join(', '); }
  };
  function ago(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${plural(Math.round(s / 3600), 'hour', 'hours')} ago`;
    return fmtDay.format(t);
  }

  // Everything the page draws, in one shape, whether it came from the counter or the sample:
  // { total, today, places: [{ key, city, country, lat, lon, n }], recent: [{ key, city, country, lat, lon, t }], you }
  function normalizeStats(d) {
    const num = v => (Number.isFinite(+v) ? +v : 0);
    const spot = p => (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && (p.lat !== null && p.lon !== null)
      ? { city: String(p.city || ''), country: String(p.country || '').toUpperCase(), lat: +p.lat, lon: +p.lon }
      : null);
    const places = new Map();
    for (const raw of d.places || []) {
      const s = spot(raw);
      if (!s) continue;
      const key = placeKey(s);
      const known = places.get(key);
      if (known) known.n += Math.max(1, num(raw.n));
      else places.set(key, { ...s, key, n: Math.max(1, num(raw.n)) });
    }
    const recent = (d.recent || [])
      .map(v => { const s = spot(v); return s && { ...s, key: placeKey(s), t: num(v.t), id: num(v.id) }; })
      .filter(Boolean)
      .sort((a, b) => b.id - a.id || b.t - a.t);
    const you = spot(d.you);
    const list = [...places.values()];
    return { total: Math.max(num(d.total), list.reduce((s, p) => s + p.n, 0)), today: num(d.today), places: list, recent, you };
  }

  function sampleSource() {
    const r = seeded(20261204);
    const spots = SAMPLE_CITIES.map(([city, country, lat, lon, w]) => ({ city, country, lat, lon, w }));
    const weight = spots.reduce((s, c) => s + c.w, 0);
    const pick = rand => {
      let x = rand() * weight;
      for (const s of spots) { x -= s.w; if (x <= 0) return s; }
      return spots[0];
    };
    const bare = ({ w, ...s }) => s;
    const places = spots.map(s => ({ ...bare(s), n: Math.max(1, Math.round(s.w / weight * 4200 * (0.7 + r() * 0.6))) }));
    let t = Date.now() - 40000;
    const recent = Array.from({ length: LOG_MAX }, () => {
      const v = { ...bare(pick(r)), t };
      t -= (2 + r() * 9) * 60000;
      return v;
    });
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* no Intl */ }
    const here = TZ_SPOTS[tz];
    const you = here && { lat: here[0], lon: here[1], city: tz.split('/').pop().replace(/_/g, ' ') };
    return {
      sample: true,
      load: () => Promise.resolve(normalizeStats({ today: 28 + Math.floor(r() * 30), places, recent, you })),
      // A made-up visit every few seconds while the page is open.
      live(onVisit) {
        let timer = 0;
        const next = () => {
          timer = setTimeout(() => {
            if (!document.hidden) {
              const s = bare(pick(Math.random));
              onVisit({ ...s, key: placeKey(s), t: Date.now() });
            }
            next();
          }, 3000 + Math.random() * 7000);
        };
        next();
        return () => clearTimeout(timer);
      },
    };
  }

  /* The visit counter (counter/ next to this repo), once SITE.visitors.endpoint is set.
   *   POST /hit    counts this visit; GET /stats reads the numbers. Both answer
   *   { total, today, places: [{ city, country, lat, lon, n }], recent: [{ id, t, city, country, lat, lon }], you }
   * where country is an ISO code, t is in ms, and `you` is the caller's own approximate spot. */
  const ENDPOINT = String((SITE.visitors || {}).endpoint || '').replace(/\/+$/, '');
  const getJSON = (path, method = 'GET') => fetch(`${ENDPOINT}${path}`, { method, cache: 'no-store' })
    .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))));
  let firstStats = null, firstAt = 0;
  function countVisit() {
    if (!ENDPOINT) return null;
    if (!firstStats) {
      // Once per browser session: reloading or moving between pages doesn't count again.
      // (The counter also ignores the same visitor for 30 minutes.)
      const fresh = !session.get('visit-counted');
      firstAt = Date.now();
      firstStats = getJSON(fresh ? '/hit' : '/stats', fresh ? 'POST' : 'GET')
        .then(d => { if (fresh) session.set('visit-counted', '1'); return d; });
      firstStats.catch(() => { firstStats = null; });
    }
    return firstStats;
  }

  function remoteSource() {
    let last = 0;   // id of the newest visit on screen
    return {
      sample: false,
      // Reuse the numbers fetched when the site opened, unless they have gone stale since.
      load: () => countVisit()
        .then(d => (Date.now() - firstAt > POLL_MS / 2 ? getJSON('/stats') : d))
        .then(d => {
          const s = normalizeStats(d);
          last = s.recent.length ? s.recent[0].id : 0;
          return s;
        }),
      // Poll, then play new visits out one by one across the next interval rather than in a lump.
      // Polling pauses while the tab is in the background.
      live(onVisit, onSync) {
        let timer = 0, stopped = false;
        const later = [];
        const poll = () => {
          if (document.hidden) { timer = setTimeout(poll, POLL_MS); return; }
          getJSON('/stats')
            .then(d => {
              if (stopped) return;
              const s = normalizeStats(d);
              const fresh = s.recent.filter(v => v.id > last).reverse();
              if (fresh.length) last = fresh[fresh.length - 1].id;
              const gap = Math.min(4000, POLL_MS / (fresh.length + 1));
              fresh.forEach((v, i) => later.push(setTimeout(() => onVisit(v), gap * (i + 1))));
              later.push(setTimeout(() => onSync(s), gap * (fresh.length + 1)));
            })
            .catch(() => { /* try again next time */ })
            .finally(() => { if (!stopped) timer = setTimeout(poll, POLL_MS); });
        };
        timer = setTimeout(poll, POLL_MS);
        return () => { stopped = true; clearTimeout(timer); later.forEach(clearTimeout); };
      },
    };
  }

  function createVisitors(host) {
    if (!host) return { setActive() {} };
    const source = ENDPOINT ? remoteSource() : sampleSource();
    let ui = null, globe = null, state = null, countries = new Map();
    let active = false, stopLive = null, clock = 0;
    let held = null;            // what the lens shows instead of the latest visit: { kind: 'place' | 'country', key }
    const rows = new Map();     // country code → its row in Top countries

    function build() {
      const head = el('div', { class: 'figure-head' });
      const status = el('span', { class: `fig-status${source.sample ? ' sample' : ''}` }, source.sample ? 'Sample data' : 'Live');
      head.append(el('span', { class: 'fig-label' }, 'Globe'), el('span', { class: 'figure-rule', 'aria-hidden': 'true' }), status);

      const canvas = el('canvas', { class: 'globe', tabindex: '0', role: 'img', 'aria-label': 'A globe of where visitors come from. Loading.' });
      const legend = el('ul', { class: 'tl-legend vis-legend', 'aria-hidden': 'true' });
      legend.innerHTML = '<li><span class="key key-city"></span>a city; bigger means more visits</li>'
        + `<li><span class="key key-you"></span>you, ${source.sample ? 'going by your time zone' : 'roughly'}</li>`
        + '<li class="vis-hint">Drag to spin</li>';
      const stage = el('div', { class: 'vis-stage' });
      stage.append(canvas, legend);

      const total = el('p', { class: 'vis-num' }, '–');
      const totalBox = el('div', { class: 'vis-total' });
      totalBox.append(el('p', { class: 'vis-k' }, 'Total visits'), total);
      const facts = el('dl', { class: 'vis-facts' });
      const fact = label => {
        const row = el('div');
        const dd = el('dd', {}, '–');
        row.append(el('dt', {}, label), dd);
        facts.append(row);
        return dd;
      };
      const today = fact('Today'), nations = fact('Countries'), cities = fact('Cities');
      const lens = el('div', { class: 'vis-lens' });
      const kicker = el('p', { class: 'lens-kicker' }, 'Latest visit');
      const title = el('p', { class: 'lens-title' }, 'Loading…');
      const meta = el('p', { class: 'lens-meta' }, '');
      lens.append(kicker, title, meta);
      const side = el('div', { class: 'vis-side' });
      side.append(totalBox, facts, lens);

      const body = el('div', { class: 'vis-body' });
      body.append(stage, side);
      const fig = el('figure', { class: 'vis-figure' });
      fig.append(head, body);

      const panel = (label, list) => {
        const sec = el('section', { class: 'vis-panel' });
        sec.append(el('h2', {}, label), list);
        return sec;
      };
      const log = el('ol', { class: 'vis-log' });
      const top = el('ol', { class: 'vis-top' });
      const lists = el('div', { class: 'vis-lists' });
      lists.append(panel('Recent visits', log), panel('Top countries', top));

      const note = el('p', { class: 'vis-note' }, source.sample
        ? 'These numbers are made up, to show how the page will work; the real counter isn’t switched on yet. The “you” mark is a guess from your time zone, and nothing about you is sent anywhere.'
        : 'Each visit is counted once per browser session. Locations are city-level guesses from Cloudflare, and no IP addresses or cookies are kept.');

      host.replaceChildren(fig, lists, note);
      ui = { status, canvas, total, today, nations, cities, lens, kicker, title, meta, log, top };
      globe = typeof window.createGlobe === 'function'
        ? window.createGlobe(canvas, { onPick: p => hold(p && { kind: 'place', key: p.key }) })
        : null;
    }

    /* ── drawing the numbers ── */

    const share = n => {
      const pct = state.total ? n / state.total * 100 : 0;
      return `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}% of all`;
    };

    function renderTotals(animate) {
      const s = fmtInt(state.total);
      const prev = ui.total.dataset.v || '';
      const flip = animate && !reduceMotion.matches;
      const digits = [...s].map((ch, i) => {
        const span = el('span', { 'aria-hidden': 'true' }, ch);
        if (flip && /\d/.test(ch) && prev[prev.length - s.length + i] !== ch) span.className = 'flip';
        return span;
      });
      ui.total.replaceChildren(el('span', { class: 'vh' }, s), ...digits);
      ui.total.dataset.v = s;
      ui.today.textContent = fmtInt(state.today);
      ui.nations.textContent = fmtInt(countries.size);
      ui.cities.textContent = fmtInt(state.places.length);
    }

    function tallyCountries() {
      const m = new Map();
      for (const p of state.places) {
        const c = m.get(p.country) || { code: p.country, n: 0, places: [] };
        c.n += p.n;
        c.places.push(p);
        m.set(p.country, c);
      }
      for (const c of m.values()) c.places.sort((a, b) => b.n - a.n);
      countries = new Map([...m.values()].sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)).map(c => [c.code, c]));
    }

    function makeRow(code) {
      const li = el('li');
      const btn = el('button', { type: 'button', class: 'vis-country' });
      const name = el('span', { class: 'name' });
      const bar = el('span', { class: 'bar', 'aria-hidden': 'true' });
      const fill = el('span', { class: 'fill' });
      const n = el('span', { class: 'n' });
      bar.append(fill);
      btn.append(el('span', { class: 'cur', 'aria-hidden': 'true' }, '>'), name, bar, n);
      li.append(btn);
      const show = () => hold({ kind: 'country', key: code });
      const hide = () => { if (held && held.kind === 'country' && held.key === code) hold(null); };
      btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
      btn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && document.activeElement !== btn) hide(); });
      btn.addEventListener('focus', show);
      btn.addEventListener('blur', hide);
      btn.addEventListener('click', () => {
        show();
        const c = countries.get(code);
        if (c && globe) globe.focus(c.places[0].lat, c.places[0].lon);
      });
      const row = { li, btn, name, fill, n };
      rows.set(code, row);
      return row;
    }

    function renderTop() {
      const all = [...countries.values()];
      const shown = all.slice(0, TOP_MAX), rest = all.slice(TOP_MAX);
      const max = shown.length ? shown[0].n : 1;
      const next = shown.map((c, i) => {
        const row = rows.get(c.code) || makeRow(c.code);
        const name = countryName(c.code);
        row.name.textContent = name;
        row.fill.className = `fill ${TOP_FILLS[i % TOP_FILLS.length]}`;
        row.fill.style.width = `${Math.max(3, c.n / max * 100)}%`;
        row.n.textContent = fmtInt(c.n);
        row.btn.setAttribute('aria-label', `${name}: ${plural(c.n, 'visit', 'visits')} from ${plural(c.places.length, 'city', 'cities')}. Show on the globe.`);
        return row.li;
      });
      for (const code of [...rows.keys()]) if (!shown.some(c => c.code === code)) rows.delete(code);
      if (rest.length) {
        const li = el('li', { class: 'vis-rest' });
        li.append(
          el('span', { class: 'name' }, `${plural(rest.length, 'more country', 'more countries')}`),
          el('span', { class: 'n' }, fmtInt(rest.reduce((s, c) => s + c.n, 0))));
        next.push(li);
      }
      // Only rebuild the list when the order changes, so a focused row keeps its focus.
      const now = [...ui.top.children];
      const same = now.length === next.length && next.every((li, i) => li === now[i] || (li.classList.contains('vis-rest') && now[i].classList.contains('vis-rest')));
      if (same) { if (rest.length) now[now.length - 1].replaceWith(next[next.length - 1]); }
      else ui.top.replaceChildren(...next);
    }

    function logRow(v, fresh) {
      const li = el('li', fresh ? { class: 'fresh' } : {});
      li.append(
        el('time', { datetime: new Date(v.t).toISOString() }, fmtClock.format(v.t)),
        el('span', { class: 'place' }, placeName(v)));
      return li;
    }

    function setLens(kicker, title, meta, on) {
      ui.kicker.textContent = kicker;
      ui.title.textContent = title;
      ui.meta.textContent = meta;
      ui.lens.classList.toggle('on', on);
    }

    function renderLens() {
      if (!ui || !state) return;
      if (held && held.kind === 'place') {
        const p = state.places.find(x => x.key === held.key);
        if (p) return setLens('Up close', placeName(p), `${plural(p.n, 'visit', 'visits')} · ${share(p.n)}`, true);
      }
      if (held && held.kind === 'country') {
        const c = countries.get(held.key);
        if (c) return setLens('Country', countryName(c.code), `${plural(c.n, 'visit', 'visits')} from ${plural(c.places.length, 'city', 'cities')} · ${share(c.n)}`, true);
      }
      const v = state.recent[0];
      if (!v) return setLens('Latest visit', 'No one yet.', 'Be the first.', false);
      setLens('Latest visit', placeName(v), `${ago(v.t)}${v.no ? ` · visit #${fmtInt(v.no)}` : ''}`, Date.now() - v.t < 60000);
    }

    function hold(next) {
      held = next;
      if (globe) {
        const c = next && next.kind === 'country' ? countries.get(next.key) : null;
        globe.mark(c ? c.places.map(p => p.key) : []);
      }
      renderLens();
    }

    function describe() {
      const top = [...countries.values()].slice(0, 3).map(c => countryName(c.code));
      ui.canvas.setAttribute('aria-label', `A globe of where visitors come from: ${plural(state.places.length, 'city', 'cities')} in ${plural(countries.size, 'country', 'countries')}.`
        + (top.length ? ` Most visits come from ${listJoin(top)}.` : ''));
    }

    function renderAll(animate) {
      tallyCountries();
      globe?.setPlaces(state.places);
      globe?.setYou(state.you);
      renderTotals(animate);
      renderTop();
      ui.log.replaceChildren(...state.recent.slice(0, LOG_MAX).map(v => logRow(v, false)));
      renderLens();
      describe();
    }

    /* ── live ── */

    // A new visit. From the sample it hasn't been counted yet; from the counter it has,
    // but the totals only catch up at the next sync, so count it here too.
    function arrive(v) {
      if (!state) return;
      let p = state.places.find(x => x.key === v.key);
      if (p) p.n += 1;
      else { p = { key: v.key, city: v.city, country: v.country, lat: v.lat, lon: v.lon, n: 1 }; state.places.push(p); }
      state.total += 1;
      state.today += 1;
      const visit = { ...v, no: state.total };
      state.recent.unshift(visit);
      if (state.recent.length > 40) state.recent.length = 40;
      tallyCountries();
      globe?.setPlaces(state.places);
      globe?.ping(p.key);
      renderTotals(true);
      renderTop();
      ui.log.prepend(logRow(visit, !reduceMotion.matches));
      while (ui.log.children.length > LOG_MAX) ui.log.lastElementChild.remove();
      renderLens();
      describe();
    }

    // The counter's own numbers, after the new visits have played out.
    function sync(s) {
      if (s.recent.length && state.recent.length && s.recent[0].id === state.recent[0].id) s.recent[0].no = state.recent[0].no;
      state = s;
      renderAll(true);
    }

    function goLive() {
      if (active && state && !stopLive) stopLive = source.live(arrive, sync);
    }

    function start() {
      build();
      Promise.resolve()
        .then(() => source.load())
        .then(d => {
          state = d;
          if (state.recent[0]) state.recent[0].no = state.total;
          const biggest = [...state.places].sort((a, b) => b.n - a.n)[0];
          const center = state.you || biggest;
          if (center) globe?.look(center.lat, center.lon);
          renderAll(false);
          goLive();
        })
        .catch(() => {
          ui.status.textContent = 'Offline';
          ui.status.classList.add('sample');
          setLens('Offline', 'The visit counter didn’t answer.', 'Try again in a little while.', false);
        });
    }

    return {
      setActive(on) {
        on = !!on;
        if (on === active) return;
        active = on;
        if (on && !ui) start();
        globe?.setActive(on);
        if (on) {
          goLive();
          renderLens();
          clock = setInterval(renderLens, 15000);
        } else {
          if (stopLive) { stopLive(); stopLive = null; }
          clearInterval(clock);
          hold(null);
        }
      },
    };
  }


  /* ───────── footer, theme ───────── */

  const ICONS = {
    github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.11-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.49 5.92.43.37.82 1.1.82 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.55V9h3.57v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>',
    x: '<span aria-hidden="true">𝕏</span>',
    email: pixelIcon([
      '##########',
      '##......##',
      '#.#....#.#',
      '#..#..#..#',
      '#...##...#',
      '#........#',
      '##########',
    ]),
    moon: pixelIcon([
      '..####..',
      '.##.....',
      '##......',
      '##......',
      '##......',
      '##.....#',
      '.##..##.',
      '..####..',
    ]),
    sun: pixelIcon([
      '....#....',
      '.#.....#.',
      '...###...',
      '..#####..',
      '#.#####.#',
      '..#####..',
      '...###...',
      '.#.....#.',
      '....#....',
    ]),
  };

  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => {
    const forced = document.documentElement.dataset.theme;
    return forced ? forced === 'dark' : darkQuery.matches;
  };
  const savedTheme = store.get('theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;

  function buildFooters() {
    const links = SITE.links || {};
    const items = [
      links.email && ['Email', `mailto:${links.email}`, ICONS.email],
      ['GitHub', `https://github.com/${USER}`, ICONS.github],
      links.linkedin && ['LinkedIn', links.linkedin, ICONS.linkedin],
      links.x && ['X', links.x, ICONS.x],
    ].filter(Boolean);
    const toggles = [];
    const paint = () => {
      const dark = isDark();
      for (const t of toggles) {
        t.innerHTML = `${dark ? ICONS.sun : ICONS.moon}<span>${dark ? 'light' : 'dark'}</span>`;
        t.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      }
    };
    for (const footer of document.querySelectorAll('[data-social]')) {
      const nav = el('nav', { class: 'social', 'aria-label': 'Contact and profiles' });
      for (const [label, href, icon] of items) {
        const a = el('a', { href, 'aria-label': label, title: label });
        if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        a.innerHTML = icon;
        nav.append(a);
      }
      const stamp = el('span', { class: 'mono footer-stamp' }, SITE.updated ? `Updated ${SITE.updated}` : '');
      const toggle = el('button', { class: 'theme-toggle', type: 'button' });
      toggle.addEventListener('click', () => {
        const next = isDark() ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        store.set('theme', next);
        paint();
      });
      toggles.push(toggle);
      footer.replaceChildren(nav, stamp, toggle);
    }
    darkQuery.addEventListener('change', paint);
    paint();
  }


  /* ───────── weather ─────────
   * The sky over the front page follows the weather where I am (SITE.weather), from Open-Meteo,
   * and the Now box says what it is. Fresh for 30 minutes; after that the last reading is still drawn
   * straight away (up to 3 hours old) while a new one loads, so a slow or failed request never leaves
   * the sky blank. ?weather=rain (etc.) previews a sky. */
  const WEATHER_TTL = 30 * 60 * 1000;
  const WEATHER_STALE = 3 * 60 * 60 * 1000;
  const SKY_PREVIEWS = {
    clear: 0, 'clear-night': 0, cloudy: 2, overcast: 3, fog: 45, drizzle: 53,
    rain: 63, 'heavy-rain': 65, snow: 73, 'heavy-snow': 75, storm: 95,
  };

  const weatherKey = ({ lat, lon }) => `weather:${lat},${lon}`;

  // The last reading kept, if it is young enough to draw: { now, fresh } or null.
  function keptWeather(cfg) {
    try {
      const kept = JSON.parse(store.get(weatherKey(cfg)));
      const age = Date.now() - kept.at;
      if (!Number.isFinite(kept.now.code) || !(age >= 0 && age < WEATHER_STALE)) return null;
      return { now: kept.now, fresh: age < WEATHER_TTL };
    } catch { return null; }
  }

  // Today's and tomorrow's daylight as [sunrise, sunset] pairs in epoch ms, so day and night can be
  // told by the clock rather than by a reading that may be hours old. Open-Meteo gives local times
  // ("2026-12-11T06:38") and the place's UTC offset; the visitor's own time zone plays no part.
  function daylight(data) {
    const d = data.daily || {};
    const offset = Number(data.utc_offset_seconds);
    if (!Array.isArray(d.sunrise) || !Array.isArray(d.sunset) || !Number.isFinite(offset)) return null;
    const at = local => Date.parse(`${local}Z`) - offset * 1000;
    const sun = d.sunrise.map((rise, i) => [at(rise), at(d.sunset[i])])
      .filter(([rise, set]) => Number.isFinite(rise) && Number.isFinite(set) && rise < set);
    return sun.length ? sun : null;
  }

  // Day or night right now: by the kept sunrise and sunset when there are any, else as reported.
  function isDayNow(now, t = Date.now()) {
    if (!Array.isArray(now.sun) || !now.sun.length) return now.isDay;
    return now.sun.some(([rise, set]) => t >= rise && t < set);
  }

  function fetchWeather(cfg) {
    const { lat, lon } = cfg;
    const key = weatherKey(cfg);
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat}&longitude=${lon}&timezone=auto`
      + '&current=temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m'
      + '&daily=sunrise,sunset&forecast_days=2';
    return fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then(data => {
        const c = data.current || {};
        if (!Number.isFinite(c.weather_code)) throw new Error('no weather code');
        const now = {
          code: c.weather_code, isDay: c.is_day !== 0, temp: c.temperature_2m,
          windSpeed: c.wind_speed_10m, windDir: c.wind_direction_10m,
          sun: daylight(data),
        };
        store.set(key, JSON.stringify({ at: Date.now(), now }));
        return now;
      });
  }

  function createSky() {
    const host = document.querySelector('[data-sky]');
    const cfg = SITE.weather;
    const list = document.querySelector('[data-now]');
    if (!host || !list || !window.createWeather || !cfg || !Number.isFinite(+cfg.lat) || !Number.isFinite(+cfg.lon)) {
      return { setActive() {} };
    }
    const sky = window.createWeather(host);
    const place = cfg.place || '';
    const lead = place ? `${place} · ` : '';

    // A line in the Now box, so the rain has a caption, and a switch for anyone who'd rather not.
    const text = el('span', {}, `${lead}looking outside…`);
    const toggle = el('button', { class: 'wx-toggle', type: 'button', hidden: '' });
    const row = el('div');
    const dd = el('dd');
    dd.append(text, toggle);
    row.append(el('dt', {}, 'Weather'), dd);
    list.append(row);

    let enabled = store.get('weather') !== 'off';
    const paintToggle = () => {
      toggle.textContent = enabled ? 'hide' : 'show';
      toggle.setAttribute('aria-label', enabled ? 'Hide the weather drawn behind this page' : 'Show the weather behind this page');
    };
    toggle.addEventListener('click', () => {
      enabled = !enabled;
      store.set('weather', enabled ? 'on' : 'off');
      sky.setEnabled(enabled);
      paintToggle();
    });
    sky.setEnabled(enabled);
    paintToggle();

    // From just under the masthead (nothing falls on the name or the links) to just past the hero;
    // the last stretch dithers away above the timeline.
    const home = host.closest('.view');
    const hero = home.querySelector('.hero');
    const masthead = home.querySelector('.masthead');
    const fit = () => {
      if (home.hidden || !hero) return;
      const top = masthead ? Math.ceil(masthead.getBoundingClientRect().bottom + window.scrollY) : 0;
      const bottom = Math.ceil(hero.getBoundingClientRect().bottom + window.scrollY + 48);
      host.style.top = `${top}px`;
      host.style.height = `${Math.max(0, bottom - top)}px`;
    };
    const ro = new ResizeObserver(fit);
    for (const node of [hero, masthead]) if (node) ro.observe(node);

    const show = (now, note = '') => {
      const d = window.createWeather.describe(now.code);
      if (!d) { text.textContent = place; toggle.hidden = true; return; }
      const t = Number(now.temp);
      const temp = Number.isFinite(t) && now.temp !== null ? `${Math.round(t)}°C (${Math.round(t * 9 / 5 + 32)}°F), ` : '';
      text.textContent = `${lead}${temp}${d.text}${note}`;
      toggle.hidden = !sky.set({ ...now, isDay: isDayNow(now) });
    };

    const preview = new URLSearchParams(location.search).get('weather');
    if (preview && Object.hasOwn(SKY_PREVIEWS, preview)) {
      show({ code: SKY_PREVIEWS[preview], isDay: !preview.endsWith('-night'), windSpeed: 15, windDir: 260 }, ' (preview)');
    } else {
      let fetching = false;
      let shown = false;
      const refresh = () => {
        if (fetching || document.hidden) return;
        // Draw what we have at once; only go to the network when it has gone stale.
        const kept = keptWeather(cfg);
        if (kept && (!shown || kept.fresh)) { show(kept.now); shown = true; }
        if (kept?.fresh) return;
        fetching = true;
        fetchWeather(cfg)
          .then(now => { show(now); shown = true; }, () => {
            // Offline or slow: keep whatever sky is up; only drop the "looking outside…" if there is none.
            if (!shown) text.textContent = place;
          })
          .finally(() => { fetching = false; });
      };
      refresh();
      // Keep it current for anyone who leaves the tab open; the cache keeps this to one call per 30 minutes,
      // and a failed call is tried again on the next tick or as soon as the connection comes back.
      setInterval(refresh, 5 * 60 * 1000);
      document.addEventListener('visibilitychange', refresh);
      window.addEventListener('online', refresh);
    }

    return {
      setActive(on) {
        if (on) fit();
        sky.setActive(on);
      },
    };
  }


  /* ───────── wiring ───────── */

  buildMastheads();
  renderAvatar();
  renderNow();
  renderPersonalIndexes();
  renderChapters();
  buildFooters();

  const timeline = createTimeline(document.getElementById('timeline'), document.getElementById('lens'));
  document.getElementById('replay')?.addEventListener('click', () => timeline.replay());
  const visitors = createVisitors(document.querySelector('[data-visitors]'));
  countVisit();
  const weather = createSky();

  const TITLES = { '': SITE.name || 'Home' };
  for (const [key, label] of PAGES) TITLES[key] = `${label} · ${SITE.name}`;
  const views = [...document.querySelectorAll('[data-route]')];
  let first = true;
  function route() {
    const hash = location.hash;
    if (hash && hash !== '#' && !hash.startsWith('#/')) return; // in-page anchors such as the skip link
    let name = hash.replace(/^#\/?/, '').replace(/\/$/, '');
    if (!(name in TITLES)) name = '';
    for (const v of views) v.hidden = v.dataset.route !== name;
    for (const a of document.querySelectorAll('.site-nav a')) {
      if (a.dataset.page === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    document.title = TITLES[name];
    if (name === '') timeline.show(); else timeline.reset();
    visitors.setActive(name === 'visitors');
    weather.setActive(name === '');
    if (!first) {
      window.scrollTo(0, 0);
      document.getElementById('content').focus({ preventScroll: true });
    }
    first = false;
  }
  window.addEventListener('hashchange', route);
  route();
  timeline.build(window.LIFE || {});
})();
