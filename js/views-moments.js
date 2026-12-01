/* Kin — moments: visits, trips, big events, and contact history */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const momentState = { filter: 'all' };

  const TYPES = {
    visit: { label: 'Visit', icon: 'home', group: 'moment' },
    trip: { label: 'Trip', icon: 'plane', group: 'moment' },
    event: { label: 'Event', icon: 'star', group: 'moment' },
    call: { label: 'Call', icon: 'call', group: 'contact' },
    message: { label: 'Message', icon: 'chat', group: 'contact' },
    social: { label: 'Social', icon: 'at', group: 'contact' }
  };

  const VIA_OPTIONS = {
    call: ['Phone', 'WhatsApp', 'FaceTime', 'Viber', 'Other'],
    message: ['SMS', 'WhatsApp', 'Messenger', 'Telegram', 'Instagram', 'Other'],
    social: ['WhatsApp', 'Facebook', 'Instagram', 'Messenger', 'Telegram', 'X', 'LinkedIn', 'Other']
  };

  const DIRECTION_LABELS = {
    call: { out: 'I called them', in: 'They called me' },
    message: { out: 'I sent a message', in: 'They messaged me' },
    social: { out: 'I reached out', in: 'They reached out' }
  };

  function typeMeta(type) { return TYPES[type] || TYPES.event; }
  function isLog(type) { return typeMeta(type).group === 'contact'; }

  function peopleOf(e) {
    return (e.people || []).map((id) => Kin.getContact(id)).filter(Boolean);
  }

  function namesOf(e) {
    const names = peopleOf(e).map((p) => p.first || Kin.displayName(p));
    return names.length ? names.slice(0, 2).join(' & ') + (names.length > 2 ? ` +${names.length - 2}` : '') : '';
  }

  function eventTitle(e) {
    if (e.title && e.title.trim()) return e.title.trim();
    const names = namesOf(e);
    switch (e.type) {
      case 'visit': return names ? `Visit with ${names}` : 'A visit';
      case 'trip': return e.place ? `Trip to ${e.place}` : 'A trip';
      case 'call': return names ? `${e.direction === 'in' ? 'Call from' : 'Call with'} ${names}` : 'A call';
      case 'message': return names ? `${e.direction === 'in' ? 'Message from' : 'Message to'} ${names}` : 'A message';
      case 'social': return names ? `Caught up with ${names}` : 'A catch-up';
      default: return names ? `Time with ${names}` : 'An event';
    }
  }

  function eventDateText(e) {
    return e.endDate ? UI().rangeText(e.date, e.endDate) : UI().ymdText(e.date);
  }

  function subText(e) {
    const bits = [];
    if (e.type === 'call') bits.push(e.direction === 'in' ? 'They called' : e.direction === 'out' ? 'You called' : 'Call');
    if (e.type === 'message') bits.push(e.direction === 'in' ? 'Received' : e.direction === 'out' ? 'Sent' : 'Message');
    bits.push(e.date ? UI().ymdText(e.date) : '');
    if (e.via) bits.push(e.via);
    else if (e.place) bits.push(e.place);
    return bits.filter(Boolean).join(' · ');
  }

  function avatarStack(people, max) {
    const limit = max || 3;
    const shown = people.slice(0, limit);
    const extra = people.length - shown.length;
    return `<span class="avatar-stack">${shown.map((p) => UI().avatar(p, 24)).join('')}${extra > 0 ? `<span class="avatar-more">+${extra}</span>` : ''}</span>`;
  }

  function momentRow(e) {
    const meta = typeMeta(e.type);
    const people = peopleOf(e);
    return `
      <a class="row moment-row" href="#/moment/${encodeURIComponent(e.id)}">
        <span class="moment-badge ${e.type}">${UI().icon(meta.icon, 19)}</span>
        <span class="row-main">
          <span class="row-title">${UI().esc(eventTitle(e))}</span>
          <span class="row-sub">${UI().esc(subText(e))}</span>
        </span>
        ${people.length ? avatarStack(people) : ''}
      </a>`;
  }

  function typeMatchesFilter(e, filter) {
    if (filter === 'all') return true;
    if (filter === 'contact') return isLog(e.type);
    return e.type === filter;
  }

  /* --------------------------------------------------------------- list */

  Kin.views.moments = function (root) {
    const all = Kin.events();
    const logCount = all.filter((e) => isLog(e.type)).length;
    const dayCount = all.length - logCount;

    Kin.setHeader({
      title: 'Moments',
      subtitle: all.length
        ? `${dayCount} ${dayCount === 1 ? 'memory' : 'memories'} · ${logCount} contact ${logCount === 1 ? 'log' : 'logs'}`
        : 'Visits, trips, events and calls',
      actions: [{ icon: 'plus', label: 'New moment', onClick: () => openMomentForm(null) }]
    });

    if (!all.length) {
      root.innerHTML = `<div class="empty">
        ${UI().icon('star', 36)}
        <h3>Remember the good days</h3>
        <p>Log a home visit, a holiday, a wedding or a call. Kin keeps the date, the place and who was there.</p>
        <div class="btn-row center">
          <button class="btn btn-primary" type="button" data-new="visit">${UI().icon('home', 18)} Log a visit</button>
          <button class="btn btn-ghost" type="button" data-plan-empty>${UI().icon('plane', 18)} Plan a trip</button>
        </div>
      </div>`;
      root.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => openMomentForm({ type: b.getAttribute('data-new') })));
      const planEmpty = root.querySelector('[data-plan-empty]');
      if (planEmpty) planEmpty.addEventListener('click', () => { location.hash = '#/plan'; });
      return;
    }

    const filtered = all.filter((e) => typeMatchesFilter(e, momentState.filter));

    const groups = new Map();
    filtered.forEach((e) => {
      const d = Kin.parseYMD(e.date);
      if (!d) return;
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!groups.has(key)) groups.set(key, { d, items: [] });
      groups.get(key).items.push(e);
    });

    const body = Array.from(groups.values()).map((g) => `
      <div class="list-letter">${UI().MONTHS[g.d.getMonth()]} ${g.d.getFullYear()}</div>
      <div class="list">${g.items.map(momentRow).join('')}</div>`).join('');

    const filters = [['all', 'All'], ['visit', 'Visits'], ['trip', 'Trips'], ['event', 'Events'], ['contact', 'Contact']];

    root.innerHTML = `
      <div class="seg seg-scroll">
        ${filters.map(([v, l]) =>
          `<button class="seg-btn ${momentState.filter === v ? 'active' : ''}" type="button" data-filter="${v}">${l}</button>`).join('')}
      </div>
      ${filtered.length ? body : `<div class="empty">${UI().icon('star', 30)}<h3>Nothing here yet</h3><p>No ${momentState.filter === 'trip' ? 'trips' : momentState.filter === 'contact' ? 'calls or messages' : momentState.filter + 's'} logged.</p></div>`}
      <section class="card card-soft">
        <h3 class="card-title">${UI().icon('sparkle', 15)} Planning a trip?</h3>
        <p class="muted small pad">Tell Kin the city and dates — it will show everyone you know there and help you plan who to see, day by day.</p>
        <button class="btn btn-ghost sm" type="button" data-plan-trip>${UI().icon('calendar', 16)} Plan a trip</button>
      </section>
    `;

    root.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      momentState.filter = b.getAttribute('data-filter');
      Kin.rerender();
    }));
    root.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => openMomentForm({ type: b.getAttribute('data-new') })));
    const planBtn = root.querySelector('[data-plan-trip]');
    if (planBtn) planBtn.addEventListener('click', () => { location.hash = '#/plan'; });
  };

  /* ------------------------------------------------------------- detail */

  Kin.views.moment = function (root, params) {
    const id = decodeURIComponent(params[0] || '');
    const e = Kin.getEvent(id);
    if (!e) {
      Kin.setHeader({ title: 'Not found', back: true });
      root.innerHTML = `<div class="empty">${UI().icon('info', 30)}<h3>This moment is gone</h3></div>`;
      return;
    }
    const meta = typeMeta(e.type);
    const people = peopleOf(e);
    const upcoming = Kin.parseYMD(e.date) > new Date();
    const actions = [{
      icon: 'edit',
      label: 'Edit',
      onClick: () => (isLog(e.type) ? openLog(people[0] || null, e.type, e) : openMomentForm(e))
    }];
    if (e.type === 'trip') actions.push({ icon: 'calendar', label: 'Plan this trip', onClick: () => { location.hash = `#/plan/${encodeURIComponent(e.id)}`; } });

    Kin.setHeader({
      title: meta.label,
      subtitle: eventDateText(e),
      back: true,
      actions
    });

    const directionLabel = e.direction === 'in'
      ? (e.type === 'message' || e.type === 'social' ? 'They reached out' : 'They called me')
      : e.direction === 'out'
        ? (e.type === 'message' || e.type === 'social' ? 'I reached out' : 'I called them')
        : '';

    const meetups = (e.meetups || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const locals = e.type === 'trip' && e.place
      ? Kin.contactsInPlace(e.place).filter((c) => !(e.people || []).includes(c.id))
      : [];

    root.innerHTML = `
      <div class="moment-hero ${e.type}">
        <span class="moment-hero-icon">${UI().icon(meta.icon, 30)}</span>
        <h2>${UI().esc(eventTitle(e))}</h2>
        <p>${UI().esc(eventDateText(e))}${upcoming ? ` · ${UI().esc(UI().daysText(Kin.daysBetween(new Date(), Kin.parseYMD(e.date))))}` : ''}</p>
      </div>

      ${(e.place || directionLabel || e.via) ? `<section class="card">
        ${e.place ? `<div class="kv"><span>${UI().icon('pin', 16)} Place</span><span>${UI().esc(e.place)}</span></div>` : ''}
        ${directionLabel ? `<div class="kv"><span>${UI().icon(isLog(e.type) ? meta.icon : 'info', 16)} Direction</span><span>${UI().esc(directionLabel)}</span></div>` : ''}
        ${e.via ? `<div class="kv"><span>${UI().icon('chat', 16)} Via</span><span>${UI().esc(e.via)}</span></div>` : ''}
      </section>` : ''}

      <section class="card">
        <h3 class="card-title">${isLog(e.type) ? 'Who' : 'Who was there'}</h3>
        <div class="chips" style="padding:0 16px 10px">
          ${people.length ? people.map((p) => `<a class="chip chip-person" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')
            : `<span class="chips-empty">Nobody tagged</span>`}
        </div>
      </section>

      ${e.type === 'trip' ? `
        <section class="card">
          <div class="section-head"><h3>Meetups</h3>
            <button class="link-btn" type="button" data-plan-trip>Plan ${UI().icon('chevron', 14)}</button>
          </div>
          ${meetups.length ? `<div class="meetup-list">${meetups.map((m) => meetupRow(e, m)).join('')}</div>`
            : `<p class="muted small pad">No meetups planned yet. ${locals.length ? 'People below live in ' + UI().esc(e.place) + '.' : 'Add who you plan to see.'}</p>`}
        </section>

        ${locals.length ? `<section class="card">
          <div class="section-head"><h3>People in ${UI().esc(e.place)}</h3><span class="muted small">${locals.length}</span></div>
          ${locals.slice(0, 6).map((c) => `
            <div class="row">
              ${UI().avatar(c, 40)}
              <span class="row-main">
                <span class="row-title">${UI().esc(Kin.displayName(c))}</span>
                <span class="row-sub">${UI().esc([c.address && c.address.city, c.address && c.address.country].filter(Boolean).join(', '))}</span>
              </span>
              <button class="icon-btn sm accent" type="button" data-add-local="${UI().esc(c.id)}" aria-label="Add ${UI().esc(Kin.displayName(c))} to this trip">${UI().icon('plus', 17)}</button>
            </div>`).join('')}
        </section>` : ''}
      ` : ''}

      ${!isLog(e.type) ? Kin.ledger.expensesCard(e) : ''}

      ${e.notes ? `<section class="card card-plain"><h3 class="card-title">Notes</h3><p class="notes-inline">${UI().esc(e.notes)}</p></section>` : ''}

      <div class="danger-zone">
        <button class="btn btn-ghost btn-danger-text" type="button" data-delete>${UI().icon('trash', 18)} Delete ${isLog(e.type) ? 'log' : 'moment'}</button>
      </div>`;

    const planBtn = root.querySelector('[data-plan-trip]');
    if (planBtn) planBtn.addEventListener('click', () => { location.hash = `#/plan/${encodeURIComponent(e.id)}`; });
    if (!isLog(e.type)) Kin.ledger.bindExpenses(root, e);

    root.querySelectorAll('[data-add-local]').forEach((btn) => {
      btn.addEventListener('click', () => addPersonToTrip(e, Kin.getContact(btn.getAttribute('data-add-local'))));
    });

    root.querySelectorAll('[data-meetup]').forEach((btn) => {
      const m = meetups.find((x) => x.id === btn.getAttribute('data-meetup'));
      if (m) btn.addEventListener('click', () => meetupSheet(e, m));
    });

    root.querySelector('[data-delete]').addEventListener('click', async () => {
      const ok = await UI().confirm({
        title: `Delete this ${isLog(e.type) ? 'log' : 'moment'}?`,
        message: `“${eventTitle(e)}” will be removed from the timeline.`,
        confirmText: 'Delete',
        danger: true
      });
      if (ok) { Kin.deleteEvent(e.id); location.hash = '#/moments'; }
    });
  };

  function weekday(dateYMD) {
    const d = Kin.parseYMD(dateYMD);
    return d ? d.toLocaleDateString(undefined, { weekday: 'short' }) : '';
  }

  function meetupRow(e, m) {
    const people = (m.people || []).map((id) => Kin.getContact(id)).filter(Boolean);
    const meta = [weekday(m.date), UI().ymdText(m.date), m.place].filter(Boolean).join(' · ');
    return `
      <button class="row row-btn meetup-row" type="button" data-meetup="${UI().esc(m.id)}">
        <span class="meetup-day"><strong>${UI().esc(String(Kin.parseYMD(m.date).getDate()))}</strong><span>${UI().esc(weekday(m.date))}</span></span>
        <span class="row-main">
          <span class="row-title">${people.length ? people.map((p) => UI().esc(Kin.displayName(p))).join(', ') : 'Meetup'}</span>
          <span class="row-sub">${UI().esc(meta)}${m.note ? ' · ' + UI().esc(m.note) : ''}</span>
        </span>
        ${UI().icon('chevron', 17)}
      </button>`;
  }

  function addPersonToTrip(e, contact) {
    if (!contact || (e.people || []).includes(contact.id)) return;
    const people = (e.people || []).concat(contact.id);
    Kin.updateEvent(e.id, { people });
    const already = (e.meetups || []).some((m) => (m.people || []).includes(contact.id));
    if (!already) Kin.addMeetup(e.id, { date: e.date, people: [contact.id], place: e.place || '', note: '' });
    UI().toast(`${Kin.displayName(contact)} added to the trip`);
  }

  /* ------------------------------------------------------------- editor */

  function openMomentForm(seed) {
    return new Promise((resolve) => {
      const base = seed || {};
      const existing = base.id ? Kin.getEvent(base.id) : null;
      const e = existing || {
        type: base.type || 'visit',
        title: '',
        date: base.date || Kin.todayYMD(),
        endDate: '',
        place: '',
        notes: '',
        people: base.people || []
      };
      let people = (e.people || []).slice();
      let type = e.type === 'call' || e.type === 'message' || e.type === 'social' ? 'visit' : e.type;
      let finished = false;

      const typeBtn = (v) => `
        <button class="type-btn ${type === v ? 'active' : ''}" type="button" data-type="${v}">
          ${UI().icon(TYPES[v].icon, 20)}<span>${TYPES[v].label}</span>
        </button>`;

      const peopleChips = () => {
        const list = people.map((id) => Kin.getContact(id)).filter(Boolean);
        return list.length
          ? list.map((p) => `<span class="chip chip-person">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></span>`).join('')
          : `<span class="chips-empty">No one added yet</span>`;
      };

      UI().sheet({
        title: existing ? 'Edit moment' : 'New moment',
        subtitle: existing ? '' : 'A visit, a trip or a day worth remembering',
        full: true,
        body: `
          <form class="form" id="moment-form" autocomplete="off">
            <div class="type-picker">
              ${typeBtn('visit')}${typeBtn('trip')}${typeBtn('event')}
            </div>

            <label class="field"><span>What was it?</span>
              <input name="title" type="text" value="${UI().esc(e.title || '')}" placeholder="e.g. Sunday lunch, Sierra trip, Maya's wedding" />
            </label>

            <div class="field-grid">
              <label class="field"><span id="date-label">Date</span>
                <input name="date" type="date" value="${UI().esc(e.date)}" />
              </label>
              <label class="field" id="end-field" ${type === 'trip' ? '' : 'hidden'}>
                <span>Until</span>
                <input name="endDate" type="date" value="${UI().esc(e.endDate || '')}" />
              </label>
            </div>

            <label class="field"><span>Place</span>
              <input name="place" type="text" value="${UI().esc(e.place || '')}" placeholder="Where was it?" />
            </label>
            <div id="place-hint" class="place-hint"></div>

            <div class="field-group">
              <span class="field-label">Who was there</span>
              <div class="chips" id="moment-people">${peopleChips()}</div>
              <button class="link-btn" type="button" id="pick-people">${UI().icon('plus', 14)} Add people</button>
            </div>

            <label class="field"><span>Notes</span>
              <textarea name="notes" rows="3" placeholder="What do you want to remember?">${UI().esc(e.notes || '')}</textarea>
            </label>
          </form>`,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} ${existing ? 'Save' : 'Add'}</button>`,
        onMount(el, close) {
          const form = el.querySelector('#moment-form');
          const placeInput = form.querySelector('[name="place"]');
          const hint = el.querySelector('#place-hint');

          const updateHint = () => {
            if (type !== 'trip' || !placeInput.value.trim()) { hint.innerHTML = ''; return; }
            const matches = Kin.contactsInPlace(placeInput.value).filter((c) => !people.includes(c.id));
            if (!matches.length) { hint.innerHTML = ''; return; }
            hint.innerHTML = `<button class="link-btn" type="button" data-add-locals>${UI().icon('pin', 14)} ${matches.length} ${matches.length === 1 ? 'contact lives' : 'contacts live'} in ${UI().esc(placeInput.value.trim())} — add ${matches.length === 1 ? 'them' : 'all'}</button>`;
            hint.querySelector('[data-add-locals]').addEventListener('click', () => {
              people = people.concat(matches.map((c) => c.id));
              el.querySelector('#moment-people').innerHTML = peopleChips();
              updateHint();
            });
          };

          el.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
            type = b.getAttribute('data-type');
            el.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('active', x === b));
            el.querySelector('#end-field').hidden = type !== 'trip';
            el.querySelector('#date-label').textContent = type === 'trip' ? 'From' : 'Date';
            updateHint();
          }));

          placeInput.addEventListener('input', updateHint);
          updateHint();

          el.querySelector('#pick-people').addEventListener('click', async () => {
            const picked = await UI().multiPicker({ title: 'Who was there?', selected: people });
            if (picked) {
              people = picked;
              el.querySelector('#moment-people').innerHTML = peopleChips();
              updateHint();
            }
          });

          el.querySelector('[data-cancel]').addEventListener('click', () => close());

          el.querySelector('[data-save]').addEventListener('click', () => {
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            const date = get('date') || Kin.todayYMD();
            const payload = {
              type,
              title: get('title').trim(),
              date,
              endDate: type === 'trip' ? get('endDate') : '',
              place: get('place').trim(),
              notes: get('notes').trim(),
              people
            };
            if (payload.endDate && payload.endDate < payload.date) payload.endDate = '';
            const saved = existing ? Kin.updateEvent(existing.id, payload) : Kin.addEvent(payload);
            finished = true;
            close();
            UI().toast(existing ? 'Moment updated' : 'Moment added');
            resolve(saved);
          });
        },
        onClose() { if (!finished) { finished = true; resolve(null); } }
      });
    });
  }

  /* ------------------------------------------------------- contact history */

  function openLog(contact, kind, existing) {
    kind = isLog(kind) ? kind : 'call';
    return new Promise((resolve) => {
      const e = existing || null;
      const contactIds = e ? (e.people || []).slice() : (contact ? [contact.id] : []);
      let people = contactIds;
      let finished = false;
      const dirLabels = DIRECTION_LABELS[kind] || DIRECTION_LABELS.call;
      const viaOptions = VIA_OPTIONS[kind] || VIA_OPTIONS.call;
      const currentVia = (e && e.via) || '';

      const peopleChips = () => {
        const list = people.map((id) => Kin.getContact(id)).filter(Boolean);
        return list.length
          ? list.map((p) => `<span class="chip chip-person">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></span>`).join('')
          : `<span class="chips-empty">Choose who this was with</span>`;
      };

      UI().sheet({
        title: e ? 'Edit ' + TYPES[kind].label.toLowerCase() : 'Log a ' + TYPES[kind].label.toLowerCase(),
        subtitle: e ? '' : 'Calls, messages and social catch-ups build a history',
        body: `
          <form class="form" id="log-form" autocomplete="off">
            <label class="field"><span>Date</span>
              <input name="date" type="date" value="${UI().esc(e ? e.date : Kin.todayYMD())}" />
            </label>
            <div class="field-grid">
              <label class="field"><span>Direction</span>
                <select name="direction">
                  <option value="out" ${(!e || e.direction !== 'in') ? 'selected' : ''}>${dirLabels.out}</option>
                  <option value="in" ${e && e.direction === 'in' ? 'selected' : ''}>${dirLabels.in}</option>
                </select>
              </label>
              <label class="field"><span>Via</span>
                <select name="via">
                  ${viaOptions.map((v) => `<option value="${UI().esc(v)}" ${currentVia === v ? 'selected' : ''}>${UI().esc(v)}</option>`).join('')}
                </select>
              </label>
            </div>

            <div class="field-group">
              <span class="field-label">With</span>
              <div class="chips" id="log-people">${peopleChips()}</div>
              <button class="link-btn" type="button" id="pick-log-people">${UI().icon('plus', 14)} Add people</button>
            </div>

            <label class="field"><span>Notes</span>
              <textarea name="notes" rows="3" placeholder="What did you talk about?">${UI().esc(e ? (e.notes || '') : '')}</textarea>
            </label>
          </form>`,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} ${e ? 'Save' : 'Log it'}</button>`,
        onMount(el, close) {
          el.querySelector('#pick-log-people').addEventListener('click', async () => {
            const picked = await UI().multiPicker({ title: 'Who was it with?', selected: people });
            if (picked) {
              people = picked;
              el.querySelector('#log-people').innerHTML = peopleChips();
            }
          });
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#log-form');
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            if (!people.length) { UI().toast('Add at least one person', { error: true }); return; }
            const payload = {
              type: kind,
              date: get('date') || Kin.todayYMD(),
              direction: get('direction'),
              via: get('via'),
              notes: get('notes').trim(),
              people
            };
            const saved = e ? Kin.updateEvent(e.id, payload) : Kin.addEvent(payload);
            finished = true;
            close();
            UI().toast(e ? 'Log updated' : `${TYPES[kind].label} logged`);
            resolve(saved);
          });
        },
        onClose() { if (!finished) { finished = true; resolve(null); } }
      });
    });
  }

  /* --------------------------------------------------------------- meetups */

  function meetupSheet(event, meetup) {
    return new Promise((resolve) => {
      const m = meetup || { date: event.date, people: (event.people || []).slice(), place: event.place || '', note: '' };
      let people = (m.people || []).slice();
      let finished = false;
      const start = event.date;
      const end = event.endDate || event.date;

      const peopleChips = () => {
        const list = people.map((id) => Kin.getContact(id)).filter(Boolean);
        return list.length
          ? list.map((p) => `<span class="chip chip-person">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></span>`).join('')
          : `<span class="chips-empty">Nobody picked</span>`;
      };

      UI().sheet({
        title: meetup ? 'Edit meetup' : 'Add a meetup',
        subtitle: event.place ? `In ${event.place}` : '',
        body: `
          <form class="form" id="meetup-form" autocomplete="off">
            <label class="field"><span>Day</span>
              <input name="date" type="date" value="${UI().esc(m.date)}" min="${UI().esc(start)}" max="${UI().esc(end)}" />
            </label>
            <div class="field-group">
              <span class="field-label">Who are you meeting</span>
              <div class="chips" id="meetup-people">${peopleChips()}</div>
              <button class="link-btn" type="button" id="pick-meetup-people">${UI().icon('plus', 14)} Add people</button>
            </div>
            <label class="field"><span>Place</span>
              <input name="place" type="text" value="${UI().esc(m.place || '')}" placeholder="Café, their home, station…" />
            </label>
            <label class="field"><span>Note</span>
              <input name="note" type="text" value="${UI().esc(m.note || '')}" placeholder="e.g. lunch at 1pm" />
            </label>
          </form>`,
        footer: `${meetup ? `<button class="btn btn-ghost btn-danger-text" type="button" data-remove>Delete</button>` : ''}
                 <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
                 <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
        onMount(el, close) {
          el.querySelector('#pick-meetup-people').addEventListener('click', async () => {
            const picked = await UI().multiPicker({ title: 'Who are you meeting?', selected: people });
            if (picked) {
              people = picked;
              el.querySelector('#meetup-people').innerHTML = peopleChips();
            }
          });
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#meetup-form');
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            const payload = {
              date: get('date') || event.date,
              people,
              place: get('place').trim(),
              note: get('note').trim()
            };
            const saved = meetup ? Kin.updateMeetup(event.id, meetup.id, payload) : Kin.addMeetup(event.id, payload);
            finished = true;
            close();
            UI().toast('Meetup saved');
            resolve(saved);
          });
          const rm = el.querySelector('[data-remove]');
          if (rm) rm.addEventListener('click', () => {
            Kin.removeMeetup(event.id, meetup.id);
            finished = true;
            close();
            UI().toast('Meetup removed');
            resolve(null);
          });
        },
        onClose() { if (!finished) { finished = true; resolve(null); } }
      });
    });
  }

  /* ------------------------------------------------------- quick "visit" */

  async function logVisitFor(contact) {
    return openMomentForm({
      type: 'visit',
      title: '',
      people: contact ? [contact.id] : [],
      date: Kin.todayYMD()
    });
  }

  Kin.moments = {
    TYPES,
    typeMeta,
    isLog,
    eventTitle,
    eventDateText,
    subText,
    momentRow,
    peopleOf,
    avatarStack,
    openForm: openMomentForm,
    openLog,
    meetupSheet,
    logVisit: logVisitFor
  };
})(window);
