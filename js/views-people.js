/* Kin — people: list, person detail (tabs), editor, work history */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const listState = { q: '', circle: 'all', seen: 'all' };
  const personState = { tab: 'about', showHealth: false, lastId: null };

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
    return undefined;
  }

  function birthChip(c) {
    const b = Kin.nextBirthday(c.birthday);
    if (!b || b.days > 45) return '';
    return `<span class="chip ${b.days <= 14 ? 'chip-accent' : ''}">${UI().icon('cake', 14)}<span>${b.days === 0 ? 'Today' : UI().daysText(b.days)}</span></span>`;
  }

  function monthLabel(v) {
    const m = String(v || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return String(v || '');
    return `${UI().MONTHS_SHORT[Number(m[2]) - 1] || m[2]} ${m[1]}`;
  }

  /* life-event dates may be a full day, a month or just a year */
  function lifeDateText(v) {
    const s = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return UI().ymdText(s);
    const m = s.match(/^(\d{4})-(\d{2})$/);
    if (m) return `${UI().MONTHS_SHORT[Number(m[2]) - 1] || m[2]} ${m[1]}`;
    return s;
  }

  function careerYears(j) {
    const from = monthLabel(j.from);
    const to = j.current ? 'now' : monthLabel(j.to);
    if (!from && !to) return '';
    return from && to ? `${from} – ${to}` : (from || to);
  }

  function sortedCareer(c) {
    return (c.career || []).slice().sort((a, b) => {
      if (a.current !== b.current) return a.current ? -1 : 1;
      return String(b.from || '').localeCompare(String(a.from || ''));
    });
  }

  function jobRow(j) {
    const head = [j.title, j.employer].filter(Boolean).join(' · ') || 'Job';
    return `
      <button class="row row-btn" type="button" data-edit-job="${UI().esc(j.id)}">
        <span class="row-icon">${UI().icon('briefcase', 19)}</span>
        <span class="row-main">
          <span class="row-title">${UI().esc(head)}</span>
          <span class="row-sub">${UI().esc(careerYears(j) || 'No dates')}</span>
        </span>
        ${j.current ? '<span class="chip chip-accent">Current</span>' : ''}
      </button>`;
  }

  /* --------------------------------------------------------- people list */

  Kin.views.people = function (root) {
    const s = Kin.state();
    const q = listState.q;
    const circle = listState.circle || 'all';
    const counts = { all: s.contacts.length, family: 0, work: 0, friend: 0 };
    s.contacts.forEach((c) => {
      ['family', 'work', 'friend'].forEach((k) => {
        if (Kin.inCircle(c, k)) counts[k] += 1;
      });
    });

    let list = s.contacts.filter((c) => Kin.matchContact(c, q) && Kin.inCircle(c, circle));
    const seen = listState.seen || 'all';
    if (seen === 'fav') list = list.filter((c) => c.favorite);
    else if (seen === 'never') list = list.filter((c) => Kin.daysSinceSeen(c.id) == null);
    else if (seen !== 'all') {
      const within = Number(seen);
      list = list.filter((c) => { const d = Kin.daysSinceSeen(c.id); return d != null && d <= within; });
    }
    list.sort((a, b) => Kin.sortKey(a).localeCompare(Kin.sortKey(b), undefined, { sensitivity: 'base' }));

    Kin.setHeader({
      title: 'People',
      subtitle: s.contacts.length
        ? `${s.contacts.length} ${s.contacts.length === 1 ? 'person' : 'people'} · ${s.relationships.length} links`
        : 'Your family and friends',
      actions: [
        ...(s.contacts.length ? [{ icon: 'share', label: 'Share all contacts', onClick: () => Kin.share.contacts(Kin.contacts()) }] : []),
        { icon: 'plus', label: 'Add person', onClick: () => openContactForm(null) }
      ]
    });

    const personRow = (c, override) => {
      const job = Kin.currentJob(c);
      const school = c.school && c.school.name ? [c.school.name, c.school.grade].filter(Boolean).join(' · ') : '';
      let sub = override || '';
      if (!sub) {
        sub = [
          c.phones && c.phones[0] && c.phones[0].number,
          c.address && c.address.city
        ].filter(Boolean).join(' · ') || [job ? [job.title, job.employer].filter(Boolean).join(' · ') : '', school].filter(Boolean).join(' · ');
      }
      const statusChip = c.status === 'deceased'
        ? '<span class="chip chip-sm">† In memory</span>'
        : c.status === 'lost' ? '<span class="chip chip-warm chip-sm">Lost touch</span>' : '';
      return `
        <a class="row" href="#/person/${encodeURIComponent(c.id)}">
          ${UI().avatar(c, 46)}
          <span class="row-main">
            <span class="row-title">${c.favorite ? `<span class="row-star">${UI().icon('star', 14)}</span>` : ''}${UI().esc(Kin.displayName(c))}</span>
            ${sub ? `<span class="row-sub">${UI().esc(sub)}</span>` : ''}
          </span>
          ${statusChip || birthChip(c)}
        </a>`;
    };

    const rows = [];
    if (circle === 'work') {
      const groups = new Map();
      list.forEach((c) => {
        const place = (c.connection && c.connection.place) || 'No workplace set';
        if (!groups.has(place)) groups.set(place, []);
        groups.get(place).push(c);
      });
      Array.from(groups.keys()).sort((a, b) => a.localeCompare(b)).forEach((place) => {
        rows.push(`<div class="list-letter">${UI().esc(place)}</div>`);
        groups.get(place).forEach((c) => rows.push(personRow(c, connectionLine(c))));
      });
    } else {
      let letter = '';
      list.forEach((c) => {
        const initial = (Kin.sortKey(c)[0] || '#').toUpperCase();
        if (!q && initial !== letter) {
          letter = initial;
          rows.push(`<div class="list-letter">${UI().esc(initial)}</div>`);
        }
        rows.push(personRow(c));
      });
    }

    const filters = [
      ['all', 'All'],
      ['family', 'Family'],
      ['work', 'Work'],
      ['friend', 'Friends']
    ];
    const seenFilters = [
      ['all', 'Any time'],
      ['fav', '★ Favourites'],
      ['30', 'Seen · 1m'],
      ['90', 'Seen · 3m'],
      ['180', 'Seen · 6m'],
      ['365', 'Seen · 1y'],
      ['never', 'Never met']
    ];

    root.innerHTML = `
      <div class="searchbar sticky">
        ${UI().icon('search', 18)}
        <input type="search" id="people-search" placeholder="Search name, phone, job, hobby…" autocomplete="off" value="${UI().esc(q)}" />
        ${q ? `<button class="icon-btn" type="button" data-clear-search aria-label="Clear search">${UI().icon('x', 18)}</button>` : ''}
      </div>
      <div class="seg seg-scroll people-filter">
        ${filters.map(([key, label]) => `<button class="seg-btn ${circle === key ? 'active' : ''}" type="button" data-circle="${key}">${label}${counts[key] ? ` <span class="seg-count">${counts[key]}</span>` : ''}</button>`).join('')}
      </div>
      <div class="seg seg-scroll people-filter">
        ${seenFilters.map(([key, label]) => `<button class="seg-btn ${seen === key ? 'active' : ''}" type="button" data-seen="${key}">${label}</button>`).join('')}
      </div>
      ${list.length ? `<div class="list">${rows.join('')}</div>` : emptyState(q, circle)}
    `;

    root.querySelectorAll('[data-circle]').forEach((b) => b.addEventListener('click', () => {
      listState.circle = b.getAttribute('data-circle');
      Kin.rerender();
    }));
    root.querySelectorAll('[data-seen]').forEach((b) => b.addEventListener('click', () => {
      listState.seen = b.getAttribute('data-seen');
      Kin.rerender();
    }));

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
  };

  function connectionLine(c) {
    if (!c || !c.connection) return '';
    const via = c.connection.via ? Kin.getContact(c.connection.via) : null;
    return [
      Kin.connectionLabel(c.connection.kind),
      c.connection.place,
      via ? 'through ' + Kin.displayName(via) : ''
    ].filter(Boolean).join(' · ');
  }

  function emptyState(q, circle) {
    if (q) {
      return `<div class="empty">
        ${UI().icon('search', 34)}
        <h3>No one matches “${UI().esc(q)}”</h3>
        <p>Try a different name, phone number, city, job, hobby or blood group.</p>
        <button class="btn btn-ghost" type="button" data-clear-search>Clear search</button>
      </div>`;
    }
    if (circle && circle !== 'all') {
      return `<div class="empty">
        ${UI().icon('users', 34)}
        <h3>No one in this circle yet</h3>
        <p>Open a person and set “How you know them”, or add someone new.</p>
        <button class="btn btn-primary" type="button" data-add-first>${UI().icon('plus', 18)} Add a person</button>
      </div>`;
    }
    return `<div class="empty">
      ${UI().icon('people', 38)}
      <h3>Your circle starts here</h3>
      <p>Add the people you care about — phone numbers, addresses, birthdays — then link them as family or friends.</p>
      <button class="btn btn-primary" type="button" data-add-first>${UI().icon('plus', 18)} Add the first person</button>
      <button class="link-btn" type="button" data-sample>Or explore a sample family first</button>
    </div>`;
  }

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
    if (personState.lastId !== id) {
      personState.lastId = id;
      personState.tab = 'about';
      personState.showHealth = false;
    }

    const parents = Kin.parentsOf(id);
    const children = Kin.childrenOf(id);
    const partners = Kin.partnersOf(id);
    const siblings = Kin.siblingsOf(id);
    const friends = Kin.friendsOf(id);
    const birth = Kin.nextBirthday(c.birthday);
    const seenDays = Kin.daysSinceSeen(id);
    const events = Kin.eventsFor(id);
    const primaryPhone = (c.phones || []).find((p) => p.number);
    const digits = primaryPhone ? primaryPhone.number.replace(/[^\d]/g, '') : '';
    const addr = UI().addressText(c.address);
    const jobs = sortedCareer(c);
    const current = Kin.currentJob(c);
    const apps = Kin.appLinks(c);
    const appNames = apps.map((a) => a.name).join(' · ');
    const conn = c.connection || {};
    const connVia = conn.via ? Kin.getContact(conn.via) : null;
    const hasConnection = !!(conn.kind || conn.place || conn.via || conn.note);

    Kin.setHeader({
      title: Kin.displayName(c),
      subtitle: c.nickname ? `“${c.nickname}”` : '',
      back: true,
      actions: [
        { icon: 'edit', label: 'Edit', onClick: () => openContactForm(c) },
        { icon: 'share', label: 'Share contact', onClick: () => Kin.share.contact(c) },
        { icon: 'qr', label: 'QR code', onClick: () => Kin.share.contactQR(c) },
        { icon: 'link', label: 'Add link', onClick: () => chooseRelation(c) },
        { icon: 'heart', label: 'Record special thanks', onClick: () => Kin.openSpecialThanks(c) }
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

    const relGroup = (label, people, type, opts2) => `
      <div class="rel-group">
        <div class="rel-head"><span>${label}</span>
          ${opts2 && opts2.noAdd ? '' : `<button class="icon-btn sm" type="button" data-add-rel="${type}" aria-label="Add ${label.toLowerCase()}">${UI().icon('plus', 16)}</button>`}
        </div>
        <div class="chips">
          ${people.length ? people.map((p) => `
            <a class="chip chip-person" href="#/person/${encodeURIComponent(p.id)}">
              ${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>
            </a>`).join('') : `<span class="chips-empty">None yet</span>`}
        </div>
      </div>`;

    const friendChips = friends.length ? friends.map((p) => `
      <a class="chip chip-person chip-friend" href="#/person/${encodeURIComponent(p.id)}">
        ${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>
      </a>`).join('') : '<span class="chips-empty">No friendships linked</span>';

    const life = (c.lifeEvents || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const lifeRows = life.length ? life.map((le) => {
      const kind = Kin.LIFE_EVENT_KINDS.find((k) => k.value === le.kind) || { label: 'Life event', icon: 'sparkle' };
      const who = (le.people || []).map((pid) => { const p = Kin.getContact(pid); return p ? Kin.displayName(p) : ''; }).filter(Boolean);
      const sub = [le.date ? lifeDateText(le.date) : '', who.length ? 'with ' + who.join(', ') : ''].filter(Boolean).join(' · ');
      return `
        <button class="row row-btn" type="button" data-edit-life="${UI().esc(le.id)}">
          <span class="row-icon">${UI().icon(kind.icon, 19)}</span>
          <span class="row-main">
            <span class="row-title">${UI().esc(le.title || kind.label)}</span>
            ${sub ? `<span class="row-sub">${UI().esc(sub)}</span>` : ''}
          </span>
          ${UI().icon('chevron', 16)}
        </button>`;
    }).join('') : `<p class="muted small pad">Marriage, exams passed, operations, projects you built together — the big days worth keeping.</p>`;

    const aboutPanel = `
      <section class="card">
        <h3 class="card-title">Reach them</h3>
        ${phoneLinks}
        ${emailLinks}
        ${apps.length ? `<button class="row row-btn" type="button" data-apps>
          <span class="row-icon">${UI().icon('send', 20)}</span>
          <span class="row-main"><span class="row-title">Call or message</span><span class="row-sub">${UI().esc(appNames)}</span></span>
          <span class="row-cta">Apps</span>
        </button>` : ''}
        ${addr ? `<a class="row row-link" href="https://maps.google.com/?q=${encodeURIComponent(addr)}" target="_blank" rel="noopener">
          <span class="row-icon">${UI().icon('pin', 20)}</span>
          <span class="row-main"><span class="row-title">${UI().esc(addr)}</span><span class="row-sub">Open in maps</span></span>
        </a>` : ''}
        ${!phoneLinks && !emailLinks && !addr ? `<p class="muted small pad">No phone, email or address yet. <button class="link-btn" type="button" data-edit>Add details</button></p>` : ''}
      </section>

      ${(c.gender || c.bloodGroup || (c.hobbies && c.hobbies.length)) ? `<section class="card">
        <h3 class="card-title">${UI().icon('star', 15)} Details</h3>
        ${c.gender ? `<div class="kv"><span>Gender</span><span>${UI().esc(Kin.genderLabel(c.gender))}</span></div>` : ''}
        ${c.bloodGroup ? `<div class="kv"><span>Blood group</span><span><span class="chip chip-warm">${UI().esc(c.bloodGroup)}</span></span></div>` : ''}
        ${(c.hobbies && c.hobbies.length) ? `<div class="chip-line"><span class="chip-label">Hobbies</span>${c.hobbies.map((x) => `<span class="chip chip-hobby">${UI().esc(x)}</span>`).join('')}</div>` : ''}
      </section>` : ''}

      <section class="card">
        <h3 class="card-title">${UI().icon('pulse', 15)} Status</h3>
        <div class="seg seg-inline status-seg">
          ${Kin.CONTACT_STATUSES.map((o) => `<button class="seg-btn ${(c.status || 'alive') === o.value ? 'active' : ''}" type="button" data-status="${o.value}">${o.label}</button>`).join('')}
        </div>
        ${c.status && c.status !== 'alive' ? `
          <label class="field" style="margin-top:10px"><span>${c.status === 'deceased' ? 'Date of passing' : 'Since / last heard'}</span>
            <input type="text" data-status-date value="${UI().esc(c.statusDate || '')}" placeholder="YYYY-MM-DD, YYYY-MM or YYYY" /></label>
          <label class="field"><span>Note</span>
            <input type="text" data-status-note value="${UI().esc(c.statusNote || '')}" placeholder="e.g. moved abroad, in hospital, resting" /></label>` : ''}
        <p class="privacy-note">${UI().icon('info', 13)} “Lost touch” is for people you have not been able to reach for a long time.</p>
      </section>

      ${hasConnection ? `<section class="card">
        <h3 class="card-title">${UI().icon('briefcase', 15)} How you know them</h3>
        ${conn.kind ? `<div class="kv"><span>Connection</span><span>${UI().esc(Kin.connectionLabel(conn.kind))}</span></div>` : ''}
        ${conn.place ? `<div class="kv"><span>${conn.kind === 'work' ? 'Workplace' : 'Place'}</span><span>${UI().esc(conn.place)}</span></div>` : ''}
        ${connVia ? `<div class="kv"><span>Through</span><span><a class="link-inline" href="#/person/${encodeURIComponent(connVia.id)}">${UI().esc(Kin.displayName(connVia))}</a></span></div>` : ''}
        ${conn.note ? `<p class="muted small pad" style="padding-top:8px">${UI().esc(conn.note)}</p>` : ''}
      </section>` : ''}

      ${Kin.ledger.ledgerCard(c)}

      <section class="card">
        <div class="section-head"><h3>Work</h3><button class="link-btn" type="button" data-add-job>Add a job</button></div>
        ${jobs.length ? jobs.map(jobRow).join('') : `<p class="muted small pad">No job history recorded yet.</p>`}
      </section>

      <section class="card">
        <div class="section-head"><h3>${UI().icon('sparkle', 15)} Life events</h3><button class="link-btn" type="button" data-add-life>Add</button></div>
        ${lifeRows}
      </section>

      ${(c.school && (c.school.name || c.school.grade || c.school.class)) ? `<section class="card">
        <h3 class="card-title">School</h3>
        <div class="kv"><span>School</span><span>${UI().esc(c.school.name || '—')}</span></div>
        ${c.school.grade ? `<div class="kv"><span>Class year</span><span>${UI().esc(c.school.grade)}</span></div>` : ''}
        ${c.school.class ? `<div class="kv"><span>Class / section</span><span>${UI().esc(c.school.class)}</span></div>` : ''}
        ${c.school.note ? `<p class="muted small pad" style="padding-top:8px">${UI().esc(c.school.note)}</p>` : ''}
      </section>` : ''}

      ${(c.abilities && c.abilities.length) ? `<section class="card">
        <h3 class="card-title">${UI().icon('sparkle', 15)} Good at</h3>
        <div class="chips" style="padding:0 16px 14px">${c.abilities.map((a) => `<span class="chip chip-ability">${UI().esc(a)}</span>`).join('')}</div>
      </section>` : ''}

      ${(c.health && (c.health.conditions.length || c.health.allergies.length || c.health.notes)) ? `
        <section class="card">
          <div class="section-head"><h3>${UI().icon('pulse', 15)} Health</h3>
            <button class="link-btn" type="button" data-toggle-health>${personState.showHealth ? 'Hide' : 'Show'}</button></div>
          ${personState.showHealth ? `
            <div class="pad">
              ${c.health.conditions.length ? `<div class="chip-line"><span class="chip-label">Conditions</span>${c.health.conditions.map((x) => `<span class="chip">${UI().esc(x)}</span>`).join('')}</div>` : ''}
              ${c.health.allergies.length ? `<div class="chip-line"><span class="chip-label">Allergies</span>${c.health.allergies.map((x) => `<span class="chip chip-warm">${UI().esc(x)}</span>`).join('')}</div>` : ''}
              ${c.health.notes ? `<p class="muted small" style="margin-top:6px">${UI().esc(c.health.notes)}</p>` : ''}
              <p class="privacy-note">${UI().icon('info', 13)} Only on this device. Hidden by default.</p>
            </div>`
            : `<p class="muted small pad">Health details are hidden. Tap Show to reveal.</p>`}
        </section>` : ''}

      ${c.notes ? `<section class="card"><h3 class="card-title">Notes</h3><p class="notes">${UI().esc(c.notes)}</p></section>` : ''}
    `;

    const familyPanel = `
      <section class="card">
        <h3 class="card-title">Family</h3>
        ${relGroup('Parents', parents, 'parent')}
        ${relGroup('Partners', partners, 'partner')}
        ${relGroup('Siblings', siblings, 'sibling')}
        ${relGroup('Children', children, 'child')}
        <button class="link-btn block" type="button" data-see-tree>See ${UI().esc(c.first || 'them')} in the family tree →</button>
      </section>

      <section class="card">
        <div class="section-head"><h3>Friends</h3><button class="link-btn" type="button" data-add-rel="friend">Add a friend</button></div>
        <div class="chips" style="padding:0 16px 14px">${friendChips}</div>
      </section>
    `;

    const historyPanel = `
      <div class="log-row">
        <button class="log-btn" type="button" data-log="call">${UI().icon('call', 20)}<span>Call</span></button>
        <button class="log-btn" type="button" data-log="message">${UI().icon('chat', 20)}<span>Message</span></button>
        <button class="log-btn" type="button" data-log="social">${UI().icon('at', 20)}<span>Social</span></button>
        <button class="log-btn" type="button" data-visit>${UI().icon('home', 20)}<span>Visit</span></button>
      </div>
      ${events.length ? monthTimeline(events) : `<div class="empty compact">${UI().icon('clock', 28)}<h3>No history yet</h3><p>Calls, messages, visits and trips will appear here.</p></div>`}
    `;

    const panel = personState.tab === 'family' ? familyPanel : personState.tab === 'history' ? historyPanel : aboutPanel;

    root.innerHTML = `
      <div class="hero">
        ${UI().avatar(c, 84)}
        <div class="hero-text">
          <h2>${UI().esc(Kin.displayName(c))}</h2>
          ${c.nickname ? `<p class="muted">“${UI().esc(c.nickname)}”</p>` : ''}
          ${current ? `<p class="muted small hero-role">${UI().esc([current.title, current.employer].filter(Boolean).join(' · '))}</p>`
            : (c.school && c.school.name ? `<p class="muted small hero-role">${UI().esc([c.school.name, c.school.grade, c.school.class].filter(Boolean).join(' · '))}</p>` : '')}
          <div class="chips">
            ${c.birthday ? `<span class="chip chip-accent">${UI().icon('cake', 14)}<span>${UI().esc(UI().birthdayText(c.birthday))}${birth ? ` · ${birth.age != null ? `turns ${birth.age} ` : ''}${UI().daysText(birth.days)}` : ''}</span></span>` : ''}
            <span class="chip ${seenDays === null || seenDays > 120 ? 'chip-warm' : ''}">${UI().icon('clock', 14)}<span>${seenDays === null ? 'No contact yet' : 'In touch ' + UI().relDays(seenDays)}</span></span>
            ${c.status === 'deceased' ? `<span class="chip">${UI().icon('star', 14)}<span>† In memory${c.statusDate ? ' · ' + UI().esc(lifeDateText(c.statusDate)) : ''}</span></span>`
              : c.status === 'lost' ? `<span class="chip chip-warm">${UI().icon('clock', 14)}<span>Lost touch${c.statusDate ? ' · since ' + UI().esc(lifeDateText(c.statusDate)) : ''}</span></span>` : ''}
            ${(c.tags || []).map((t) => `<span class="chip">${UI().esc(t)}</span>`).join('')}
          </div>
        </div>
      </div>

      <div class="action-row">
        ${primaryPhone ? `<a class="action-btn" href="tel:${UI().esc(primaryPhone.number.replace(/[^\d+]/g, ''))}">${UI().icon('phone', 20)}<span>Call</span></a>` : ''}
        ${primaryPhone ? `<a class="action-btn" href="sms:${UI().esc(primaryPhone.number.replace(/[^\d+]/g, ''))}">${UI().icon('chat', 20)}<span>Message</span></a>` : ''}
        ${apps.length ? `<button class="action-btn" type="button" data-apps>${UI().icon('send', 20)}<span>Apps</span></button>` : ''}
        <button class="action-btn" type="button" data-log="call">${UI().icon('clock', 20)}<span>Log</span></button>
        <button class="action-btn ${c.favorite ? 'action-btn-accent' : ''}" type="button" data-fav>${UI().icon('star', 20)}<span>${c.favorite ? 'Favourited' : 'Favourite'}</span></button>
        <button class="action-btn action-btn-accent" type="button" data-visit>${UI().icon('home', 20)}<span>Visit</span></button>
        ${addr ? `<a class="action-btn" href="https://maps.google.com/?q=${encodeURIComponent(addr)}" target="_blank" rel="noopener">${UI().icon('pin', 20)}<span>Map</span></a>` : ''}
      </div>

      <div class="seg person-tabs">
        <button class="seg-btn ${personState.tab === 'about' ? 'active' : ''}" type="button" data-tab="about">About</button>
        <button class="seg-btn ${personState.tab === 'family' ? 'active' : ''}" type="button" data-tab="family">Family</button>
        <button class="seg-btn ${personState.tab === 'history' ? 'active' : ''}" type="button" data-tab="history">History</button>
      </div>

      <div class="person-panel">${panel}</div>

      <div class="danger-zone">
        <button class="btn btn-ghost btn-danger-text" type="button" data-delete>${UI().icon('trash', 18)} Delete person</button>
      </div>
    `;

    /* --- bindings --- */
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      personState.tab = b.getAttribute('data-tab');
      Kin.rerender();
    }));

    root.querySelectorAll('[data-add-rel]').forEach((btn) => {
      btn.addEventListener('click', () => addRelationFlow(c, btn.getAttribute('data-add-rel')));
    });
    root.querySelectorAll('[data-del-rel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await UI().confirm({ title: 'Remove this link?', message: 'The people stay in your contacts — only the connection is removed.', confirmText: 'Remove link', danger: true });
        if (ok) Kin.removeRelationship(btn.getAttribute('data-del-rel'));
      });
    });
    root.querySelectorAll('[data-log]').forEach((b) => b.addEventListener('click', () => {
      Kin.moments.openLog(c, b.getAttribute('data-log'));
    }));
    root.querySelectorAll('[data-visit]').forEach((b) => b.addEventListener('click', () => Kin.moments.logVisit(c)));
    root.querySelectorAll('[data-apps]').forEach((b) => b.addEventListener('click', () => openApps(c)));
    root.querySelectorAll('[data-add-job]').forEach((b) => b.addEventListener('click', () => openJobForm(c, null)));
    root.querySelectorAll('[data-edit-job]').forEach((b) => b.addEventListener('click', () => {
      const job = (c.career || []).find((j) => j.id === b.getAttribute('data-edit-job'));
      if (job) openJobForm(c, job);
    }));
    const healthBtn = root.querySelector('[data-toggle-health]');
    if (healthBtn) healthBtn.addEventListener('click', () => { personState.showHealth = !personState.showHealth; Kin.rerender(); });

    const del = root.querySelector('[data-delete]');
    if (del) del.addEventListener('click', async () => {
      const ok = await UI().confirm({ title: `Delete ${Kin.displayName(c)}?`, message: 'This removes the person, their links and history from this device. It cannot be undone.', confirmText: 'Delete', danger: true });
      if (ok) { Kin.deleteContact(c.id); location.hash = '#/people'; }
    });
    const editBtn = root.querySelector('[data-edit]');
    if (editBtn) editBtn.addEventListener('click', () => openContactForm(c));
    root.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', () => {
      const next = !c.favorite;
      Kin.updateContact(c.id, { favorite: next });
      UI().toast(next ? 'Added to favourites' : 'Removed from favourites');
    }));
    root.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
      const v = b.getAttribute('data-status');
      Kin.updateContact(c.id, v === 'alive' ? { status: v, statusDate: '', statusNote: '' } : { status: v });
    }));
    const statusDate = root.querySelector('[data-status-date]');
    if (statusDate) statusDate.addEventListener('change', () => Kin.updateContact(c.id, { statusDate: statusDate.value.trim() }));
    const statusNote = root.querySelector('[data-status-note]');
    if (statusNote) statusNote.addEventListener('change', () => Kin.updateContact(c.id, { statusNote: statusNote.value.trim() }));
    const addLife = root.querySelector('[data-add-life]');
    if (addLife) addLife.addEventListener('click', () => openLifeForm(c, null));
    root.querySelectorAll('[data-edit-life]').forEach((b) => b.addEventListener('click', () => {
      const le = (c.lifeEvents || []).find((x) => x.id === b.getAttribute('data-edit-life'));
      if (le) openLifeForm(c, le);
    }));
    Kin.ledger.bindLedger(root, c);
    const treeBtn = root.querySelector('[data-see-tree]');
    if (treeBtn) treeBtn.addEventListener('click', () => {
      Kin.treeFocus = c.id;
      location.hash = '#/tree';
    });
    if (personState.tab === 'history') {
      root.querySelectorAll('.moment-row').forEach((row) => {
        // rows are links; nothing to bind
      });
    }
  };

  function monthTimeline(events) {
    const groups = new Map();
    events.forEach((e) => {
      const d = Kin.parseYMD(e.date);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!groups.has(key)) groups.set(key, { d, items: [] });
      groups.get(key).items.push(e);
    });
    return Array.from(groups.values()).map((g) => `
      <div class="list-letter">${UI().MONTHS[g.d.getMonth()]} ${g.d.getFullYear()}</div>
      <div class="list">${g.items.map((e) => Kin.moments.momentRow(e)).join('')}</div>`).join('');
  }

  /* ---------------------------------------------------------- relations */

  async function addRelationFlow(c, kind) {
    const map = {
      parent: { label: 'Who is a parent?', make: (p) => ['parent', p, c.id] },
      child: { label: 'Who is the child?', make: (p) => ['parent', c.id, p] },
      partner: { label: 'Who is the partner?', make: (p) => ['partner', c.id, p] },
      sibling: { label: 'Who is the sibling?', make: (p) => ['sibling', c.id, p] },
      friend: { label: 'Who is a friend?', make: (p) => ['friend', c.id, p] }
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
    else UI().toast(kind === 'friend' ? 'Friendship added' : 'Family link added');
  }

  async function chooseRelation(c) {
    UI().sheet({
      title: 'Add a link',
      subtitle: `Link someone to ${Kin.displayName(c)}`,
      body: `
        <div class="choice-list">
          ${[['parent', 'tree', 'Parent', `Someone who is ${c.first || 'their'}'s parent`],
             ['partner', 'heart', 'Partner', 'Spouse or partner'],
             ['sibling', 'people', 'Sibling', 'Brother or sister'],
             ['child', 'people', 'Child', 'Son or daughter'],
             ['friend', 'sparkle', 'Friend', 'A friendship, not family']].map(([kind, icon, label, sub]) => `
            <button class="row row-btn" type="button" data-kind="${kind}">
              <span class="row-icon">${UI().icon(icon, 20)}</span>
              <span class="row-main"><span class="row-title">${label}</span><span class="row-sub">${UI().esc(sub)}</span></span>
            </button>`).join('')}
        </div>`,
      onMount(el, close) {
        el.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
          const kind = b.getAttribute('data-kind');
          close();
          addRelationFlow(c, kind);
        }));
      }
    });
  }

  /* --------------------------------------------------------------- jobs */

  function openJobForm(contact, job) {
    const isNew = !job;
    const j = job || { title: '', employer: '', from: '', to: '', current: false };
    UI().sheet({
      title: isNew ? 'Add a job' : 'Edit job',
      subtitle: Kin.displayName(contact),
      body: `
        <form class="form" id="job-form" autocomplete="off">
          <label class="field"><span>Job title</span><input name="title" type="text" value="${UI().esc(j.title)}" placeholder="e.g. Nurse, Teacher, Driver" /></label>
          <label class="field"><span>Employer</span><input name="employer" type="text" value="${UI().esc(j.employer)}" placeholder="e.g. City Hospital" /></label>
          <div class="field-grid">
            <label class="field"><span>From</span><input name="from" type="month" value="${UI().esc(j.from)}" /></label>
            <label class="field"><span>To</span><input name="to" type="month" value="${UI().esc(j.to)}" ${j.current ? 'disabled' : ''} /></label>
          </div>
          <label class="switch-row">
            <input type="checkbox" name="current" ${j.current ? 'checked' : ''} />
            <span>This is their current job</span>
          </label>
        </form>`,
      footer: `${!isNew ? `<button class="btn btn-ghost btn-danger-text" type="button" data-remove>Delete</button>` : ''}
               <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
      onMount(el, close) {
        const form = el.querySelector('#job-form');
        const to = form.querySelector('[name="to"]');
        form.querySelector('[name="current"]').addEventListener('change', (e) => {
          to.disabled = e.target.checked;
          if (e.target.checked) to.value = '';
        });
        el.querySelector('[data-save]').addEventListener('click', () => {
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const entry = {
            id: j.id || Kin.uid('j'),
            title: get('title').trim(),
            employer: get('employer').trim(),
            from: get('from'),
            to: form.querySelector('[name="current"]').checked ? '' : get('to'),
            current: form.querySelector('[name="current"]').checked
          };
          if (!entry.title && !entry.employer) { UI().toast('Add a job title or employer', { error: true }); return; }
          let career = (contact.career || []).slice();
          if (entry.current) career = career.map((x) => ({ ...x, current: false }));
          if (isNew) career.push(entry);
          else career = career.map((x) => x.id === entry.id ? entry : x);
          Kin.updateContact(contact.id, { career });
          close();
          UI().toast(isNew ? 'Job added' : 'Job updated');
        });
        const rm = el.querySelector('[data-remove]');
        if (rm) rm.addEventListener('click', () => {
          Kin.updateContact(contact.id, { career: (contact.career || []).filter((x) => x.id !== j.id) });
          close();
          UI().toast('Job removed');
        });
      }
    });
  }

  /* --------------------------------------------------------- life events */

  function openLifeForm(contact, le) {
    const isNew = !le;
    const x = le || { kind: 'other', title: '', date: '', note: '', people: [] };
    const chosen = new Set((x.people || []).filter((p) => p !== contact.id));
    let settled = false;

    UI().sheet({
      title: isNew ? 'Add a life event' : 'Edit life event',
      subtitle: Kin.displayName(contact),
      body: `
        <form class="form" id="life-form" autocomplete="off" novalidate>
          <label class="field"><span>Kind</span>
            <select name="kind">
              ${Kin.LIFE_EVENT_KINDS.map((k) => `<option value="${k.value}" ${x.kind === k.value ? 'selected' : ''}>${k.label}</option>`).join('')}
            </select></label>
          <label class="field"><span>What happened</span>
            <input name="title" type="text" value="${UI().esc(x.title || '')}" placeholder="e.g. Passed the bar exam, Knee operation, Our first house" /></label>
          <label class="field"><span>Date</span>
            <input name="date" type="text" value="${UI().esc(x.date || '')}" placeholder="YYYY-MM-DD, YYYY-MM or YYYY" />
            <small class="hint">A full date, a month or just the year — whatever you remember.</small></label>
          <div class="field-group">
            <span class="field-label">Shared with</span>
            <div id="life-people-chips" class="chips"></div>
            <button class="link-btn" type="button" data-pick-people>${UI().icon('plus', 14)} Add people</button>
            <small class="hint">Who made this day together — projects, weddings, trips.</small>
          </div>
          <label class="field"><span>Note</span>
            <textarea name="note" rows="2" placeholder="Anything worth remembering about it">${UI().esc(x.note || '')}</textarea></label>
        </form>`,
      footer: `${!isNew ? `<button class="btn btn-ghost btn-danger-text" type="button" data-remove>Delete</button>` : ''}
               <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
      onMount(el, close) {
        const form = el.querySelector('#life-form');
        const chips = el.querySelector('#life-people-chips');
        const renderChips = () => {
          chips.innerHTML = chosen.size
            ? Array.from(chosen).map((pid) => {
              const p = Kin.getContact(pid);
              if (!p) return '';
              return `<span class="chip chip-person">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>
                <button class="icon-btn sm" type="button" data-rem-person="${UI().esc(pid)}" aria-label="Remove ${UI().esc(Kin.displayName(p))}">${UI().icon('x', 14)}</button></span>`;
            }).join('')
            : '<span class="chips-empty">Just them — or add who shared it</span>';
        };
        renderChips();
        chips.addEventListener('click', (ev) => {
          const rm = ev.target.closest('[data-rem-person]');
          if (rm) { chosen.delete(rm.getAttribute('data-rem-person')); renderChips(); }
        });
        el.querySelector('[data-pick-people]').addEventListener('click', async () => {
          const picked = await UI().multiPicker({
            title: 'Shared with',
            subtitle: `Who was part of this day with ${contact.first || 'them'}?`,
            selected: Array.from(chosen)
          });
          if (!picked) return;
          chosen.clear();
          picked.forEach((id) => { if (id !== '__new__' && id !== contact.id && Kin.getContact(id)) chosen.add(id); });
          renderChips();
        });
        el.querySelector('[data-save]').addEventListener('click', () => {
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const title = get('title').trim();
          const date = get('date').trim();
          if (!title) { UI().toast('Say what happened', { error: true }); form.querySelector('[name="title"]').focus(); return; }
          if (date && !/^(\d{4}|\d{4}-\d{2}|\d{4}-\d{2}-\d{2})$/.test(date)) {
            UI().toast('Use YYYY-MM-DD, YYYY-MM or YYYY for the date', { error: true });
            form.querySelector('[name="date"]').focus();
            return;
          }
          const entry = {
            id: x.id || Kin.uid('le'),
            kind: get('kind'), title, date,
            note: get('note').trim(),
            people: Array.from(chosen)
          };
          if (isNew) Kin.addLifeEvent(contact.id, entry);
          else Kin.updateLifeEvent(contact.id, entry.id, entry);
          settled = true;
          close();
          UI().toast(isNew ? 'Life event added' : 'Life event updated');
        });
        const rm = el.querySelector('[data-remove]');
        if (rm) rm.addEventListener('click', () => {
          Kin.deleteLifeEvent(contact.id, x.id);
          settled = true;
          close();
          UI().toast('Life event removed');
        });
      },
      onClose() { if (!settled) { /* nothing async to settle */ } }
    });
  }

  /* --------------------------------------------------------- person form */

  /* ------------------------------------------------------- apps & handles */

  function openApps(contact) {
    const apps = Kin.appLinks(contact);
    if (!apps.length) {
      UI().toast('Add a phone number or an app handle first', { error: true });
      return;
    }
    const isHttp = (url) => /^https?:/i.test(url);
    const action = (url, label, hint, primary) => url ? `
      <a class="app-btn ${primary ? 'app-btn-call' : ''}" href="${UI().esc(url)}" ${isHttp(url) ? 'target="_blank" rel="noopener"' : ''} ${hint ? `data-hint="${UI().esc(hint)}"` : ''}>${label}</a>` : '';
    const rows = apps.map((a) => `
      <div class="app-row">
        <span class="app-badge" style="background:${a.color}">${UI().esc(a.initial)}</span>
        <span class="app-main">
          <span class="app-name">${UI().esc(a.name)}</span>
          <span class="app-account">${UI().esc(a.account || '')}</span>
        </span>
        <span class="app-actions">
          ${action(a.message, 'Message')}
          ${action(a.call, 'Call', a.callHint, true)}
        </span>
      </div>`).join('');

    UI().sheet({
      title: 'Call or message',
      subtitle: Kin.displayName(contact),
      body: `
        <div class="app-list">${rows}</div>
        <p class="privacy-note">${UI().icon('info', 13)} Viber opens the keypad ready to call. Telegram, Messenger, WhatsApp and Signal open the chat, where the call button is one tap away.</p>`,
      onMount(el) {
        el.querySelectorAll('[data-hint]').forEach((link) => {
          link.addEventListener('click', () => {
            const hint = link.getAttribute('data-hint');
            if (hint) setTimeout(() => UI().toast(hint), 350);
          });
        });
      }
    });
  }

  function openContactForm(contact, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const isNew = !contact;
      const c = contact || {};
      const phones = (c.phones && c.phones.length ? c.phones : [{ label: 'mobile', number: '' }])
        .map((p) => ({ label: p.label || 'mobile', number: p.number || '' }));
      const school = c.school || { name: '', grade: '', class: '', note: '' };
      const health = c.health || { conditions: [], allergies: [], notes: '' };
      const handles = Object.assign({ viber: '', telegram: '', messenger: '', signal: '', instagram: '' }, c.handles || {});
      const connection = Object.assign({ kind: '', place: '', via: '', note: '' }, c.connection || {});
      const others = Kin.contacts()
        .filter((x) => x.id !== c.id)
        .sort((a, b) => Kin.displayName(a).localeCompare(Kin.displayName(b), undefined, { sensitivity: 'base' }));
      let photo = c.photo || '';
      let settled = false;

      const phoneRow = (p) => `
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

          <div class="field-grid">
            <label class="field"><span>Gender</span>
              <select name="gender">
                <option value="">Not recorded</option>
                ${Kin.GENDER_OPTIONS.map((o) => `<option value="${o.value}" ${c.gender === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Blood group</span>
              <select name="blood-group">
                <option value="">Not recorded</option>
                ${Kin.BLOOD_GROUPS.map((b) => `<option value="${b}" ${c.bloodGroup === b ? 'selected' : ''}>${b}</option>`).join('')}
              </select>
            </label>
          </div>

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

          <label class="field"><span>Good at / strengths</span><input name="abilities" type="text" value="${UI().esc((c.abilities || []).join(', '))}" placeholder="cooking, patient, speaks Spanish" />
            <small class="hint">Positive things worth remembering about this person.</small></label>

          <label class="field"><span>Hobbies & interests</span><input name="hobbies" type="text" value="${UI().esc((c.hobbies || []).join(', '))}" placeholder="gardening, chess, hiking" />
            <small class="hint">Separate with commas.</small></label>

          <details class="form-more" ${(connection.kind || connection.place || connection.via) ? 'open' : ''}>
            <summary>${UI().icon('briefcase', 16)} How you know them <span class="muted small">(work, school, someone's job)</span></summary>
            <div class="field-grid">
              <label class="field"><span>Connection</span>
                <select name="connection-kind">
                  <option value="">Not recorded</option>
                  ${Kin.CONNECTION_OPTIONS.map((o) => `<option value="${o.value}" ${connection.kind === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
                </select>
              </label>
              <label class="field"><span>Workplace / place</span><input name="connection-place" type="text" value="${UI().esc(connection.place)}" placeholder="e.g. Estudio Sur, IES Triana" /></label>
            </div>
            <label class="field"><span>Through</span>
              <select name="connection-via">
                <option value="">No one in particular</option>
                ${others.map((x) => `<option value="${UI().esc(x.id)}" ${connection.via === x.id ? 'selected' : ''}>${UI().esc(Kin.displayName(x))}</option>`).join('')}
              </select>
              <small class="hint">Use this for a colleague from someone else's job, or a friend you met through a relative.</small>
            </label>
            <label class="field"><span>Note</span><input name="connection-note" type="text" value="${UI().esc(connection.note)}" placeholder="e.g. colleague from my old studio" /></label>
          </details>

          <details class="form-more" ${(handles.viber || handles.telegram || handles.messenger || handles.signal || handles.instagram) ? 'open' : ''}>
            <summary>${UI().icon('send', 16)} Apps & handles <span class="muted small">(Viber, Telegram, Messenger…)</span></summary>
            <div class="field-grid">
              <label class="field"><span>Viber</span><input name="h-viber" type="tel" inputmode="tel" value="${UI().esc(handles.viber)}" placeholder="Phone, or blank for main number" /></label>
              <label class="field"><span>Telegram</span><input name="h-telegram" type="text" value="${UI().esc(handles.telegram)}" placeholder="@username" autocapitalize="none" /></label>
            </div>
            <div class="field-grid">
              <label class="field"><span>Messenger</span><input name="h-messenger" type="text" value="${UI().esc(handles.messenger)}" placeholder="username" autocapitalize="none" /></label>
              <label class="field"><span>Signal</span><input name="h-signal" type="tel" inputmode="tel" value="${UI().esc(handles.signal)}" placeholder="Phone, or blank for main number" /></label>
            </div>
            <label class="field"><span>Instagram</span><input name="h-instagram" type="text" value="${UI().esc(handles.instagram)}" placeholder="@username" autocapitalize="none" /></label>
            <small class="hint">Viber calls open directly. Telegram and Messenger open the chat; their call button is one tap away. Phone numbers are used when a handle is blank.</small>
          </details>

          <details class="form-more" ${(school.name || school.grade) ? 'open' : ''}>
            <summary>${UI().icon('school', 16)} School <span class="muted small">(children)</span></summary>
            <div class="field-grid">
              <label class="field"><span>School name</span><input name="school-name" type="text" value="${UI().esc(school.name)}" placeholder="e.g. Riverside Primary" /></label>
              <label class="field"><span>Class year / grade</span><input name="school-grade" type="text" value="${UI().esc(school.grade)}" placeholder="e.g. Grade 4" /></label>
            </div>
            <label class="field"><span>Class / section</span><input name="school-class" type="text" value="${UI().esc(school.class)}" placeholder="e.g. 4B" /></label>
          </details>

          <details class="form-more">
            <summary>${UI().icon('pulse', 16)} Health <span class="muted small">(optional, stays on this device)</span></summary>
            <label class="field"><span>Conditions</span><input name="health-conditions" type="text" value="${UI().esc((health.conditions || []).join(', '))}" placeholder="diabetes, asthma" /></label>
            <label class="field"><span>Allergies</span><input name="health-allergies" type="text" value="${UI().esc((health.allergies || []).join(', '))}" placeholder="peanuts, penicillin" /></label>
            <label class="field"><span>Notes</span><textarea name="health-notes" rows="2" placeholder="Medication, emergency contact, anything useful in an emergency">${UI().esc(health.notes || '')}</textarea></label>
            <p class="privacy-note">${UI().icon('info', 13)} Hidden by default on the person page.</p>
          </details>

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
              el.querySelector('#photo-btn').innerHTML = `${UI().icon('camera', 16)} Change photo`;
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
            wrap.innerHTML = phoneRow({ label: 'mobile', number: '' });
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
              gender: get('gender'),
              bloodGroup: get('blood-group'),
              hobbies: get('hobbies').split(',').map((t) => t.trim()).filter(Boolean),
              handles: {
                viber: get('h-viber').trim(),
                telegram: get('h-telegram').trim(),
                messenger: get('h-messenger').trim(),
                signal: get('h-signal').trim(),
                instagram: get('h-instagram').trim()
              },
              connection: {
                kind: get('connection-kind'),
                place: get('connection-place').trim(),
                via: get('connection-via'),
                note: get('connection-note').trim()
              },
              tags: get('tags').split(',').map((t) => t.trim()).filter(Boolean),
              abilities: get('abilities').split(',').map((t) => t.trim()).filter(Boolean),
              school: {
                name: get('school-name').trim(),
                grade: get('school-grade').trim(),
                class: get('school-class').trim(),
                note: (c.school && c.school.note) || ''
              },
              health: {
                conditions: get('health-conditions').split(',').map((t) => t.trim()).filter(Boolean),
                allergies: get('health-allergies').split(',').map((t) => t.trim()).filter(Boolean),
                notes: get('health-notes').trim()
              },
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
  Kin.openApps = openApps;
  Kin.views.personForm = openContactForm;

  /* ----------------------------------------------------- special thanks */
  function openSpecialThanks(person) {
    return new Promise((resolve) => {
      let settled = false;
      const kinds = Kin.THANK_KINDS.map((k) => `<option value="${UI().esc(k.value)}">${UI().esc(k.label)}</option>`).join('');
      const dirs = `<option value="from_me">I gave them</option><option value="from_them">They gave me</option>`;
      UI().sheet({
        title: 'Record special thanks',
        subtitle: Kin.displayName(person),
        body: `
          <form class="form" id="thanks-form" autocomplete="off" novalidate>
            <label class="field"><span>Kind</span>
              <select name="kind">${kinds}</select></label>
            <label class="field"><span>Direction</span>
              <select name="direction">${dirs}</select></label>
            <label class="field"><span>Title</span>
              <input name="title" type="text" placeholder="e.g. Helped with rent, took care of me" /></label>
            <div class="field-grid">
              <label class="field"><span>Date</span><input name="date" type="date" value="${Kin.todayYMD()}" /></label>
            </div>
            <label class="field"><span>Note</span>
              <textarea name="note" rows="2" placeholder="What happened?"></textarea></label>
            <p class="privacy-note">${UI().icon('info', 13)} Thanks are recorded for the story — they don't create any debt.</p>
          </form>`,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
        onMount(el, close) {
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#thanks-form');
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            const dir = form.querySelector('[name="direction"]') ? form.querySelector('[name="direction"]').value : 'from_them';
            const res = Kin.addThank({ personId: person.id, kind: get('kind'), title: get('title'), date: get('date'), note: get('note') }, dir);
            if (res.error) { UI().toast(res.error, { error: true }); return; }
            settled = true;
            close();
            UI().toast('Special thanks recorded');
            resolve(res.thank);
          });
        },
        onClose() { if (!settled) resolve(null); }
      });
    });
  }

  Kin.openSpecialThanks = openSpecialThanks;
})(window);
