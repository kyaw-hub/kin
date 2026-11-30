/* Kin — views: people list, person detail, person editor */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const listState = { q: '' };

  /* ------------------------------------------------------------ helpers */

  function parseBirthdayInput(raw) {
    const v = String(raw || '').trim();
    if (!v) return null;
    let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return Kin.normalizeBirthday(`${m[1]}-${m[2]}-${m[3]}`);
    m = v.match(/^(\d{1,2})[-/.](\d{1,2})$/);
    if (m) return { y: null, m: +m[1], d: +m[2] };
    m = v.match(/^(\d{1,2})\s+([a-zA-Z]+)(?:\s+(\d{4}))?$/);
    if (m) {
      const months = UI().MONTHS;
      const idx = months.findIndex((x) => x.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3)));
      if (idx >= 0) return { y: m[3] ? +m[3] : null, m: idx + 1, d: +m[1] };
    }
    m = v.match(/^([a-zA-Z]+)\s+(\d{1,2})(?:\s+(\d{4}))?$/);
    if (m) {
      const months = UI().MONTHS;
      const idx = months.findIndex((x) => x.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3)));
      if (idx >= 0) return { y: m[3] ? +m[3] : null, m: idx + 1, d: +m[2] };
    }
    return undefined; // invalid
  }

  function birthChip(c) {
    const b = Kin.nextBirthday(c.birthday);
    if (!b || b.days > 45) return '';
    return `<span class="chip ${b.days <= 14 ? 'chip-accent' : ''}">${UI().icon('cake', 14)}<span>${b.days === 0 ? 'Today' : UI().daysText(b.days)}</span></span>`;
  }

  /* --------------------------------------------------------- people list */

  Kin.views.people = function (root) {
    const s = Kin.state();
    const q = listState.q;
    let list = s.contacts.filter((c) => Kin.matchContact(c, q));
    list.sort((a, b) => Kin.sortKey(a).localeCompare(Kin.sortKey(b), undefined, { sensitivity: 'base' }));

    Kin.setHeader({
      title: 'People',
      subtitle: s.contacts.length
        ? `${s.contacts.length} ${s.contacts.length === 1 ? 'person' : 'people'} · ${s.relationships.length} family links`
        : 'Your family and friends',
      actions: [{ icon: 'plus', label: 'Add person', onClick: () => openContactForm(null) }]
    });

    const rows = [];
    let letter = '';
    list.forEach((c) => {
      const initial = (Kin.sortKey(c)[0] || '#').toUpperCase();
      if (!q && initial !== letter) {
        letter = initial;
        rows.push(`<div class="list-letter">${UI().esc(initial)}</div>`);
      }
      const sub = [
        c.phones && c.phones[0] && c.phones[0].number,
        c.address && c.address.city
      ].filter(Boolean).join(' · ');
      rows.push(`
        <a class="row" href="#/person/${encodeURIComponent(c.id)}">
          ${UI().avatar(c, 46)}
          <span class="row-main">
            <span class="row-title">${UI().esc(Kin.displayName(c))}</span>
            ${sub ? `<span class="row-sub">${UI().esc(sub)}</span>` : ''}
          </span>
          ${birthChip(c)}
        </a>`);
    });

    root.innerHTML = `
      <div class="searchbar sticky">
        ${UI().icon('search', 18)}
        <input type="search" id="people-search" placeholder="Search name, phone, place…" autocomplete="off" value="${UI().esc(q)}" />
        ${q ? `<button class="icon-btn" type="button" data-clear-search aria-label="Clear search">${UI().icon('x', 18)}</button>` : ''}
      </div>
      ${list.length ? `<div class="list">${rows.join('')}</div>` : emptyState(q)}
    `;

    const search = root.querySelector('#people-search');
    if (search) {
      search.addEventListener('input', () => {
        listState.q = search.value;
        const cursor = search.selectionStart;
        Kin.rerender();
        const next = document.getElementById('people-search');
        if (next) { next.focus(); try { next.setSelectionRange(cursor, cursor); } catch (e) {} }
      });
    }
    const clear = root.querySelector('[data-clear-search]');
    if (clear) clear.addEventListener('click', () => { listState.q = ''; Kin.rerender(); });
  };

  function emptyState(q) {
    if (q) {
      return `<div class="empty">
        ${UI().icon('search', 34)}
        <h3>No one matches “${UI().esc(q)}”</h3>
        <p>Try a different name, phone number or city.</p>
        <button class="btn btn-ghost" type="button" data-clear-search>Clear search</button>
      </div>`;
    }
    return `<div class="empty">
      ${UI().icon('people', 38)}
      <h3>Your circle starts here</h3>
      <p>Add the people you care about — phone numbers, addresses, birthdays — then link them as family.</p>
      <button class="btn btn-primary" type="button" data-add-first>${UI().icon('plus', 18)} Add the first person</button>
      <button class="link-btn" type="button" data-sample>Or explore a sample family first</button>
    </div>`;
  }

  // delegated for empty state buttons
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-clear-search]')) { listState.q = ''; Kin.rerender(); }
    if (e.target.closest('[data-add-first]')) openContactForm(null);
    if (e.target.closest('[data-sample]')) {
      const res = Kin.seedSample();
      if (res.error) UI().toast(res.error, { error: true });
      else UI().toast('Sample family loaded — erase it in Settings');
    }
  });

  /* -------------------------------------------------------- person detail */

  Kin.views.person = function (root, params) {
    const id = decodeURIComponent(params[0] || '');
    const c = Kin.getContact(id);
    if (!c) {
      Kin.setHeader({ title: 'Not found', back: true });
      root.innerHTML = `<div class="empty">${UI().icon('info', 34)}<h3>This person is gone</h3><p>They may have been deleted.</p></div>`;
      return;
    }

    const s = Kin.state();
    const parents = Kin.parentsOf(id);
    const children = Kin.childrenOf(id);
    const partners = Kin.partnersOf(id);
    const siblings = Kin.siblingsOf(id);
    const birth = Kin.nextBirthday(c.birthday);
    const seenDays = Kin.daysSinceSeen(id);
    const moments = Kin.eventsFor(id).slice(0, 4);
    const primaryPhone = (c.phones || []).find((p) => p.number);
    const digits = primaryPhone ? primaryPhone.number.replace(/[^\d]/g, '') : '';

    Kin.setHeader({
      title: Kin.displayName(c),
      subtitle: c.nickname ? `“${c.nickname}”` : '',
      back: true,
      actions: [
        { icon: 'edit', label: 'Edit', onClick: () => openContactForm(c) },
        { icon: 'link', label: 'Add link', onClick: () => chooseRelation(c) }
      ]
    });

    const phoneLinks = (c.phones || []).filter((p) => p.number).map((p) => `
      <a class="row row-link" href="tel:${UI().esc(p.number.replace(/[^\d+]/g, ''))}">
        <span class="row-icon">${UI().icon('phone', 20)}</span>
        <span class="row-main"><span class="row-title">${UI().esc(p.number)}</span>
        <span class="row-sub">${UI().esc(p.label || 'mobile')}</span></span>
        <span class="row-cta">Call</span>
      </a>`).join('');

    const emailLinks = (c.emails || []).filter(Boolean).map((e) => `
      <a class="row row-link" href="mailto:${UI().esc(e)}">
        <span class="row-icon">${UI().icon('mail', 20)}</span>
        <span class="row-main"><span class="row-title">${UI().esc(e)}</span><span class="row-sub">email</span></span>
      </a>`).join('');

    const addr = UI().addressText(c.address);

    const relGroup = (label, people, type, dir) => `
      <div class="rel-group">
        <div class="rel-head"><span>${label}</span>
          <button class="icon-btn sm" type="button" data-add-rel="${type}" data-dir="${dir}" aria-label="Add ${label.toLowerCase()}">${UI().icon('plus', 16)}</button>
        </div>
        <div class="chips">
          ${people.length ? people.map((p) => `
            <a class="chip chip-person" href="#/person/${encodeURIComponent(p.id)}">
              ${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>
            </a>`).join('') : `<span class="chips-empty">None yet</span>`}
        </div>
      </div>`;

    const relRows = s.relationships
      .filter((r) => r.a === id || r.b === id)
      .map((r) => {
        const otherId = r.a === id ? r.b : r.a;
        const other = Kin.getContact(otherId);
        if (!other) return '';
        let text;
        if (r.type === 'parent') text = r.a === id ? `Parent of ${Kin.displayName(other)}` : `Child of ${Kin.displayName(other)}`;
        else if (r.type === 'partner') text = `Partner of ${Kin.displayName(other)}`;
        else text = `Sibling of ${Kin.displayName(other)}`;
        return `<div class="rel-row"><span>${UI().esc(text)}</span>
          <button class="icon-btn sm" type="button" data-del-rel="${r.id}" aria-label="Remove link">${UI().icon('x', 15)}</button></div>`;
      }).join('');

    root.innerHTML = `
      <div class="hero">
        ${UI().avatar(c, 84)}
        <div class="hero-text">
          <h2>${UI().esc(Kin.displayName(c))}</h2>
          ${c.nickname ? `<p class="muted">“${UI().esc(c.nickname)}”</p>` : ''}
          <div class="chips">
            ${c.birthday ? `<span class="chip chip-accent">${UI().icon('cake', 14)}<span>${UI().esc(UI().birthdayText(c.birthday))}${birth ? ` · ${birth.age != null ? `turns ${birth.age} ` : ''}${UI().daysText(birth.days)}` : ''}</span></span>` : ''}
            <span class="chip ${seenDays === null || seenDays > 120 ? 'chip-warm' : ''}">${UI().icon('clock', 14)}<span>${seenDays === null ? 'Not seen yet' : 'Seen ' + UI().relDays(seenDays)}</span></span>
            ${(c.tags || []).map((t) => `<span class="chip">${UI().esc(t)}</span>`).join('')}
          </div>
        </div>
      </div>

      <div class="action-row">
        ${primaryPhone ? `<a class="action-btn" href="tel:${UI().esc(primaryPhone.number.replace(/[^\d+]/g, ''))}">${UI().icon('phone', 20)}<span>Call</span></a>` : ''}
        ${primaryPhone ? `<a class="action-btn" href="sms:${UI().esc(primaryPhone.number.replace(/[^\d+]/g, ''))}">${UI().icon('chat', 20)}<span>Message</span></a>` : ''}
        <button class="action-btn action-btn-accent" type="button" data-log-visit>${UI().icon('home', 20)}<span>Visit</span></button>
        ${addr ? `<a class="action-btn" href="https://maps.google.com/?q=${encodeURIComponent(addr)}" target="_blank" rel="noopener">${UI().icon('pin', 20)}<span>Map</span></a>` : ''}
      </div>

      <section class="card">
        <h3 class="card-title">Reach them</h3>
        ${phoneLinks}
        ${emailLinks}
        ${primaryPhone && digits ? `<a class="row row-link" href="https://wa.me/${UI().esc(digits)}" target="_blank" rel="noopener">
          <span class="row-icon">${UI().icon('chat', 20)}</span>
          <span class="row-main"><span class="row-title">WhatsApp</span><span class="row-sub">${UI().esc(primaryPhone.number)}</span></span>
          <span class="row-cta">Open</span>
        </a>` : ''}
        ${addr ? `<a class="row row-link" href="https://maps.google.com/?q=${encodeURIComponent(addr)}" target="_blank" rel="noopener">
          <span class="row-icon">${UI().icon('pin', 20)}</span>
          <span class="row-main"><span class="row-title">${UI().esc(addr)}</span><span class="row-sub">Open in maps</span></span>
        </a>` : ''}
        ${!phoneLinks && !emailLinks && !addr ? `<p class="muted small pad">No phone, email or address yet. <button class="link-btn" type="button" data-edit>Add details</button></p>` : ''}
      </section>

      <section class="card">
        <div class="section-head"><h3>Moments</h3><button class="link-btn" type="button" data-log-visit>Log one</button></div>
        ${moments.length
          ? moments.map((e) => Kin.moments.momentRow(e)).join('') + `<a class="link-btn block" href="#/moments">All moments ${UI().icon('chevron', 14)}</a>`
          : `<p class="muted small pad">No visits or trips logged with ${UI().esc(c.first || Kin.displayName(c))} yet.</p>`}
      </section>

      <section class="card">
        <h3 class="card-title">Family</h3>
        ${relGroup('Parents', parents, 'parent', 'in')}
        ${relGroup('Partners', partners, 'partner', 'in')}
        ${relGroup('Siblings', siblings, 'sibling', 'in')}
        ${relGroup('Children', children, 'child', 'out')}
        <button class="link-btn block" type="button" data-see-tree>See ${UI().esc(c.first || 'their')} in the family tree →</button>
      </section>

      ${c.notes ? `<section class="card"><h3 class="card-title">Notes</h3><p class="notes">${UI().esc(c.notes)}</p></section>` : ''}

      ${relRows ? `<section class="card card-plain"><h3 class="card-title">Linked people</h3>${relRows}</section>` : ''}

      <div class="danger-zone">
        <button class="btn btn-ghost btn-danger-text" type="button" data-delete>${UI().icon('trash', 18)} Delete person</button>
      </div>
    `;

    root.querySelectorAll('[data-add-rel]').forEach((btn) => {
      btn.addEventListener('click', () => addRelationFlow(c, btn.getAttribute('data-add-rel'), btn.getAttribute('data-dir')));
    });
    root.querySelectorAll('[data-del-rel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await UI().confirm({ title: 'Remove this link?', message: 'The people stay in your contacts — only the family connection is removed.', confirmText: 'Remove link', danger: true });
        if (ok) Kin.removeRelationship(btn.getAttribute('data-del-rel'));
      });
    });
    const del = root.querySelector('[data-delete]');
    if (del) del.addEventListener('click', async () => {
      const ok = await UI().confirm({ title: `Delete ${Kin.displayName(c)}?`, message: 'This removes the person and all their family links from this device. It cannot be undone.', confirmText: 'Delete', danger: true });
      if (ok) { Kin.deleteContact(c.id); location.hash = '#/people'; }
    });
    const editBtn = root.querySelector('[data-edit]');
    if (editBtn) editBtn.addEventListener('click', () => openContactForm(c));
    root.querySelectorAll('[data-log-visit]').forEach((b) => {
      b.addEventListener('click', () => Kin.moments.logVisit(c));
    });
    const treeBtn = root.querySelector('[data-see-tree]');
    if (treeBtn) treeBtn.addEventListener('click', () => {
      Kin.treeFocus = c.id;
      location.hash = '#/tree';
    });
  };

  async function addRelationFlow(c, kind, dir) {
    const map = {
      parent: { label: 'Who is a parent?', make: (picked) => ['parent', picked, c.id] },
      child: { label: 'Who is the child?', make: (picked) => ['parent', c.id, picked] },
      partner: { label: 'Who is the partner?', make: (picked) => ['partner', c.id, picked] },
      sibling: { label: 'Who is the sibling?', make: (picked) => ['sibling', c.id, picked] }
    };
    const cfg = map[kind];
    if (!cfg) return;
    const picked = await UI().personPicker({ title: cfg.label, subtitle: `Linking to ${Kin.displayName(c)}` });
    if (!picked) return;

    let personId = picked;
    if (picked === '__new__') {
      const created = await openContactForm(null, { title: 'New person' });
      if (!created) return;
      personId = created.id;
    }
    const [type, a, b] = cfg.make(personId);
    const res = Kin.addRelationship(type, a, b);
    if (res.error) UI().toast(res.error, { error: true });
    else UI().toast('Family link added');
  }

  async function chooseRelation(c) {
    const sheet = UI().sheet({
      title: 'Add a family link',
      subtitle: `Link someone to ${Kin.displayName(c)}`,
      body: `
        <div class="choice-list">
          <button class="row row-btn" type="button" data-kind="parent"><span class="row-icon">${UI().icon('tree', 20)}</span><span class="row-main"><span class="row-title">Parent</span><span class="row-sub">Someone who is ${UI().esc(c.first || 'their')}'s parent</span></span></button>
          <button class="row row-btn" type="button" data-kind="partner"><span class="row-icon">${UI().icon('people', 20)}</span><span class="row-main"><span class="row-title">Partner</span><span class="row-sub">Spouse or partner</span></span></button>
          <button class="row row-btn" type="button" data-kind="sibling"><span class="row-icon">${UI().icon('people', 20)}</span><span class="row-main"><span class="row-title">Sibling</span><span class="row-sub">Brother or sister</span></span></button>
          <button class="row row-btn" type="button" data-kind="child"><span class="row-icon">${UI().icon('people', 20)}</span><span class="row-main"><span class="row-title">Child</span><span class="row-sub">Son or daughter</span></span></button>
        </div>`,
      onMount(el, close) {
        el.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
          const kind = b.getAttribute('data-kind');
          close();
          addRelationFlow(c, kind);
        }));
      }
    });
    return sheet;
  }

  /* --------------------------------------------------------- person form */

  function openContactForm(contact, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const isNew = !contact;
      const c = contact || {};
      const phones = (c.phones && c.phones.length ? c.phones : [{ label: 'mobile', number: '' }])
        .map((p) => ({ label: p.label || 'mobile', number: p.number || '' }));
      let photo = c.photo || '';
      let settled = false;

      const phoneRow = (p, i) => `
        <div class="phone-row" data-phone-row>
          <select name="p-label" aria-label="Phone type">
            ${['mobile', 'home', 'work', 'other'].map((l) => `<option value="${l}" ${p.label === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <input name="p-number" type="tel" inputmode="tel" placeholder="Phone number" value="${UI().esc(p.number)}" />
          <button class="icon-btn sm" type="button" data-remove-phone aria-label="Remove phone">${UI().icon('x', 16)}</button>
        </div>`;

      const body = `
        <form class="form" id="contact-form" autocomplete="off" novalidate>
          <div class="photo-row">
            <span id="photo-preview">${photo ? `<span class="avatar" style="width:72px;height:72px;background-image:url('${UI().esc(photo)}')"></span>` : UI().avatar(c, 72)}</span>
            <div class="photo-actions">
              <button class="btn btn-ghost sm" type="button" id="photo-btn">${UI().icon('camera', 16)} ${photo ? 'Change photo' : 'Add photo'}</button>
              ${photo ? `<button class="link-btn" type="button" id="photo-remove">Remove</button>` : ''}
            </div>
            <input type="file" id="photo-input" accept="image/*" hidden />
          </div>

          <div class="field-grid">
            <label class="field"><span>First name</span><input name="first" type="text" value="${UI().esc(c.first || '')}" placeholder="e.g. Mei" autocapitalize="words" /></label>
            <label class="field"><span>Last name</span><input name="last" type="text" value="${UI().esc(c.last || '')}" placeholder="e.g. Lin" autocapitalize="words" /></label>
          </div>
          <label class="field"><span>Nickname</span><input name="nickname" type="text" value="${UI().esc(c.nickname || '')}" placeholder="What you call them" /></label>
          <label class="field"><span>Birthday</span><input name="birthday" type="text" value="${UI().esc(UI().birthdayInputValue(c.birthday))}" placeholder="YYYY-MM-DD, or MM/DD if the year is unknown" inputmode="numeric" />
            <small class="hint">Year is optional. Leave blank if unknown.</small></label>

          <div class="field-group">
            <span class="field-label">Phone</span>
            <div id="phone-list">${phones.map(phoneRow).join('')}</div>
            <button class="link-btn" type="button" id="add-phone">${UI().icon('plus', 14)} Add another phone</button>
          </div>

          <label class="field"><span>Email</span><input name="email" type="email" inputmode="email" value="${UI().esc((c.emails && c.emails[0]) || '')}" placeholder="name@example.com" /></label>

          <div class="field-group">
            <span class="field-label">Address</span>
            <label class="field"><input name="street" type="text" value="${UI().esc((c.address && c.address.street) || '')}" placeholder="Street" /></label>
            <div class="field-grid">
              <label class="field"><input name="city" type="text" value="${UI().esc((c.address && c.address.city) || '')}" placeholder="City" /></label>
              <label class="field"><input name="region" type="text" value="${UI().esc((c.address && c.address.region) || '')}" placeholder="State / region" /></label>
            </div>
            <div class="field-grid">
              <label class="field"><input name="postal" type="text" value="${UI().esc((c.address && c.address.postal) || '')}" placeholder="Postal code" /></label>
              <label class="field"><input name="country" type="text" value="${UI().esc((c.address && c.address.country) || '')}" placeholder="Country" /></label>
            </div>
          </div>

          <label class="field"><span>Tags</span><input name="tags" type="text" value="${UI().esc((c.tags || []).join(', '))}" placeholder="cousin, neighbor, work" />
            <small class="hint">Separate with commas.</small></label>

          <label class="field"><span>Notes</span><textarea name="notes" rows="3" placeholder="Anything worth remembering — how you met, what they like, kids' names…">${UI().esc(c.notes || '')}</textarea></label>
        </form>`;

      UI().sheet({
        title: isNew ? 'Add a person' : 'Edit person',
        subtitle: isNew ? 'Only a first name is required' : '',
        full: true,
        body,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} ${isNew ? 'Add person' : 'Save'}</button>`,
        onMount(el, close) {
          el.querySelector('[data-cancel]').addEventListener('click', () => close());

          el.querySelector('#photo-btn').addEventListener('click', () => el.querySelector('#photo-input').click());
          el.querySelector('#photo-input').addEventListener('change', async (ev) => {
            const file = ev.target.files && ev.target.files[0];
            if (!file) return;
            try {
              photo = await UI().readImage(file, 320);
              el.querySelector('#photo-preview').innerHTML = `<span class="avatar" style="width:72px;height:72px;background-image:url('${photo}')"></span>`;
              if (!el.querySelector('#photo-remove')) {
                const rm = document.createElement('button');
                rm.className = 'link-btn'; rm.type = 'button'; rm.id = 'photo-remove'; rm.textContent = 'Remove';
                el.querySelector('.photo-actions').appendChild(rm);
                rm.addEventListener('click', () => { photo = ''; el.querySelector('#photo-preview').innerHTML = ''; rm.remove(); });
              }
              const btn = el.querySelector('#photo-btn');
              btn.innerHTML = `${UI().icon('camera', 16)} Change photo`;
            } catch (e) { UI().toast(e.message, { error: true }); }
          });
          const photoRemove = el.querySelector('#photo-remove');
          if (photoRemove) photoRemove.addEventListener('click', () => {
            photo = '';
            el.querySelector('#photo-preview').innerHTML = '';
            photoRemove.remove();
          });

          el.querySelector('#add-phone').addEventListener('click', () => {
            const wrap = document.createElement('div');
            wrap.innerHTML = phoneRow({ label: 'mobile', number: '' }, 0);
            el.querySelector('#phone-list').appendChild(wrap.firstElementChild);
          });
          el.querySelector('#phone-list').addEventListener('click', (ev) => {
            const rm = ev.target.closest('[data-remove-phone]');
            if (!rm) return;
            const rows = el.querySelectorAll('[data-phone-row]');
            if (rows.length <= 1) { rows[0].querySelector('input').value = ''; return; }
            rm.closest('[data-phone-row]').remove();
          });

          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#contact-form');
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            const first = get('first').trim();
            const last = get('last').trim();
            const nickname = get('nickname').trim();
            if (!first && !last && !nickname) {
              UI().toast('Add at least a name', { error: true });
              form.querySelector('[name="first"]').focus();
              return;
            }
            let birthday = null;
            const rawBirth = get('birthday').trim();
            if (rawBirth) {
              const parsed = parseBirthdayInput(rawBirth);
              if (parsed === undefined || (parsed && (parsed.m < 1 || parsed.m > 12 || parsed.d < 1 || parsed.d > 31))) {
                UI().toast('Birthday not understood — use YYYY-MM-DD or MM/DD', { error: true });
                return;
              }
              birthday = parsed;
            }
            const phoneList = Array.from(el.querySelectorAll('[data-phone-row]')).map((row) => ({
              label: row.querySelector('select').value,
              number: row.querySelector('input').value.trim()
            })).filter((p) => p.number);

            const payload = {
              first, last, nickname,
              phones: phoneList,
              emails: get('email').trim() ? [get('email').trim()] : [],
              address: {
                street: get('street').trim(), city: get('city').trim(),
                region: get('region').trim(), postal: get('postal').trim(),
                country: get('country').trim()
              },
              birthday,
              tags: get('tags').split(',').map((t) => t.trim()).filter(Boolean),
              notes: get('notes').trim(),
              photo
            };

            let saved;
            if (isNew) saved = Kin.addContact(payload);
            else saved = Kin.updateContact(c.id, payload);
            settled = true;
            close();
            UI().toast(isNew ? `${Kin.displayName(saved)} added` : 'Saved');
            resolve(saved);
          });
        },
        onClose() { if (!settled) resolve(null); }
      });
    });
  }

  Kin.openContactForm = openContactForm;
  Kin.views.personForm = openContactForm;
})(window);
