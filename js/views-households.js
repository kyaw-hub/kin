/* Kin — households: list, detail, add/edit, visit recording */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  function addressText(addr) {
    if (!addr) return '';
    const parts = [];
    if (addr.street) parts.push(addr.street);
    if (addr.city) parts.push(addr.city);
    if (addr.state) parts.push(addr.state);
    if (addr.postalCode) parts.push(addr.postalCode);
    if (addr.country) parts.push(addr.country);
    return parts.join(', ');
  }

  function blankHousehold() {
    return { id: '', name: '', address: { street: '', city: '', state: '', postalCode: '', country: '' }, people: [], createdAt: Date.now() };
  }

  /* ------------------------------------------------------ list view */
  Kin.views.households = function (root) {
    const s = Kin.state();
    const households = Kin.households();

    Kin.setHeader({
      title: 'Households',
      subtitle: 'Shared addresses & visits',
      back: true,
      actions: [{ icon: 'plus', label: 'Add household', onClick: () => openHouseholdForm(null) }]
    });

    root.innerHTML = `
      <section class="insights-hero households-hero">
        <div class="insights-hero-glow"></div>
        <p class="insights-hero-kicker">${UI().icon('home', 14)} Homes in your circle</p>
        <h2>${households.length} household${households.length === 1 ? '' : 's'}</h2>
        <div class="insights-hero-chips">
          <span class="hero-chip">${UI().icon('users', 14)} ${households.reduce((n, h) => n + (h.people || []).length, 0)} residents</span>
          <span class="hero-chip">${UI().icon('clock', 14)} ${households.reduce((n, h) => n + Kin.events().filter((e) => e.type === 'visit' && (e.householdId === h.id || e.household === h.id)).length, 0)} visits</span>
        </div>
      </section>

      <section class="card card-households">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('users', 15)} Your households</h3>
          <button class="link-btn" type="button" data-new-household>${UI().icon('plus', 14)} Add</button>
        </div>
        ${households.length ? `
          <div class="list">
            ${households.map((h) => `
              <a class="row row-link" href="#/household/${encodeURIComponent(h.id)}">
                ${UI().icon('home', 24)}
                <span class="row-main">
                  <span class="row-title">${UI().esc(h.name || 'Unnamed household')}</span>
                  <span class="row-sub">${(h.people || []).length} resident${(h.people || []).length === 1 ? '' : 's'} · ${UI().esc(addressText(h.address) || 'No address set')}</span>
                </span>
                ${UI().icon('chevron', 18)}
              </a>
            `).join('')}
          </div>` : `
          <div class="empty compact">${UI().icon('home', 32)}<h3>No households yet</h3><p>Create your first household to group people who live together.</p></div>`}
      </section>

      <section class="card card-plain">
        <h3 class="card-title">${UI().icon('plus', 15)} Create new</h3>
        <p class="muted small">Group people who share an address. A visit to the household records a meet-up for all residents at once.</p>
        <button class="btn btn-primary block" type="button" data-new-household>${UI().icon('plus', 16)} Add household</button>
      </section>
    `;

    root.querySelectorAll('[data-new-household]').forEach((b) =>
      b.addEventListener('click', () => openHouseholdForm(null)));
  };

  /* ------------------------------------------------------ detail view */
  Kin.views.household = function (root, params) {
    const id = decodeURIComponent(params[0] || '');
    const h = Kin.getHousehold(id);
    if (!h) {
      Kin.setHeader({ title: 'Not found', back: true });
      root.innerHTML = `<div class="empty">${UI().icon('info', 34)}<h3>Household not found</h3></div>`;
      return;
    }

    const people = (h.people || []).map((pid) => Kin.getContact(pid)).filter(Boolean);
    const visits = Kin.events().filter((e) => e.type === 'visit' && (e.householdId === id || e.household === id));
    const recentVisits = visits.slice(0, 5);

    Kin.setHeader({
      title: h.name || 'Household',
      subtitle: addressText(h.address) || 'No address',
      back: true,
      actions: [
        { icon: 'edit', label: 'Edit', onClick: () => openHouseholdForm(h) },
        { icon: 'home', label: 'Record visit', onClick: () => recordVisit(h) }
      ]
    });

    root.innerHTML = `
      <section class="card">
        <h3 class="card-title">${UI().icon('users', 15)} Residents (${people.length})</h3>
        ${people.length ? `
          <div class="list">
            ${people.map((p) => `
              <a class="row row-link" href="#/person/${encodeURIComponent(p.id)}">
                ${UI().avatar(p, 40)}
                <span class="row-main">
                  <span class="row-title">${UI().esc(Kin.displayName(p))}</span>
                  <span class="row-sub">${p.nickname ? `“${UI().esc(p.nickname)}”` : ''}</span>
                </span>
                ${UI().icon('chevron', 18)}
              </a>
            `).join('')}
          </div>
        ` : `<p class="muted small pad">No residents assigned. Edit household to add people.</p>`}
      </section>

      <section class="card">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('clock', 15)} Visit history</h3>
          <button class="link-btn" type="button" data-add-visit>${UI().icon('plus', 14)} Record visit</button>
        </div>
        ${recentVisits.length ? `
          <div class="list">
            ${recentVisits.map((v) => `
              <div class="row">
                ${UI().icon('home', 20)}
                <span class="row-main">
                  <span class="row-title">Household visit</span>
                  <span class="row-sub">${UI().esc(v.date)}${v.note ? ` · ${UI().esc(v.note)}` : ''} · ${v.people?.length || 0} people</span>
                </span>
                <a class="chip chip-sm" href="#/moment/${encodeURIComponent(v.id)}">Details</a>
              </div>
            `).join('')}
          </div>
        ` : `<p class="muted small pad">No visits recorded yet.</p>`}
      </section>

      <section class="card card-plain">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('home', 15)} Address</h3>
        </div>
        <p class="muted small pad">${UI().esc(addressText(h.address) || 'No address set. Edit to add one.')}</p>
      </section>
    `;

    root.querySelector('[data-add-visit]')?.addEventListener('click', () => recordVisit(h));
  };

  /* ------------------------------------------------------ form sheets */
  function openHouseholdForm(household) {
    const isNew = !household;
    const h = household || blankHousehold();
    const s = Kin.state();
    const allPeople = s.contacts;

    UI().sheet({
      title: isNew ? 'Add household' : 'Edit household',
      subtitle: isNew ? 'Group people at the same address' : '',
      body: `
        <form class="form" id="hh-form" autocomplete="off" novalidate>
          <label class="field"><span>Name</span>
            <input name="name" type="text" value="${UI().esc(h.name)}" placeholder="e.g. Smith household, Apartment 4B" required /></label>
          <label class="field"><span>Street</span>
            <input name="street" type="text" value="${UI().esc(h.address?.street || '')}" placeholder="123 Main St" /></label>
          <div class="field-grid">
            <label class="field"><span>City</span>
              <input name="city" type="text" value="${UI().esc(h.address?.city || '')}" placeholder="City" /></label>
            <label class="field"><span>State / Region</span>
              <input name="state" type="text" value="${UI().esc(h.address?.state || '')}" placeholder="State" /></label>
          </div>
          <div class="field-grid">
            <label class="field"><span>Postal code</span>
              <input name="postalCode" type="text" value="${UI().esc(h.address?.postalCode || '')}" placeholder="ZIP" /></label>
            <label class="field"><span>Country</span>
              <input name="country" type="text" value="${UI().esc(h.address?.country || '')}" placeholder="Country" /></label>
          </div>
          <label class="field"><span>Residents</span>
            <button class="btn btn-ghost sm" type="button" id="pick-residents">${UI().icon('users', 16)} Choose people</button>
            <div id="resident-chips">${(h.people || []).map((pid) => {
              const p = Kin.getContact(pid);
              return p ? `<span class="chip chip-person chip-sm" data-rem-res="${UI().esc(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>${UI().icon('x', 12)}</span>` : '';
            }).join('')}</div>
            <small class="hint">Tap to pick who lives here. Visits will record a meet-up for all of them.</small>
          </label>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        ${isNew ? '' : `<button class="btn btn-danger" type="button" data-delete>${UI().icon('trash', 16)} Delete</button>`}
        <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} ${isNew ? 'Create' : 'Save'}</button>`,
      onMount(el, close) {
        const chosen = new Set(h.people || []);

        const renderChips = () => {
          const wrap = el.querySelector('#resident-chips');
          wrap.innerHTML = Array.from(chosen).map((pid) => {
            const p = Kin.getContact(pid);
            return p ? `<span class="chip chip-person chip-sm" data-rem-res="${UI().esc(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>${UI().icon('x', 12)}</span>` : '';
          }).join('');
        };

        el.querySelector('#pick-residents').addEventListener('click', async () => {
          const picked = await UI().multiPicker({
            title: 'Add residents',
            subtitle: 'People living at this address',
            selected: Array.from(chosen)
          });
          if (!picked) return;
          picked.forEach((id) => { if (id !== '__new__' && Kin.getContact(id)) chosen.add(id); });
          renderChips();
        });

        el.querySelector('#resident-chips').addEventListener('click', (ev) => {
          const rm = ev.target.closest('[data-rem-res]');
          if (rm) { chosen.delete(rm.getAttribute('data-rem-res')); renderChips(); }
        });

        el.querySelector('[data-cancel]').addEventListener('click', () => close());
        el.querySelector('[data-delete]')?.addEventListener('click', async () => {
          const ok = await UI().confirm({ title: 'Delete household?', message: `“${UI().esc(h.name)}” will be removed. Visits stay but won't be linked.`, confirmText: 'Delete', danger: true });
          if (ok) { Kin.deleteHousehold(h.id); UI().toast('Household deleted'); close(); Kin.rerender(); }
        });
        el.querySelector('[data-save]').addEventListener('click', () => {
          const form = el.querySelector('#hh-form');
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const name = get('name').trim();
          if (!name) { UI().toast('Enter a name', { error: true }); return; }
          const addr = { street: get('street'), city: get('city'), state: get('state'), postalCode: get('postalCode'), country: get('country') };
          if (isNew) {
            const res = Kin.addHousehold({ name, address: addr, people: Array.from(chosen) });
            if (res.error) { UI().toast(res.error, { error: true }); return; }
            UI().toast('Household created');
          } else {
            Kin.updateHousehold(h.id, { name, address: addr, people: Array.from(chosen) });
            UI().toast('Household updated');
          }
          close();
          Kin.rerender();
        });
      }
    });
  }

  function recordVisit(h) {
    const s = Kin.state();
    const people = (h.people || []).filter((pid) => Kin.getContact(pid));
    if (!people.length) { UI().toast('Add residents first', { error: true }); return; }
    UI().sheet({
      title: 'Record visit',
      subtitle: `Visiting ${UI().esc(h.name || 'this household')}`,
      body: `
        <form class="form" id="visit-form" autocomplete="off" novalidate>
          <label class="field"><span>Date</span><input name="date" type="date" value="${Kin.todayYMD()}" required /></label>
          <label class="field"><span>Note</span><textarea name="note" rows="2" placeholder="What did you do?"></textarea></label>
          <p class="muted small">${UI().icon('info', 13)} This creates a visit event for all ${people.length} resident${people.length === 1 ? '' : 's'}.</p>
        </form>`,
      footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancel</button><button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
      onMount(el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', () => close());
        el.querySelector('[data-save]').addEventListener('click', () => {
          const form = el.querySelector('#visit-form');
          const date = form.querySelector('[name="date"]').value;
          const note = form.querySelector('[name="note"]').value || '';
          if (!date) { UI().toast('Pick a date', { error: true }); return; }
          const res = Kin.visitHousehold(h.id, date, note, people);
          if (res.error) { UI().toast(res.error, { error: true }); return; }
          UI().toast('Visit recorded for all residents');
          close();
          Kin.rerender();
        });
      }
    });
  }
})(window);