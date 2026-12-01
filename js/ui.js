/* Kin — UI primitives: icons, sheets, toasts, avatars, formatting */
(function (global) {
  'use strict';

  const ICONS = {
    people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    tree: '<rect x="9" y="2" width="6" height="5" rx="1.5"/><rect x="2" y="17" width="6" height="5" rx="1.5"/><rect x="16" y="17" width="6" height="5" rx="1.5"/><path d="M12 7v4M5 17v-2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/>',
    cake: '<path d="M4 21h16"/><path d="M5 21v-5.5A2.5 2.5 0 0 1 7.5 13h9a2.5 2.5 0 0 1 2.5 2.5V21"/><path d="M4 17h16"/><path d="M8 13V9M12 13V8M16 13V9"/><circle cx="8" cy="7" r="1"/><circle cx="12" cy="6" r="1"/><circle cx="16" cy="7" r="1"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 6 10-6"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    star: '<path d="m12 3 2.7 5.7 6.3.9-4.6 4.4 1.1 6.2-5.5-3-5.5 3 1.1-6.2L3 9.6l6.3-.9z"/>',
    home: '<path d="M3 10.4 12 3l9 7.4"/><path d="M5.5 9.2V21h13V9.2"/><path d="M9.5 21v-6h5v6"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5a2.1 2.1 0 0 0-3-3L13 8 4.8 6.2a1 1 0 0 0-1 1.7L9 12l-2 3H4l-1 2 4 1 1 4 2-1v-3l3-2 4.1 5.2a1 1 0 0 0 1.7-1z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 1.8"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/><path d="M12 8v13"/><path d="M12 8S10.5 3 8 3a2.5 2.5 0 0 0 0 5zM12 8s1.5-5 4-5a2.5 2.5 0 0 1 0 5z"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.9-.9L3 21l1.9-4.6A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
    school: '<path d="m3 9 9-5 9 5-9 5z"/><path d="M7 11.5V16c0 1.7 2.2 3 5 3s5-1.3 5-3v-4.5"/><path d="M21 9v5"/>',
    pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>',
    sparkle: '<path d="M12 3v3M12 18v3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M3 12h3M18 12h3M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.2"/>',
    call: '<path d="M15.5 21a16.5 16.5 0 0 1-12.5-12.5A2.5 2.5 0 0 1 5.5 6H8l1.5 4-2 1.5a12 12 0 0 0 5 5L14 14.5l4 1.5v2.5A2.5 2.5 0 0 1 15.5 21z"/>',
    at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16.5 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 8.8-8.8M16 7l3 3M18.5 4.5l3 3"/>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .9-8.9 6.5 6.5 0 0 0-12.6-1.6A4.2 4.2 0 0 0 6.8 19z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.7 6.8-4.4M8.6 13.3l6.8 4.4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14h1M14 20h1M18 18h3v3h-3z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    coins: '<ellipse cx="9" cy="6" rx="6" ry="3"/><path d="M3 6v4c0 1.7 2.7 3 6 3s6-1.3 6-3V6"/><path d="M3 10v4c0 1.7 2.7 3 6 3"/><ellipse cx="17" cy="14" rx="4" ry="2.2"/><path d="M13 14v3c0 1.2 1.8 2.2 4 2.2s4-1 4-2.2v-3"/>',
    receipt: '<path d="M5 3l2 1.5L9 3l2 1.5L13 3l2 1.5L17 3v18l-2-1.5L13 21l-2-1.5L9 21l-2-1.5L5 21z"/><path d="M8 8h6M8 12h6M8 16h3"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 14l4-4 3 3 5-6"/>',
    arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
    arrowDownLeft: '<path d="M17 7 7 17M16 17H7V8"/>'
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function icon(name, size) {
    const body = ICONS[name] || '';
    const px = size || 22;
    return `<svg class="i" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  const PALETTE = ['#c2703f', '#3f7a68', '#7a5aa6', '#a64f6b', '#4a6fa5', '#9c7a2e', '#457b9d', '#8a5a44'];

  function colorFor(id) {
    let h = 0;
    for (let i = 0; i < String(id).length; i++) h = (h * 31 + String(id).charCodeAt(i)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }

  function avatar(contact, size) {
    const px = size || 44;
    const name = contact ? Kin.displayName(contact) : '';
    const color = contact ? colorFor(contact.id) : '#8a8377';
    const style = `width:${px}px;height:${px}px;font-size:${Math.round(px * 0.36)}px;background:${color}`;
    if (contact && contact.photo) {
      return `<span class="avatar" style="${style};background-image:url('${esc(contact.photo)}')" aria-hidden="true"></span>`;
    }
    return `<span class="avatar" style="${style}" aria-hidden="true">${esc(initials(name))}</span>`;
  }

  /* ---------------------------------------------------------------- toast */

  function toast(message, opts) {
    const host = document.getElementById('toasts');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast' + (opts && opts.error ? ' toast-error' : '');
    el.textContent = message;
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 250);
    }, (opts && opts.ms) || 2600);
  }

  /* --------------------------------------------------------------- sheets */

  const openSheets = [];

  function sheet(opts) {
    const layer = document.getElementById('layer');
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';

    const bodyHtml = typeof opts.body === 'string' ? opts.body : '';
    wrap.innerHTML = `
      <div class="sheet-backdrop" data-sheet-close></div>
      <div class="sheet${opts.full ? ' sheet-full' : ''}" role="dialog" aria-modal="true" aria-label="${esc(opts.title || 'Dialog')}">
        <div class="sheet-grab"></div>
        <header class="sheet-head">
          <div class="sheet-titles">
            <h2>${esc(opts.title || '')}</h2>
            ${opts.subtitle ? `<p>${esc(opts.subtitle)}</p>` : ''}
          </div>
          <button class="icon-btn" type="button" data-sheet-close aria-label="Close">${icon('x')}</button>
        </header>
        <div class="sheet-body">${bodyHtml}</div>
        ${opts.footer ? `<footer class="sheet-foot">${opts.footer}</footer>` : ''}
      </div>`;

    if (typeof opts.body !== 'string' && opts.body instanceof Node) {
      wrap.querySelector('.sheet-body').appendChild(opts.body);
    }

    layer.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));

    let closed = false;
    function close(value) {
      if (closed) return;
      closed = true;
      wrap.classList.remove('open');
      document.removeEventListener('keydown', onKey);
      const idx = openSheets.indexOf(entry);
      if (idx >= 0) openSheets.splice(idx, 1);
      document.body.classList.toggle('has-sheet', openSheets.length > 0);
      setTimeout(() => wrap.remove(), 240);
      if (opts.onClose) opts.onClose(value);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }

    wrap.addEventListener('click', (e) => {
      if (e.target.closest('[data-sheet-close]')) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.classList.add('has-sheet');

    const entry = { wrap, close, el: wrap.querySelector('.sheet') };
    openSheets.push(entry);
    if (opts.onMount) opts.onMount(entry.el, close);
    return entry;
  }

  function confirmDialog(opts) {
    return new Promise((resolve) => {
      let answered = false;
      const s = sheet({
        title: opts.title || 'Are you sure?',
        body: `<p class="confirm-text">${esc(opts.message || '')}</p>`,
        footer: `
          <button class="btn btn-ghost" type="button" data-no>${esc(opts.cancelText || 'Cancel')}</button>
          <button class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" type="button" data-yes>${esc(opts.confirmText || 'Confirm')}</button>`,
        onMount(el, close) {
          el.querySelector('[data-no]').addEventListener('click', () => close());
          el.querySelector('[data-yes]').addEventListener('click', () => { answered = true; close(); resolve(true); });
        },
        onClose() { if (!answered) resolve(false); }
      });
      return s;
    });
  }

  /* --------------------------------------------------------------- picker */

  function personPicker(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let finished = false;
      const exclude = new Set(opts.exclude || []);
      const contacts = Kin.contacts()
        .filter((c) => !exclude.has(c.id))
        .sort((a, b) => Kin.sortKey(a).localeCompare(Kin.sortKey(b)));

      const rows = contacts.map((c) => {
        const sub = (c.phones && c.phones[0] && c.phones[0].number) || c.nickname || '';
        return `<button class="row row-btn" type="button" data-pick="${esc(c.id)}">
          ${avatar(c, 40)}
          <span class="row-main"><span class="row-title">${esc(Kin.displayName(c))}</span>
          ${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</span>
          ${icon('chevron', 18)}
        </button>`;
      }).join('');

      const s = sheet({
        title: opts.title || 'Choose a person',
        subtitle: opts.subtitle || '',
        full: true,
        body: `
          <div class="searchbar">
            ${icon('search', 18)}
            <input type="search" placeholder="Search people" id="pick-search" autocomplete="off" />
          </div>
          <button class="row row-btn row-accent" type="button" data-new>
            <span class="avatar avatar-ghost">${icon('plus', 20)}</span>
            <span class="row-main"><span class="row-title">Add someone new</span>
            <span class="row-sub">Create a person, then link them</span></span>
          </button>
          <div class="list" id="pick-list">${rows || '<p class="empty-inline">No people yet.</p>'}</div>`,
        onMount(el, close) {
          const search = el.querySelector('#pick-search');
          const list = el.querySelector('#pick-list');
          search.addEventListener('input', () => {
            const q = search.value;
            const filtered = contacts.filter((c) => Kin.matchContact(c, q));
            list.innerHTML = filtered.length ? filtered.map((c) => `
              <button class="row row-btn" type="button" data-pick="${esc(c.id)}">
                ${avatar(c, 40)}
                <span class="row-main"><span class="row-title">${esc(Kin.displayName(c))}</span></span>
                ${icon('chevron', 18)}
              </button>`).join('') : '<p class="empty-inline">No match.</p>';
          });
          el.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-pick]');
            if (btn) { finished = true; resolve(btn.getAttribute('data-pick')); close(); return; }
            if (e.target.closest('[data-new]')) { finished = true; resolve('__new__'); close(); }
          });
          setTimeout(() => search.focus(), 120);
        },
        onClose() { if (!finished) { finished = true; resolve(null); } }
      });
      return s;
    });
  }

  /* ------------------------------------------------------------ multi pick */

  function multiPicker(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let finished = false;
      const selected = new Set(opts.selected || []);
      const contacts = Kin.contacts()
        .sort((a, b) => Kin.sortKey(a).localeCompare(Kin.sortKey(b)));

      const rowsFor = (list) => list.length ? list.map((c) => `
        <button class="row row-btn pick-row${selected.has(c.id) ? ' selected' : ''}" type="button" data-toggle="${esc(c.id)}">
          ${avatar(c, 40)}
          <span class="row-main"><span class="row-title">${esc(Kin.displayName(c))}</span></span>
          <span class="pick-check">${icon('check', 16)}</span>
        </button>`).join('') : '<p class="empty-inline">No one matches.</p>';

      const s = sheet({
        title: opts.title || 'Who was there?',
        subtitle: opts.subtitle || 'Tap people to include them',
        full: true,
        body: `
          <div class="searchbar">
            ${icon('search', 18)}
            <input type="search" placeholder="Search people" id="multi-search" autocomplete="off" />
          </div>
          <div class="list" id="multi-list">${rowsFor(contacts)}</div>`,
        footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
                 <button class="btn btn-primary" type="button" data-done><span id="multi-count">${selected.size}</span> selected</button>`,
        onMount(el, close) {
          const list = el.querySelector('#multi-list');
          const count = el.querySelector('#multi-count');
          const update = () => { count.textContent = selected.size; };

          el.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-toggle]');
            if (!btn) return;
            const id = btn.getAttribute('data-toggle');
            if (selected.has(id)) selected.delete(id); else selected.add(id);
            btn.classList.toggle('selected', selected.has(id));
            update();
          });

          el.querySelector('#multi-search').addEventListener('input', (e) => {
            const q = e.target.value;
            list.innerHTML = rowsFor(contacts.filter((c) => Kin.matchContact(c, q)));
          });
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-done]').addEventListener('click', () => {
            finished = true;
            resolve(Array.from(selected));
            close();
          });
        },
        onClose() { if (!finished) { finished = true; resolve(null); } }
      });
      return s;
    });
  }

  /* ----------------------------------------------------------- formatting */

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

  function birthdayText(b, opts) {
    if (!b) return '';
    const day = `${MONTHS[b.m - 1] || '?'} ${b.d}`;
    if (b.y && !(opts && opts.noYear)) return `${day}, ${b.y}`;
    return day;
  }

  function birthdayInputValue(b) {
    if (!b) return '';
    const mm = String(b.m).padStart(2, '0');
    const dd = String(b.d).padStart(2, '0');
    return b.y ? `${b.y}-${mm}-${dd}` : `${mm}/${dd}`;
  }

  function daysText(n) {
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n < 0) return `${Math.abs(n)} days ago`;
    if (n < 31) return `in ${n} days`;
    if (n < 365) return `in ${Math.round(n / 30)} months`;
    return `in ${Math.round(n / 365)} year${n >= 730 ? 's' : ''}`;
  }

  function dateText(d) {
    return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
  }

  function ymdText(s, opts) {
    const d = Kin.parseYMD(s);
    if (!d) return '';
    const showYear = d.getFullYear() !== new Date().getFullYear();
    return `${d.getDate()} ${(opts && opts.short ? MONTHS_SHORT : MONTHS)[d.getMonth()]}${showYear ? ' ' + d.getFullYear() : ''}`;
  }

  function rangeText(startYMD, endYMD) {
    const a = Kin.parseYMD(startYMD);
    const b = Kin.parseYMD(endYMD);
    if (!b) return ymdText(startYMD);
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
      return `${a.getDate()}–${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}${b.getFullYear() !== new Date().getFullYear() ? ' ' + b.getFullYear() : ''}`;
    }
    return `${ymdText(startYMD, { short: true })} – ${ymdText(endYMD, { short: true })}`;
  }

  function relDays(n) {
    if (n === 0) return 'today';
    if (n === 1) return 'yesterday';
    if (n === -1) return 'tomorrow';
    if (n < 0) return `in ${Math.abs(n)} days`;
    if (n < 14) return `${n} days ago`;
    if (n < 60) {
      const w = Math.round(n / 7);
      return w === 1 ? '1 week ago' : `${w} weeks ago`;
    }
    if (n < 365) {
      const m = Math.round(n / 30);
      return m === 1 ? '1 month ago' : `${m} months ago`;
    }
    const y = Math.round(n / 365);
    return y === 1 ? '1 year ago' : `${y} years ago`;
  }

  function addressText(a) {
    if (!a) return '';
    return [a.street, a.city, a.region, a.postal, a.country].filter(Boolean).join(', ');
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  function readImage(file, maxSize) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('That image could not be opened.'));
        img.onload = () => {
          const max = maxSize || 320;
          let w = img.width, h = img.height;
          const scale = Math.min(1, max / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function downloadTextFile(filename, text, mime) {
    downloadFile(filename, text, mime);
  }

  global.Kin = global.Kin || {};
  global.Kin.UI = {
    esc, icon, avatar, initials, colorFor,
    toast, sheet, confirm: confirmDialog, personPicker, multiPicker,
    birthdayText, birthdayInputValue, daysText, dateText, addressText,
    ymdText, rangeText, relDays,
    downloadFile, downloadTextFile, readImage,
    MONTHS, MONTHS_SHORT
  };
})(window);
