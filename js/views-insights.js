/* Kin — insights: social + financial analysis */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  const tile = (label, value, cls) => `
    <div class="stat ${cls || ''}">
      <span class="stat-value">${value}</span>
      <span class="stat-label">${UI().esc(label)}</span>
    </div>`;

  Kin.views.insights = function (root) {
    const s = Kin.state();
    const summary = Kin.moneySummary();
    const balances = s.contacts
      .map((c) => ({ c, net: Kin.personMoney(c.id) }))
      .filter((x) => Math.abs(x.net) > 0.005)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

    const catchUp = Kin.catchUpList().length;
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthMoments = s.events.filter((e) =>
      String(e.date).startsWith(ym) && !['call', 'message', 'social'].includes(e.type)).length;

    const circles = { family: 0, work: 0, friend: 0 };
    s.contacts.forEach((c) => {
      ['family', 'work', 'friend'].forEach((k) => { if (Kin.inCircle(c, k)) circles[k] += 1; });
    });

    const activitySessions = s.events.filter((e) => e.type === 'activity');
    const att = activitySessions.reduce((n, e) => n + (e.attendance || []).length, 0);
    const going = activitySessions.reduce((n, e) => n + (e.attendance || []).filter((a) => a.status === 'attending').length, 0);
    const rate = att ? Math.round((going / att) * 100) : 0;

    const bdays = Kin.upcomingBirthdays(30);

    const mostMet = Kin.mostMet(5);
    const deceased = s.contacts.filter((c) => c.status === 'deceased').length;
    const lost = s.contacts.filter((c) => c.status === 'lost').length;
    const favCount = s.contacts.filter((c) => c.favorite).length;
    const year = String(now.getFullYear());
    const lifeThisYear = s.contacts.reduce((n, c) =>
      n + (c.lifeEvents || []).filter((x) => String(x.date || '').startsWith(year)).length, 0);

    Kin.setHeader({
      title: 'Insights',
      subtitle: 'Your circle, in numbers',
      back: true
    });

    root.innerHTML = `
      <section class="card">
        <h3 class="card-title">${UI().icon('coins', 15)} Money</h3>
        <div class="stat-grid">
          ${tile('Lent out', UI().esc(Kin.money(summary.lent)), 'money-pos')}
          ${tile('Borrowed', UI().esc(Kin.money(summary.borrowed)), 'money-neg')}
          ${tile('Net', UI().esc(Kin.money(summary.net)), summary.net >= 0 ? 'money-pos' : 'money-neg')}
        </div>
        ${balances.length ? `<div class="list">${balances.map(({ c, net }) => `
          <a class="row row-link" href="#/person/${encodeURIComponent(c.id)}">
            ${UI().avatar(c, 40)}
            <span class="row-main">
              <span class="row-title">${UI().esc(Kin.displayName(c))}</span>
              <span class="row-sub">${net > 0 ? 'owes you' : 'you owe'}</span>
            </span>
            <span class="row-cta ${net > 0 ? 'money-pos' : 'money-neg'}">${UI().esc(Kin.money(Math.abs(net)))}</span>
          </a>`).join('')}</div>`
          : `<p class="muted small pad">No outstanding money. Lend, borrow or split an expense to see it here.</p>`}
        <p class="privacy-note">${UI().icon('info', 13)} All amounts in ${UI().esc(s.settings.currency || '€')} — change the currency in Settings.</p>
      </section>

      <section class="card">
        <h3 class="card-title">${UI().icon('heart', 15)} Social</h3>
        <div class="stat-grid">
          ${tile('People', s.contacts.length)}
          ${tile('Links', s.relationships.length)}
          ${tile('Catch-up due', catchUp, catchUp ? 'warm' : '')}
          ${tile('Moments this month', monthMoments)}
        </div>
        <div class="chip-line">
          <span class="chip-label">Circles</span>
          <span class="chip chip-sm">Family ${circles.family}</span>
          <span class="chip chip-sm">Work ${circles.work}</span>
          <span class="chip chip-sm">Friends ${circles.friend}</span>
        </div>
        <div class="kv"><span>Activity attendance</span><span>${rate}% <span class="muted">(${going}/${att})</span></span></div>
        <div class="bar"><span style="width:${rate}%"></span></div>
        <div class="stat-grid" style="margin-top:12px">
          ${tile('Life events this year', lifeThisYear)}
          ${tile('Favourites', favCount)}
          ${tile('In memory', deceased)}
          ${tile('Lost touch', lost, (deceased || lost) ? 'warm' : '')}
        </div>
        ${mostMet.length ? `<div class="chip-line" style="margin-top:10px">
          <span class="chip-label">Most met</span>
          ${mostMet.map(({ contact, count }) => `
            <a class="chip chip-sm" href="#/person/${encodeURIComponent(contact.id)}">
              ${UI().esc(Kin.displayName(contact))} · ${count}×
            </a>`).join('')}
        </div>` : ''}
        ${bdays.length ? `<div class="chip-line">
          <span class="chip-label">Birthdays · 30 days</span>
          ${bdays.slice(0, 6).map(({ contact, birth }) => `
            <a class="chip chip-accent chip-sm" href="#/person/${encodeURIComponent(contact.id)}">
              ${UI().icon('cake', 13)} ${UI().esc(Kin.displayName(contact))} · ${UI().esc(UI().daysText(birth.days))}
            </a>`).join('')}
        </div>` : ''}
        ${activitySessions.length ? `<p class="muted small pad">${activitySessions.length} activity session${activitySessions.length === 1 ? '' : 's'} logged — tap Activities to see attendance.</p>` : ''}
      </section>

      <section class="card card-plain">
        <h3 class="card-title">How it adds up</h3>
        <ul class="bullets muted small">
          <li><strong>Lent / borrowed</strong> — money between you and one person, from their page.</li>
          <li><strong>Shared expenses</strong> — add who paid on a trip, visit or activity; Kin splits it and shows who owes whom.</li>
          <li><strong>Settled</strong> — tap the check to close an entry; it stops counting.</li>
        </ul>
      </section>
    `;
  };
})(window);