/* Kin — home dashboard */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  function greetingWord() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function bdaySub(birth) {
    const year = birth.age != null ? ` · turns ${birth.age}` : '';
    return `${UI().MONTHS[birth.date.getMonth()]} ${birth.date.getDate()}${year}`;
  }

  Kin.views.home = function (root) {
    const s = Kin.state();
    const dateLine = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

    if (!s.contacts.length) {
      Kin.setHeader({
        title: 'Kin',
        subtitle: 'Your family, kept close',
        actions: [{ icon: 'gear', label: 'Settings', onClick: () => { location.hash = '#/settings'; } }]
      });
      root.innerHTML = `
        <div class="welcome">
          <div class="welcome-mark">${UI().icon('tree', 40)}</div>
          <h2>Everyone you care about,<br>in one quiet place</h2>
          <p>Phone numbers, addresses, birthdays and who is related to whom — kept on this phone, never uploaded.</p>
          <button class="btn btn-primary wide" type="button" data-add-first>${UI().icon('plus', 18)} Add the first person</button>
          <button class="link-btn" type="button" data-sample>Explore a sample family</button>
        </div>
        <div class="welcome-points">
          <div class="point"><span>${UI().icon('cake', 18)}</span><div><strong>Never miss a birthday</strong><span>Upcoming dates, ages, and a calendar export</span></div></div>
          <div class="point"><span>${UI().icon('tree', 18)}</span><div><strong>See the whole family</strong><span>Parents, partners, children — one tap apart</span></div></div>
          <div class="point"><span>${UI().icon('home', 18)}</span><div><strong>Remember the visits</strong><span>Trips, home visits and the big days</span></div></div>
        </div>`;
      return;
    }

    Kin.setHeader({
      title: 'Kin',
      subtitle: dateLine,
      actions: [
        { icon: 'search', label: 'Search people', onClick: () => { location.hash = '#/people'; } },
        { icon: 'gear', label: 'Settings', onClick: () => { location.hash = '#/settings'; } }
      ]
    });

    const me = s.settings.meId ? Kin.getContact(s.settings.meId) : null;
    const upcoming = Kin.upcomingBirthdays(Number(s.settings.reminderDays) || 30).slice(0, 3);
    const plans = Kin.upcomingEvents().slice(0, 2);
    const catchUp = s.settings.showCatchUp ? Kin.catchUpList(3) : [];
    const catchUpTotal = s.settings.showCatchUp ? Kin.catchUpList().length : 0;
    const recent = Kin.events().filter((e) => Kin.parseYMD(e.date) <= new Date()).slice(0, 3);
    const favs = s.contacts.filter((c) => c.favorite);
    const mostMet = Kin.mostMet(3);

    const greeting = `${greetingWord()}${me ? ', ' + (me.first || Kin.displayName(me)) : ''}`;

    const bdayRows = upcoming.map(({ contact, birth }) => `
      <a class="row" href="#/person/${encodeURIComponent(contact.id)}">
        ${UI().avatar(contact, 44)}
        <span class="row-main">
          <span class="row-title">${UI().esc(Kin.displayName(contact))}</span>
          <span class="row-sub">${UI().esc(bdaySub(birth))}</span>
        </span>
        <span class="chip ${birth.days === 0 ? 'chip-accent' : birth.days <= 7 ? 'chip-warm' : ''}">${UI().esc(UI().daysText(birth.days))}</span>
      </a>`).join('');

    const planRows = plans.map((e) => Kin.moments.momentRow(e)).join('');
    const nextTrip = plans.find((e) => e.type === 'trip' && e.place);
    const tripLocals = nextTrip
      ? Kin.contactsInPlace(nextTrip.place).filter((c) => !(nextTrip.people || []).includes(c.id))
      : [];

    const catchRows = catchUp.map(({ contact, days, never }) => `
      <a class="row" href="#/person/${encodeURIComponent(contact.id)}">
        ${UI().avatar(contact, 44)}
        <span class="row-main">
          <span class="row-title">${UI().esc(Kin.displayName(contact))}</span>
          <span class="row-sub">${never ? 'Added ' + UI().relDays(days) + ' · no contact yet' : 'Last contact ' + UI().relDays(days)}</span>
        </span>
        <span class="chip ${days > 120 ? 'chip-warm' : ''}">${UI().icon('clock', 14)}<span>${days < 60 ? Math.round(days / 7) + 'w' : Math.round(days / 30) + 'mo'}</span></span>
      </a>`).join('');

    root.innerHTML = `
      <div class="home-hero">
        <div class="home-hero-text">
          <h2>${UI().esc(greeting)}</h2>
          <p>${!s.settings.showCatchUp ? 'Your people, close at hand' : catchUpTotal ? `${catchUpTotal} ${catchUpTotal === 1 ? 'person could' : 'people could'} use a call` : 'Everyone is up to date'}</p>
        </div>
        ${me ? `<a href="#/person/${encodeURIComponent(me.id)}">${UI().avatar(me, 52)}</a>` : `<span class="home-hero-mark">${UI().icon('tree', 28)}</span>`}
      </div>

      <div class="quick-grid">
        <button class="quick-tile" type="button" data-quick-add>${UI().icon('plus', 20)}<span>Person</span></button>
        <button class="quick-tile" type="button" data-quick-visit>${UI().icon('home', 20)}<span>Visit</span></button>
        <button class="quick-tile" type="button" data-quick-plan>${UI().icon('plane', 20)}<span>Plan</span></button>
        <button class="quick-tile" type="button" data-quick-event>${UI().icon('star', 20)}<span>Event</span></button>
      </div>

      ${(bdayRows || planRows) ? `
        <section class="card">
          <div class="section-head"><h3>Coming up</h3><a class="link-btn" href="#/dates">Dates ${UI().icon('chevron', 14)}</a></div>
          ${bdayRows}${planRows}
          ${nextTrip ? `<a class="plan-nudge" href="#/plan/${encodeURIComponent(nextTrip.id)}">
            <span class="plan-nudge-icon">${UI().icon('pin', 18)}</span>
            <span class="plan-nudge-text">
              <strong>${tripLocals.length ? `${tripLocals.length} ${tripLocals.length === 1 ? 'person you know' : 'people you know'} in ${UI().esc(nextTrip.place)}` : `Plan your time in ${UI().esc(nextTrip.place)}`}</strong>
              <span>Arrange meetups, day by day</span>
            </span>
            ${UI().icon('chevron', 16)}
          </a>` : ''}
        </section>` : ''}

      ${catchRows ? `
        <section class="card">
          <div class="section-head"><h3>Time to catch up</h3><a class="link-btn" href="#/catchup">All ${catchUpTotal} ${UI().icon('chevron', 14)}</a></div>
          ${catchRows}
        </section>` : ''}

      ${favs.length ? `
        <section class="card">
          <div class="section-head"><h3>${UI().icon('star', 15)} Favourites</h3><a class="link-btn" href="#/people">All ${UI().icon('chevron', 14)}</a></div>
          <div class="chips" style="padding:0 16px 14px">
            ${favs.slice(0, 12).map((p) => `<a class="chip chip-person chip-fav" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')}
          </div>
        </section>` : ''}

      ${mostMet.length ? `
        <section class="card">
          <div class="section-head"><h3>${UI().icon('users', 15)} Most met</h3><a class="link-btn" href="#/insights">Insights ${UI().icon('chevron', 14)}</a></div>
          ${mostMet.map(({ contact, count }) => `
            <a class="row" href="#/person/${encodeURIComponent(contact.id)}">
              ${UI().avatar(contact, 42)}
              <span class="row-main">
                <span class="row-title">${UI().esc(Kin.displayName(contact))}</span>
                <span class="row-sub">${count} ${count === 1 ? 'time' : 'times'} together</span>
              </span>
              <span class="chip chip-accent">${count}×</span>
            </a>`).join('')}
        </section>` : ''}

      ${recent.length ? `
        <section class="card">
          <div class="section-head"><h3>Recent moments</h3><a class="link-btn" href="#/moments">All ${UI().icon('chevron', 14)}</a></div>
          ${recent.map((e) => Kin.moments.momentRow(e)).join('')}
        </section>` : `
        <section class="card card-soft invite">
          <h3>${UI().icon('star', 18)} Start a timeline</h3>
          <p class="muted small">Log a home visit or a trip and Kin will remember who was there — and when you last saw them.</p>
          <button class="btn btn-ghost sm" type="button" data-quick-visit>${UI().icon('home', 16)} Log a visit</button>
        </section>`}
    `;

    root.querySelector('[data-quick-add]').addEventListener('click', () => Kin.openContactForm(null));
    root.querySelectorAll('[data-quick-visit]').forEach((b) => b.addEventListener('click', () => Kin.moments.openForm({ type: 'visit' })));
    root.querySelector('[data-quick-plan]').addEventListener('click', () => { location.hash = '#/plan'; });
    root.querySelector('[data-quick-event]').addEventListener('click', () => Kin.moments.openForm({ type: 'event' }));
  };

  /* ------------------------------------------------------------- catch up */

  Kin.views.catchup = function (root) {
    const list = Kin.catchUpList();
    Kin.setHeader({ title: 'Catch up', subtitle: `${list.length} ${list.length === 1 ? 'person' : 'people'} past the ${Kin.getSettings().catchUpDays}-day mark`, back: true });

    if (!Kin.state().contacts.length) {
      root.innerHTML = `<div class="empty">${UI().icon('people', 32)}<h3>Nobody yet</h3><p>Add people first.</p></div>`;
      return;
    }

    if (!list.length) {
      root.innerHTML = `<div class="empty">${UI().icon('checkCircle', 34)}<h3>All caught up</h3><p>You've seen or logged everyone inside your ${Kin.getSettings().catchUpDays}-day window. Nice.</p></div>`;
      return;
    }

    root.innerHTML = `
      <p class="muted small page-note">Sorted by the longest time since a visit, trip, call or message. Change the window in Settings.</p>
      <div class="list">
        ${list.map(({ contact, days, never }) => `
          <div class="row">
            <a class="row-main catchup-link" href="#/person/${encodeURIComponent(contact.id)}">
              ${UI().avatar(contact, 46)}
              <span class="row-main">
                <span class="row-title">${UI().esc(Kin.displayName(contact))}</span>
                <span class="row-sub">${never ? 'Added ' + UI().relDays(days) + ' · no contact logged' : 'Last contact ' + UI().relDays(days)}</span>
              </span>
            </a>
            <button class="icon-btn sm" type="button" data-call="${encodeURIComponent(contact.id)}" aria-label="Log a call with ${UI().esc(Kin.displayName(contact))}">${UI().icon('call', 18)}</button>
            <button class="icon-btn sm" type="button" data-log="${encodeURIComponent(contact.id)}" aria-label="Log a visit with ${UI().esc(Kin.displayName(contact))}">${UI().icon('home', 18)}</button>
          </div>`).join('')}
      </div>`;

    root.querySelectorAll('[data-log]').forEach((b) => b.addEventListener('click', () => {
      Kin.moments.logVisit(Kin.getContact(decodeURIComponent(b.getAttribute('data-log'))));
    }));
    root.querySelectorAll('[data-call]').forEach((b) => b.addEventListener('click', () => {
      Kin.moments.openLog(Kin.getContact(decodeURIComponent(b.getAttribute('data-call'))), 'call');
    }));
  };
})(window);
