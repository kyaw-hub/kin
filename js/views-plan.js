/* Kin — trip planner: who you know in a city, and how you will meet them */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  let planState = { key: null };

  function reset(city, from, to, people, meetups, notes) {
    planState = {
      key: planState.key,
      city: city || '',
      from: from || Kin.todayYMD(),
      to: to || '',
      people: (people || []).slice(),
      meetups: (meetups || []).map((m) => ({ ...m, people: (m.people || []).slice() })),
      notes: notes || ''
    };
  }

  function tripDays() {
    const from = Kin.parseYMD(planState.from);
    if (!from) return [];
    let to = Kin.parseYMD(planState.to || planState.from);
    if (!to || to < from) to = from;
    const out = [];
    for (let d = new Date(from); d <= to && out.length < 21; d.setDate(d.getDate() + 1)) {
      out.push(Kin.toYMD(d));
    }
    return out;
  }

  function peopleList(ids) {
    return (ids || []).map((id) => Kin.getContact(id)).filter(Boolean);
  }

  /* ------------------------------------------------------------ meetup sheet */

  function draftMeetupSheet(seed, selected) {
    return new Promise((resolve) => {
      const m = seed || { date: planState.from, people: (selected || []).slice(), place: planState.city, note: '' };
      let people = (m.people || []).slice();
      let finished = false;
      const days = tripDays();
      const min = days[0] || planState.from;
      const max = days[days.length - 1] || min;

      const chips = () => {
        const list = peopleList(people);
        return list.length
          ? list.map((p) => `<span class="chip chip-person">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></span>`).join('')
          : `<span class="chips-empty">Nobody picked</span>`;
      };

      UI().sheet({
        title: seed ? 'Edit meetup' : 'Add a meetup',
        subtitle: planState.city ? `In ${planState.city}` : '',
        body: `
          <form class="form" id="draft-meetup" autocomplete="off">
            <label class="field"><span>Day</span>
              <input name="date" type="date" value="${UI().esc(m.date || min)}" min="${UI().esc(min)}" max="${UI().esc(max)}" />
            </label>
            <div class="field-group">
              <span class="field-label">Who are you meeting</span>
              <div class="chips" id="draft-people">${chips()}</div>
              <button class="link-btn" type="button" id="draft-pick">${UI().icon('plus', 14)} Add people</button>
            </div>
            <label class="field"><span>Place</span>
              <input name="place" type="text" value="${UI().esc(m.place || planState.city || '')}" placeholder="Café, their home, station…" />
            </label>
            <label class="field"><span>Note</span>
              <input name="note" type="text" value="${UI().esc(m.note || '')}" placeholder="e.g. lunch at 1pm" />
            </label>
          </form>`,
        footer: `${seed ? '<button class="btn btn-ghost btn-danger-text" type="button" data-remove>Remove</button>' : ''}
                 <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
                 <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
        onMount(el, close) {
          el.querySelector('#draft-pick').addEventListener('click', async () => {
            const picked = await UI().multiPicker({ title: 'Who are you meeting?', selected: people });
            if (picked) {
              people = picked;
              el.querySelector('#draft-people').innerHTML = chips();
            }
          });
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#draft-meetup');
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            finished = true;
            close();
            resolve({
              date: get('date') || min,
              people,
              place: get('place').trim(),
              note: get('note').trim()
            });
          });
          const rm = el.querySelector('[data-remove]');
          if (rm) rm.addEventListener('click', () => {
            finished = true;
            close();
            resolve({ remove: true });
          });
        },
        onClose() { if (!finished) { finished = true; resolve(null); } }
      });
    });
  }

  /* ------------------------------------------------------------------ view */

  Kin.views.plan = function (root, params) {
    const id = params && params[0] ? decodeURIComponent(params[0]) : '';
    const existing = id ? Kin.getEvent(id) : null;
    if (id && !existing) {
      Kin.setHeader({ title: 'Trip not found', back: true });
      root.innerHTML = `<div class="empty">${UI().icon('info', 30)}<h3>This trip is gone</h3><p>It may have been deleted.</p></div>`;
      return;
    }

    const key = existing ? existing.id : 'new';
    if (planState.key !== key) {
      planState.key = key;
      if (existing) {
        reset(existing.place, existing.date, existing.endDate, existing.people, existing.meetups, existing.notes);
      } else {
        reset('', Kin.todayYMD(), '', [], [], '');
      }
    }

    Kin.setHeader({
      title: existing ? 'Plan this trip' : 'Plan a trip',
      subtitle: 'Who you know there — and when you will meet',
      back: true,
      actions: existing ? [{ icon: 'info', label: 'Open trip', onClick: () => { location.hash = `#/moment/${encodeURIComponent(existing.id)}`; } }] : []
    });

    const selectedChips = () => {
      const list = peopleList(planState.people);
      return list.length
        ? list.map((p) => `<button class="chip chip-person" type="button" data-drop="${UI().esc(p.id)}" aria-label="Remove ${UI().esc(Kin.displayName(p))}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>${UI().icon('x', 12)}</button>`).join('')
        : `<span class="chips-empty">Nobody yet — add people below</span>`;
    };

    root.innerHTML = `
      <section class="card">
        <div class="card-title-row"><h3 class="card-title">${UI().icon('plane', 16)} The trip</h3></div>
        <div class="form pad-form">
          <label class="field"><span>City or place</span>
            <input name="plan-city" id="plan-city" type="text" value="${UI().esc(planState.city)}" placeholder="e.g. Sevilla, Mandalay, Lisbon" autocomplete="off" list="plan-cities" />
            <datalist id="plan-cities">
              ${Array.from(new Set(Kin.contacts().map((c) => (c.address && c.address.city || '').trim()).filter(Boolean))).sort().map((city) => `<option value="${UI().esc(city)}"></option>`).join('')}
            </datalist>
          </label>
          <div class="field-grid">
            <label class="field"><span>From</span>
              <input name="plan-from" id="plan-from" type="date" value="${UI().esc(planState.from)}" />
            </label>
            <label class="field"><span>Until <em class="muted small">(optional)</em></span>
              <input name="plan-to" id="plan-to" type="date" value="${UI().esc(planState.to)}" />
            </label>
          </div>
          <label class="field"><span>Notes</span>
            <textarea name="plan-notes" id="plan-notes" rows="2" placeholder="Why you are going, where you are staying…">${UI().esc(planState.notes)}</textarea>
          </label>
        </div>
      </section>

      <section class="card">
        <div class="section-head"><h3 id="locals-title">People you know there</h3>
          <button class="link-btn" type="button" id="plan-add">${UI().icon('plus', 14)} Add</button>
        </div>
        <div id="plan-locals"></div>
      </section>

      <section class="card">
        <div class="section-head"><h3>On this trip</h3><span class="muted small" id="plan-count"></span></div>
        <div class="chips" id="plan-people">${selectedChips()}</div>
        <button class="link-btn block" type="button" id="plan-pick">${UI().icon('users', 14)} Choose who to see</button>
      </section>

      <section class="card">
        <div class="section-head"><h3>Meetup plan</h3><span class="muted small" id="plan-days"></span></div>
        <div class="auto-row">
          <button class="auto-btn" type="button" data-auto="together">${UI().icon('users', 18)}<span>Everyone<br>together</span></button>
          <button class="auto-btn" type="button" data-auto="each">${UI().icon('calendar', 18)}<span>A day<br>each</span></button>
          <button class="auto-btn" type="button" data-auto="add">${UI().icon('plus', 18)}<span>Add<br>a meetup</span></button>
        </div>
        <div id="plan-meetups"></div>
      </section>

      <div class="plan-actions">
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} ${existing ? 'Save trip' : 'Create trip'}</button>
      </div>`;

    const cityInput = root.querySelector('#plan-city');
    const fromInput = root.querySelector('#plan-from');
    const toInput = root.querySelector('#plan-to');
    const notesInput = root.querySelector('#plan-notes');
    const localsHost = root.querySelector('#plan-locals');
    const peopleHost = root.querySelector('#plan-people');
    const meetupsHost = root.querySelector('#plan-meetups');

    function refresh() {
      planState.city = cityInput.value.trim();
      planState.from = fromInput.value || Kin.todayYMD();
      planState.to = toInput.value || '';
      planState.notes = notesInput.value;

      const days = tripDays();
      root.querySelector('#plan-days').textContent = days.length === 1 ? '1 day' : `${days.length} days`;
      root.querySelector('#plan-count').textContent = `${planState.people.length} ${planState.people.length === 1 ? 'person' : 'people'}`;
      root.querySelector('#locals-title').textContent = planState.city ? `People in ${planState.city}` : 'People you know there';

      const locals = planState.city
        ? Kin.contactsInPlace(planState.city).filter((c) => !planState.people.includes(c.id))
        : [];
      localsHost.innerHTML = locals.length
        ? locals.map((c) => `
          <div class="row">
            ${UI().avatar(c, 42)}
            <span class="row-main">
              <span class="row-title">${UI().esc(Kin.displayName(c))}</span>
              <span class="row-sub">${UI().esc([c.address && c.address.city, c.address && c.address.region, c.address && c.address.country].filter(Boolean).join(', '))}</span>
            </span>
            <button class="icon-btn sm accent" type="button" data-add-local="${UI().esc(c.id)}" aria-label="Add ${UI().esc(Kin.displayName(c))}">${UI().icon('plus', 17)}</button>
          </div>`).join('')
        : `<p class="muted small pad">${planState.city
          ? 'No saved contacts live in this city yet. You can still add anyone to the trip.'
          : 'Type a city and Kin will find everyone who lives there.'}</p>`;

      peopleHost.innerHTML = selectedChips();

      const sorted = planState.meetups.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
      meetupsHost.innerHTML = sorted.length
        ? sorted.map((m, i) => {
          const people = peopleList(m.people);
          return `<div class="meetup-row plan-meetup" data-edit-meetup="${i}">
            <span class="meetup-day"><strong>${UI().esc(String((Kin.parseYMD(m.date) || new Date()).getDate()))}</strong><span>${UI().esc(Kin.parseYMD(m.date) ? Kin.parseYMD(m.date).toLocaleDateString(undefined, { weekday: 'short' }) : '')}</span></span>
            <span class="row-main">
              <span class="row-title">${people.length ? people.map((p) => UI().esc(Kin.displayName(p))).join(', ') : 'Open meetup'}</span>
              <span class="row-sub">${UI().esc([UI().ymdText(m.date), m.place, m.note].filter(Boolean).join(' · '))}</span>
            </span>
            <button class="icon-btn sm" type="button" data-edit-meetup="${i}" aria-label="Edit meetup">${UI().icon('edit', 16)}</button>
          </div>`;
        }).join('')
        : `<p class="muted small pad">${planState.people.length
          ? 'Pick “Everyone together” or “A day each”, or add meetups yourself.'
          : 'Add who you want to see, then let Kin lay out the days.'}</p>`;

      localsHost.querySelectorAll('[data-add-local]').forEach((b) => b.addEventListener('click', () => {
        const cid = b.getAttribute('data-add-local');
        if (!planState.people.includes(cid)) planState.people.push(cid);
        refresh();
      }));
      peopleHost.querySelectorAll('[data-drop]').forEach((b) => b.addEventListener('click', () => {
        const cid = b.getAttribute('data-drop');
        planState.people = planState.people.filter((x) => x !== cid);
        planState.meetups.forEach((m) => { m.people = m.people.filter((x) => x !== cid); });
        refresh();
      }));
      meetupsHost.querySelectorAll('[data-edit-meetup]').forEach((b) => b.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const idx = Number(b.getAttribute('data-edit-meetup'));
        const m = sorted[idx];
        if (!m) return;
        const res = await draftMeetupSheet(m, planState.people);
        if (!res) return;
        if (res.remove) planState.meetups = planState.meetups.filter((x) => x !== m);
        else Object.assign(m, res);
        refresh();
      }));
    }

    cityInput.addEventListener('input', refresh);
    fromInput.addEventListener('change', refresh);
    toInput.addEventListener('change', refresh);

    async function pickPeople() {
      const picked = await UI().multiPicker({ title: 'Who do you want to see?', selected: planState.people });
      if (picked) { planState.people = picked; refresh(); }
    }
    root.querySelector('#plan-add').addEventListener('click', pickPeople);
    root.querySelector('#plan-pick').addEventListener('click', pickPeople);

    root.querySelectorAll('[data-auto]').forEach((b) => b.addEventListener('click', async () => {
      const mode = b.getAttribute('data-auto');
      if (!planState.people.length) { UI().toast('Choose who you want to see first', { error: true }); return; }
      const days = tripDays();
      if (mode === 'together') {
        planState.meetups = [{ date: days[0], people: planState.people.slice(), place: planState.city, note: 'Everyone together' }];
      } else if (mode === 'each') {
        const buckets = days.map((date) => ({ date, people: [], place: planState.city, note: '' }));
        planState.people.forEach((pid, i) => { buckets[i % buckets.length].people.push(pid); });
        planState.meetups = buckets.filter((m) => m.people.length);
      } else {
        const res = await draftMeetupSheet(null, planState.people);
        if (!res) return;
        planState.meetups.push({ ...res, people: res.people.length ? res.people : planState.people.slice() });
      }
      refresh();
    }));

    root.querySelector('[data-cancel]').addEventListener('click', () => {
      if (global.history.length > 1) global.history.back();
      else location.hash = '#/moments';
    });

    root.querySelector('[data-save]').addEventListener('click', () => {
      refresh();
      if (!planState.city) { UI().toast('Where are you going? Add a city', { error: true }); cityInput.focus(); return; }
      const people = new Set(planState.people);
      const meetups = planState.meetups
        .map((m) => ({ ...m, people: (m.people || []).filter((p) => people.has(p)) }))
        .filter((m) => m.people.length || m.note || m.place)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const payload = {
        type: 'trip',
        title: `Trip to ${planState.city}`,
        date: planState.from,
        endDate: planState.to && planState.to > planState.from ? planState.to : '',
        place: planState.city,
        notes: planState.notes.trim(),
        people: planState.people.slice(),
        meetups
      };
      const saved = existing ? Kin.updateEvent(existing.id, payload) : Kin.addEvent(payload);
      planState.key = null;
      UI().toast(existing ? 'Trip updated' : 'Trip planned');
      location.hash = `#/moment/${encodeURIComponent(saved.id)}`;
    });

    refresh();
  };
})(window);
