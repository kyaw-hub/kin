/* Kin — moments: visits, trips and big events */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const momentState = { filter: 'all' };

  const TYPES = {
    visit: { label: 'Visit', icon: 'home' },
    trip: { label: 'Trip', icon: 'plane' },
    event: { label: 'Event', icon: 'star' }
  };

  function typeMeta(type) { return TYPES[type] || TYPES.event; }

  function peopleOf(e) {
    return (e.people || []).map((id) => Kin.getContact(id)).filter(Boolean);
  }

  function eventTitle(e) {
    if (e.title && e.title.trim()) return e.title.trim();
    const names = peopleOf(e).map((p) => p.first || Kin.displayName(p));
    if (e.type === 'visit') return names.length ? `Visit with ${names.slice(0, 2).join(' & ')}${names.length > 2 ? ' +' + (names.length - 2) : ''}` : 'A visit';
    if (e.type === 'trip') return e.place ? `Trip to ${e.place}` : 'A trip';
    return names.length ? `Time with ${names.slice(0, 2).join(' & ')}` : 'An event';
  }

  function eventDateText(e) {
    return e.endDate ? UI().rangeText(e.date, e.endDate) : UI().ymdText(e.date);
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
    const sub = [eventDateText(e), e.place].filter(Boolean).join(' · ');
    return `
      <a class="row moment-row" href="#/moment/${encodeURIComponent(e.id)}">
        <span class="moment-badge ${meta.label.toLowerCase()}">${UI().icon(meta.icon, 19)}</span>
        <span class="row-main">
          <span class="row-title">${UI().esc(eventTitle(e))}</span>
          <span class="row-sub">${UI().esc(sub)}</span>
        </span>
        ${people.length ? avatarStack(people) : ''}
      </a>`;
  }

  /* --------------------------------------------------------------- list */

  Kin.views.moments = function (root) {
    const all = Kin.events();
    Kin.setHeader({
      title: 'Moments',
      subtitle: all.length ? `${all.length} visit${all.length === 1 ? '' : 's'}, trips and events` : 'Visits, trips and big days',
      actions: [{ icon: 'plus', label: 'New moment', onClick: () => openMomentForm(null) }]
    });

    if (!all.length) {
      root.innerHTML = `<div class="empty">
        ${UI().icon('star', 36)}
        <h3>Remember the good days</h3>
        <p>Log a home visit, a holiday, a wedding or a Sunday lunch. Kin keeps the date, the place and who was there.</p>
        <div class="btn-row center">
          <button class="btn btn-primary" type="button" data-new="visit">${UI().icon('home', 18)} Log a visit</button>
          <button class="btn btn-ghost" type="button" data-new="trip">${UI().icon('plane', 18)} Add a trip</button>
        </div>
      </div>`;
    }

    const filtered = momentState.filter === 'all' ? all : all.filter((e) => e.type === momentState.filter);

    const groups = new Map();
    filtered.forEach((e) => {
      const d = Kin.parseYMD(e.date);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!groups.has(key)) groups.set(key, { d, items: [] });
      groups.get(key).items.push(e);
    });

    const body = Array.from(groups.values()).map((g) => `
      <div class="list-letter">${UI().MONTHS[g.d.getMonth()]} ${g.d.getFullYear()}</div>
      <div class="list">${g.items.map(momentRow).join('')}</div>`).join('');

    root.innerHTML = `
      <div class="seg">
        ${[['all', 'All'], ['visit', 'Visits'], ['trip', 'Trips'], ['event', 'Events']].map(([v, l]) =>
          `<button class="seg-btn ${momentState.filter === v ? 'active' : ''}" type="button" data-filter="${v}">${l}</button>`).join('')}
      </div>
      ${filtered.length ? body : `<div class="empty">${UI().icon('star', 30)}<h3>Nothing here yet</h3><p>No ${momentState.filter === 'trip' ? 'trips' : momentState.filter + 's'} logged.</p></div>`}
    `;

    root.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      momentState.filter = b.getAttribute('data-filter');
      Kin.rerender();
    }));
    root.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => openMomentForm({ type: b.getAttribute('data-new') })));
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

    Kin.setHeader({
      title: meta.label,
      subtitle: eventDateText(e),
      back: true,
      actions: [{ icon: 'edit', label: 'Edit', onClick: () => openMomentForm(e) }]
    });

    root.innerHTML = `
      <div class="moment-hero ${meta.label.toLowerCase()}">
        <span class="moment-hero-icon">${UI().icon(meta.icon, 30)}</span>
        <h2>${UI().esc(eventTitle(e))}</h2>
        <p>${UI().esc(eventDateText(e))}${upcoming ? ` · ${UI().relDays(Kin.daysBetween(new Date(), Kin.parseYMD(e.date))).replace('in ', 'in ')}` : ''}</p>
      </div>

      ${e.place ? `<section class="card">
        <div class="kv"><span>${UI().icon('pin', 16)} Place</span><span>${UI().esc(e.place)}</span></div>
      </section>` : ''}

      <section class="card">
        <h3 class="card-title">Who was there</h3>
        <div class="chips" style="padding:0 16px 10px">
          ${people.length ? people.map((p) => `<a class="chip chip-person" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')
            : `<span class="chips-empty">Nobody tagged</span>`}
        </div>
      </section>

      ${e.notes ? `<section class="card card-plain"><h3 class="card-title">Notes</h3><p class="notes-inline">${UI().esc(e.notes)}</p></section>` : ''}

      <div class="danger-zone">
        <button class="btn btn-ghost btn-danger-text" type="button" data-delete>${UI().icon('trash', 18)} Delete moment</button>
      </div>`;

    root.querySelector('[data-delete]').addEventListener('click', async () => {
      const ok = await UI().confirm({ title: 'Delete this moment?', message: `“${eventTitle(e)}” will be removed from the timeline.`, confirmText: 'Delete', danger: true });
      if (ok) { Kin.deleteEvent(e.id); location.hash = '#/moments'; }
    });
  };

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
      let type = e.type;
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
          el.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
            type = b.getAttribute('data-type');
            el.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('active', x === b));
            el.querySelector('#end-field').hidden = type !== 'trip';
            el.querySelector('#date-label').textContent = type === 'trip' ? 'From' : 'Date';
          }));

          el.querySelector('#pick-people').addEventListener('click', async () => {
            const picked = await UI().multiPicker({ title: 'Who was there?', selected: people });
            if (picked) {
              people = picked;
              el.querySelector('#moment-people').innerHTML = peopleChips();
            }
          });

          el.querySelector('[data-cancel]').addEventListener('click', () => close());

          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#moment-form');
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
    eventTitle,
    eventDateText,
    momentRow,
    peopleOf,
    avatarStack,
    openForm: openMomentForm,
    logVisit: logVisitFor
  };
})(window);
