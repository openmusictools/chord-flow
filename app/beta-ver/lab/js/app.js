/* Chord Lab — UI, URL state. Chord logic lives in engine.js (Tonal). */
(function () {
  'use strict';
  const E = ChordEngine;
  const $ = (id) => document.getElementById(id);
  const DEFAULT_CHORD = 'C';
  const SITE_DESC = 'מילון אקורדים דיגיטלי בעברית — תווי האקורד עם איות אנהרמוני נכון, ותצוגת פסנתר.';

  let chord = null;
  let sol = false;
  let expanded = false;
  const LEVELS = [{id:'basic',name:'רגילים'},{id:'extended',name:'מורחבים'},{id:'rare',name:'נדירים'}];

  /* ---------- URL <-> state ---------- */
  function readUrl() {
    const p = new URLSearchParams(location.search);
    let storedSol = false;
    try { storedSol = localStorage.getItem('chordlab.sol') === '1'; } catch (_) { /* ignore */ }
    return { bass: p.get('bass') || '', root: p.get('root'), type: p.get('type'), c: p.get('c'), sol: p.has('sol') ? p.get('sol') === '1' : storedSol };
  }
  function writeUrl(mode) {
    try {
      const u = new URL(location.href);
      u.searchParams.delete('c');
      if (chord.bass) u.searchParams.set('bass', chord.bass);
      else u.searchParams.delete('bass');
      u.searchParams.set('root', chord.root);
      u.searchParams.set('type', chord.tonal);
      u.searchParams.set('sol', sol ? '1' : '0');
      if (u.href === location.href) return;
      history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', u);
    } catch (_) { /* e.g. file:// — the app still works, only the address bar isn't updated */ }
  }

  /* ---------- selection controls ---------- */
  function makeBtn(text, attrs, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sel-btn ' + (cls || '');
    b.textContent = text;
    Object.entries(attrs).forEach(([k, v]) => b.setAttribute(k, v));
    return b;
  }
  const ACC_BUTTONS = [
    ['', 'טבעי ♮', 'טבעי'], ['b', '♭ במול', 'במול'], ['#', '♯ דיאז', 'דיאז'],
    ['bb', '♭♭', 'במול כפול'], ['##', '♯♯', 'דיאז כפול']
  ];
  function buildControls() {
    const roots = $('root-sel'), accs = $('acc-sel'), types = $('type-sel');
    E.LETTERS.slice().forEach((l) => roots.appendChild(makeBtn(l, { 'data-root': l })));
    ACC_BUTTONS.forEach(([a, text, name]) => {
      const small = a.length === 2 ? 'small' : '';
      accs.appendChild(makeBtn(text, { 'data-acc': a, 'aria-label': name, title: name }, small));
    });
    E.CATALOG.filter(t => t.level === 'basic').forEach(t => types.appendChild(makeBtn(t.label, { 'data-type': t.tonal }, 'type-btn')));
    E.CATALOG.filter(t => t.level === 'extended').forEach(t => $('extended-type-sel').appendChild(makeBtn(t.label, { 'data-type': t.tonal }, 'type-btn')));
    try { expanded = localStorage.getItem('chordlab.types.expanded') === '1'; } catch (_) {}
    setExpanded(expanded);
    $('more-types').addEventListener('click', () => {
      setExpanded(!expanded);
      try { localStorage.setItem('chordlab.types.expanded', expanded ? '1' : '0'); } catch (_) {}
    });
    $('all-types-open').addEventListener('click', () => openCatalog());
    $('show-selected-type').addEventListener('click', () => openCatalog(chord.tonal));
    $('types-close').addEventListener('click', () => $('types-dialog').close());
    $('types-dialog').addEventListener('click', e => { if (e.target === $('types-dialog')) $('types-dialog').close(); });
    $('types-search').addEventListener('input', renderCatalog);
    $('types-catalog').addEventListener('click', e => {
      const b = e.target.closest('[data-catalog-type]');
      if (!b) return;
      const next = E.build(chord.root, b.dataset.catalogType, chord.bass);
      if (next) { $('types-dialog').close(); setChord(next, 'push'); }
    });
    roots.addEventListener('click', (e) => { const b = e.target.closest('[data-root]'); if (b) pick(b.dataset.root, chord.acc, chord.suffix); });
    accs.addEventListener('click', (e) => { const b = e.target.closest('[data-acc]'); if (b) pick(chord.letter, b.dataset.acc, chord.suffix); });
    for (const container of [types, $('extended-type-sel')]) {
      container.addEventListener('click', e => {
        const b = e.target.closest('[data-type]');
        if (b) pick(chord.letter, chord.acc, b.dataset.type);
      });
    }
  }
  function setExpanded(value) {
    expanded = value;
    $('extended-types').hidden = !value;
    $('more-types').setAttribute('aria-expanded', String(value));
    $('more-types').textContent = value ? 'הסתר אקורדים מורחבים ▴' : 'הצג אקורדים מורחבים ▾';
  }
  function renderCatalog() {
    const search = $('types-search').value.trim().toLowerCase().replace(/♭/g, 'b').replace(/♯/g, '#');
    const host = $('types-catalog');
    host.replaceChildren();
    let count = 0;
    for (const group of LEVELS) {
      const matches = E.CATALOG.filter(t => t.level === group.id &&
        [t.label, ...t.aliases].some(alias => alias.toLowerCase().includes(search)));
      if (!matches.length) continue;
      count += matches.length;
      const section = document.createElement('section');
      section.className = 'catalog-group';
      const heading = document.createElement('h3');
      heading.textContent = group.name + ' (' + matches.length + ')';
      section.appendChild(heading);
      const row = document.createElement('div');
      row.className = 'btn-row';
      for (const type of matches) {
        const btn = makeBtn(type.label, {'data-catalog-type':type.tonal,
          'aria-pressed':String(chord.tonal === type.tonal),
          title:type.aliases.join(', ')}, 'type-btn');
        if (chord.tonal === type.tonal) btn.classList.add('on');
        row.appendChild(btn);
      }
      section.appendChild(row);
      host.appendChild(section);
    }
    $('types-count').textContent = count + ' מתוך ' + E.CATALOG.length + ' סוגי אקורדים';
  }
  function openCatalog(selected) {
    $('types-search').value = '';
    renderCatalog();
    $('types-dialog').showModal();
    $('types-search').focus();
    if (selected) {
      const btn = Array.from($('types-catalog').querySelectorAll('[data-catalog-type]'))
        .find(b => b.dataset.catalogType === selected);
      if (btn) btn.scrollIntoView({block:'nearest'});
    }
  }

  function pick(letter, acc, suffix) {
    const c = E.fromParts(letter, acc, suffix, chord.bass);
    if (c) setChord(c, 'push');
  }
  function syncButtons() {
    const mark = (container, attr, value) => container.querySelectorAll('[' + attr + ']').forEach((b) => {
      const on = b.getAttribute(attr) === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    mark($('root-sel'), 'data-root', chord.letter);
    mark($('acc-sel'), 'data-acc', chord.acc);
    mark($('type-sel'), 'data-type', chord.tonal);
    mark($('extended-type-sel'), 'data-type', chord.tonal);
  }

  /* ---------- rendering ---------- */
  const mode = () => (sol ? 'sol' : 'abc');
  function setText(id, text) { $(id).textContent = text; }
  function fillNotes(container, notes, degrees) {
    container.textContent = '';
    notes.forEach((n, i) => {
      if (i) { const s = document.createElement('span'); s.className = 'note-sep'; s.textContent = '·'; s.setAttribute('aria-hidden', 'true'); container.appendChild(s); }
      const chip = document.createElement('span');
      chip.className = 'note-chip';
      const name = document.createElement('b'); name.textContent = E.noteLabel(n, mode());
      chip.appendChild(name);
      if (degrees) { const d = document.createElement('i'); d.textContent = degrees[i]; chip.appendChild(d); }
      container.appendChild(chip);
    });
  }

  function render() {
    const name = $('chord-name');
    name.dataset.tones = chord.keys.map(k => k.midi % 12).join(",");
    name.textContent = chord.name;
    name.classList.remove('pop'); void name.offsetWidth; name.classList.add('pop');
    setText('chord-type', E.noteHebrewFull(chord.root) + ' · ' + chord.typeHe);
    if (!$('bass-options').hidden) renderBass();
    const notes = chord.keys.map(k => k.note);
    fillNotes($('notes-row'), notes, chord.keys.map(k => k.isBass ? ['בס', k.degree].filter(Boolean).join(' · ') : k.degree));
    $('notes-row').setAttribute('aria-label', 'תווי האקורד: ' + notes.map(E.noteHebrewFull).join(', '));

    $('aliases').textContent = chord.aliases.length ? chord.aliases.join('  ·  ') : '—';

    const enh = $('enh-block');
    enh.hidden = !(chord.enharmonic.length || chord.exotic);
    const list = $('enh-list'); list.textContent = '';
    chord.enharmonic.forEach((e) => {
      const row = document.createElement('a');
      row.className = 'enh-row';
      const target = new URL(location.href);
      target.search = '';
      target.hash = '';
      if (chord.bass) target.searchParams.set('bass', chord.bass);
      target.searchParams.set('root', e.root);
      target.searchParams.set('type', chord.tonal);
      target.searchParams.set('sol', sol ? '1' : '0');
      row.href = target.href;
      row.textContent = e.name;
      row.setAttribute('aria-label', `הצג את האקורד ${e.name}`);
      row.addEventListener('click', (event) => {
        event.preventDefault();
        const next = E.build(e.root, chord.tonal, chord.bass);
        if (next) setChord(next, 'push');
      });
      list.appendChild(row);
    });
    $('exotic-note').hidden = !chord.exotic;

    const formula = 'דרגות: ' + chord.degrees.join(' · ');
    setText('explain', (chord.explain || `אקורד מסוג ${chord.typeHe}.`) + ' ' + formula + '.');

    ChordPiano.render($('piano'), chord, mode());
    const selectedType = E.CATALOG.find(t => t.tonal === chord.tonal);
    if (selectedType && selectedType.level === 'extended' && !expanded) setExpanded(true);
    $('rare-type-note').hidden = !selectedType || selectedType.level !== 'rare';
    syncButtons();
    $('sol-toggle').setAttribute('aria-pressed', String(sol));
    $('sol-toggle').classList.toggle('on', sol);

    document.title = `${chord.name} — תווי האקורד | Chord Lab`;
    const desc = `אקורד ${chord.name} (${chord.typeHe}): ${chord.notes.join(', ')}. ${SITE_DESC}`;
    document.querySelector('meta[name="description"]').setAttribute('content', desc);
    const canon = document.querySelector('link[rel="canonical"]');
    if (canon) { const u = new URL(location.href); u.hash = ''; u.search = ''; u.searchParams.set('root', chord.root); u.searchParams.set('type', chord.tonal); canon.setAttribute('href', u.href); }
    $('live').textContent = `האקורד ${chord.name}: ${notes.map(E.noteHebrewFull).join(', ')}`;
  }

  function setChord(c, urlMode) {
    chord = c;
    render();
    if (urlMode) writeUrl(urlMode);
  }

  /* ---------- manual input ---------- */
  function showMsg(text, isErr) {
    const m = $('manual-msg');
    $('manual').setAttribute('aria-invalid',String(!!isErr));
    m.textContent = text || '';
    m.classList.toggle('err', !!isErr);
  }
  function onManual(e) {
    e.preventDefault();
    const r = E.parse($('manual').value);
    if (!r.ok) { showMsg(r.error, true); return; }
    showMsg('');
    setChord(r.chord, 'push');
  }

  /* ---------- small helpers ---------- */
  let toastTimer;
  function toast(text) {
    const t = $('toast');
    if(t.dataset.material){window.dispatchEvent(new CustomEvent('lab-toast',{detail:text}));return;}
    t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }
  async function copyLink() {
    const url = new URL('https://openmusictools.github.io/chord-lab/');
    url.searchParams.set('root', chord.root);
    url.searchParams.set('type', chord.tonal);
    if (chord.bass) url.searchParams.set('bass', chord.bass);
    url.searchParams.set('sol', sol ? '1' : '0');
    try {
      await navigator.clipboard.writeText(url.href);
      toast('הקישור הועתק');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = url.href; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) { /* ignore */ }
      ta.remove(); if (ok) toast('הקישור הועתק'); else {
        const field = document.createElement('input');
        field.value = url.href; field.dir = 'ltr'; field.readOnly = true;
        field.className = 'txt-input'; field.setAttribute('aria-label','העתיקו את הקישור');
        $('copy-link').after(field); field.select();
        field.onblur = () => field.remove();
      }
    }
  }
  function loadFromUrl(initial) {
    const st = readUrl();
    sol = st.sol;
    let c = null;
    if (st.root !== null || st.type !== null) {
      if (/^[A-G](?:bb|##|b|#)?$/.test(st.root || '') && st.type !== null) c = E.build(st.root, st.type, st.bass);
      if (!c) showMsg('האקורד שבכתובת לא זוהה — מוצג C.', true);
    } else if (st.c) {
      const r = E.parse(st.c);
      if (r.ok) c = r.chord;
      else showMsg(`האקורד שבכתובת ("${st.c.slice(0, 20)}") לא זוהה — מוצג ${DEFAULT_CHORD}.`, true);
    }
    setChord(c || E.parse(DEFAULT_CHORD).chord, initial ? 'replace' : null);
  }

  function renderBass() {
    const panel = $('bass-options');
    const choices = new Set(['','C','C#','Db','D','D#','Eb','E','F','F#','Gb','G','G#','Ab','A','A#','Bb','B',chord.bass]);
    panel.replaceChildren();
    for (const n of choices) {
      if (n && n === chord.root) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = n || 'שורש · ' + chord.root;
      btn.dataset.bass = n;
      btn.setAttribute('aria-pressed', String(n === chord.bass));
      panel.append(btn);
    }
  }

  function press(event) {
    const button = event.target.closest('button:not(.MuiButtonBase-root):not(:disabled)');
    if (!button || event.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = button.getBoundingClientRect();
    button.style.setProperty('--press-x', (event.clientX - r.left) + 'px');
    button.style.setProperty('--press-y', (event.clientY - r.top) + 'px');
    button.classList.remove('ink');
    void button.offsetWidth;
    button.classList.add('ink');
  }

  function init() {
    buildControls();
    const toggle = $('bass-toggle'), options = $('bass-options');
    document.addEventListener('pointerdown',press);
    document.addEventListener('animationend', e => {
      if (e.animationName === 'labInk') e.target.classList.remove('ink');
    });
    function showBass(open) {
      options.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) {
        renderBass();
        options.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      } else toggle.focus({preventScroll:true});
    }
    toggle.onclick = () => showBass(options.hidden);
    options.onclick = e => {
      const button = e.target.closest('[data-bass]');
      if (!button) return;
      const next = E.build(chord.root, chord.tonal, button.dataset.bass);
      showBass(false);
      if (next) setChord(next, 'push');
    };
    options.onkeydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); showBass(false); return; }
      const step = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-4,ArrowDown:4}[e.key];
      if (!step) return;
      e.preventDefault();
      const buttons = Array.from(options.children);
      buttons[(buttons.indexOf(e.target)+step+buttons.length)%buttons.length].focus();
    };
    const diagram = $('guitar-diagram');
    new MutationObserver(records => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || diagram.hidden) return;
      if (!records.some(r => r.target.closest?.('svg') || r.attributeName === 'hidden')) return;
      diagram.querySelector('svg')?.animate([{opacity:.48},{opacity:1}],{duration:150});
    }).observe(diagram,{attributes:true,attributeFilter:['hidden','transform','x','y'],subtree:true,childList:true});
    $('manual-form').addEventListener('submit', onManual);
    $('manual-form').addEventListener('input', () => showMsg(''));
    $('sol-toggle').addEventListener('click', () => {
      sol = !sol;
      try { localStorage.setItem('chordlab.sol', sol ? '1' : '0'); } catch (_) { /* ignore */ }
      render(); writeUrl('replace');
    });
    $('copy-link').addEventListener('click', copyLink);
    const help = $('help-dialog');
    $('help-btn').addEventListener('click', () => help.showModal());
    help.addEventListener('click', (e) => { if (e.target === help) help.close(); });
    help.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => help.close()));

    window.addEventListener('popstate', () => loadFromUrl(false));
    loadFromUrl(true);
  }

  init();
})();

