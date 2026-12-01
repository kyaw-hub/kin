/* Kin — insights: social + financial analysis */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  const tile = (label, value, cls) => `
    <div class="stat ${cls || ''}">
      <span class="stat-value">${value}</span>
      <span class="stat-label">${UI().esc(label)}</span>
    </div>`;

  const thankKindLabel = (kind) => {
    const k = Kin.THANK_KINDS.find((x) => x.value === kind);
    return k ? k.label : kind;
  };

  // Money flow chart rows
  const moneyChart = (lent, borrowed, given) => {
    const max = Math.max(lent, borrowed, given, 1);
    const rows = [
      { val: lent, label: 'Lent', color: 'var(--accent)', cls: 'money-pos' },
      { val: borrowed, label: 'Borrowed', color: 'var(--danger)', cls: 'money-neg' },
      { val: given, label: 'Gifts', color: 'var(--warm)', cls: 'warm' }
    ];
    return rows.map((b) => `
      <div class="chart-row">
        <span class="k">${b.label}</span>
        <div class="chart-track">
          <div class="chart-fill" style="width:${(b.val / max) * 100}%"></div>
        </div>
        <span class="v">${UI().esc(Kin.money(b.val))}</span>
      </div>`).join('');
  };

  Kin.views.insights = function (root) {
    const s = Kin.state();
    const summary = Kin.moneySummary();
    const tSummary = Kin.thanksSummary();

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

    /* --- households --- */
    const households = Kin.households();
    const householdsWithPeople = households.filter((h) => h.people && h.people.length > 0);

    /* --- special thanks --- */
    const thanks = Kin.thanks();
    const recentThanks = thanks.slice(0, 10);

    /* --- transactions history --- */
    const allTx = [];
    s.debts.forEach((d) => {
      allTx.push({ type: 'debt', subtype: d.direction, title: d.direction === 'out' ? 'Lent' : d.direction === 'in' ? 'Borrowed' : 'Gift', amount: d.amount, date: d.date, personId: d.personId, note: d.note, ref: d.id, settled: d.settled });
      (d.repayments || []).forEach((r) => allTx.push({ type: 'repayment', title: 'Repayment', amount: r.amount, date: r.date, personId: d.personId, note: r.note, ref: r.id, parent: d.id }));
    });
    s.expenses.forEach((x) => allTx.push({ type: 'expense', title: x.title, amount: x.amount, date: x.date, personId: x.paidBy, note: x.note, ref: x.id, settled: x.settled, splitAmong: x.splitAmong }));
    s.thanks.forEach((t) => allTx.push({ type: 'thank', kind: t.kind, title: t.title || thankKindLabel(t.kind), amount: null, date: t.date, personId: t.personId, note: t.note, ref: t.id }));
    allTx.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const recentTx = allTx.slice(0, 15);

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
          ${tile('Gifts given', UI().esc(Kin.money(summary.given)), 'warm')}
          ${tile('Net', UI().esc(Kin.money(summary.net)), summary.net >= 0 ? 'money-pos' : 'money-neg')}
        </div>
        <div class="chart-wrap pad">
          <div class="chart-title">${UI().icon('chart', 14)} Money flow — where your money goes</div>
          <div class="chart-inner">${moneyChart(summary.lent, summary.borrowed, summary.given)}</div>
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
          ${tile("Life events this year", lifeThisYear)}
          <span class="chip-label">Birthdays · 30 days</span>
          ${bdays.slice(0, 6).map(({ contact, birth }) => `
            <a class="chip chip-accent chip-sm" href="#/person/${encodeURIComponent(contact.id)}">
              ${UI().icon('cake', 13)} ${UI().esc(Kin.displayName(contact))} · ${UI().esc(UI().daysText(birth.days))}
            </a>`).join('')}
        </div>` : ''}
        ${activitySessions.length ? `<p class="muted small pad">${activitySessions.length} activity session${activitySessions.length === 1 ? '' : 's'} logged — tap Activities to see attendance.</p>` : ''}
      </section>

      <section class="card">
        <h3 class="card-title">${UI().icon('users', 15)} Households</h3>
        ${householdsWithPeople.length ? `
          <div class="list">
            ${householdsWithPeople.map((h) => `
              <a class="row row-link" href="#/household/${encodeURIComponent(h.id)}">
                ${UI().icon('home', 22)}
                <span class="row-main">
                  <span class="row-title">${UI().esc(h.name || 'Unnamed household')}</span>
                  <span class="row-sub">${h.people.length} people · ${h.address.city || h.address.street || 'no address'}</span>
                </span>
                ${UI().icon('chevron', 18)}
              </a>
            `).join('')}
          </div>
          <p class="muted small pad">${UI().icon('info', 13)} Tap a household to see who lives there and record a visit.</p>
        ` : `
          <p class="muted small pad">No households defined yet. Add one from Settings → Households.</p>
        `}
      </section>

      <section class="card">
        <h3 class="card-title">${UI().icon('heart', 15)} Special Thanks</h3>
        <div class="stat-grid">
          ${tile('Total thanks', tSummary.total)}
          ${Object.entries(tSummary.byKind).map(([k, v]) => tile(thankKindLabel(k), v)).join('')}
        </div>
        ${recentThanks.length ? `
          <div class="list">
            ${recentThanks.map((t) => {
              const c = Kin.getContact(t.personId);
              const k = Kin.THANK_KINDS.find((x) => x.value === t.kind) || { icon: 'sparkle', label: t.kind };
              const dirLabel = t.direction === 'from_me' ? '· I gave' : t.direction === 'from_them' ? '· they gave' : '';
              return `
                <div class="row">
                  ${UI().avatar(c, 36)}
                  <span class="row-main">
                    <span class="row-title">${UI().icon(k.icon, 14)} ${UI().esc(t.title || k.label)}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : 'Unknown'} · ${UI().esc(t.date)}${t.note ? ` · ${UI().esc(t.note)}` : ''}${dirLabel ? ` · ${dirLabel}` : ''}</span>
                  </span>
                  <span class="row-cta">${t.amount ? UI().esc(Kin.money(t.amount)) : ''}</span>
                </div>`;
            }).join('')}
          </div>
          <p class="muted small pad">Add a thank from a person's page → Special Thanks.</p>
        ` : `
          <p class="muted small pad">No special thanks recorded yet. Record one from a person's page.</p>
        `}
      </section>

      <section class="card">
        <h3 class="card-title">${UI().icon('receipt', 15)} Transactions History</h3>
        ${recentTx.length ? `
          <div class="list">
            ${recentTx.map((tx) => {
              const c = tx.personId ? Kin.getContact(tx.personId) : null;
              let label = '';
              let cls = '';
              if (tx.type === 'debt') {
                label = tx.subtype === 'out' ? 'Lent' : tx.subtype === 'in' ? 'Borrowed' : 'Gift';
                cls = tx.subtype === 'out' ? 'money-pos' : tx.subtype === 'in' ? 'money-neg' : 'warm';
              } else if (tx.type === 'repayment') {
                label = 'Repayment';
                cls = 'money-pos';
              } else if (tx.type === 'expense') {
                label = tx.title;
                cls = 'muted';
              } else if (tx.type === 'thank') {
                const k = Kin.THANK_KINDS.find((x) => x.value === tx.kind) || { icon: 'sparkle' };
                label = `${UI().icon(k.icon, 12)} ${UI().esc(tx.title)}`;
                cls = 'warm';
              }
              const amt = tx.amount != null ? ` ${UI().esc(Kin.money(tx.amount))}` : '';
              return `
                <div class="row">
                  ${c ? UI().avatar(c, 32) : UI().icon('users', 32)}
                  <span class="row-main">
                    <span class="row-title">${label}${amt}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : '—'} · ${UI().esc(tx.date)}${tx.note ? ` · ${UI().esc(tx.note)}` : ''}${tx.splitAmong && tx.splitAmong.length ? ` · split ${tx.splitAmong.length} ways` : ''}</span>
                  </span>
                  <span class="row-cta ${cls}">${tx.settled ? '✓' : ''}</span>
                </div>`;
            }).join('')}
          </div>
          <p class="muted small pad">Showing 15 most recent. Full history on each person's Money card.</p>
        ` : `
          <p class="muted small pad">No transactions yet. Add a debt, expense, or special thank to see them here.</p>
        `}
      </section>

      <section class="card card-plain">
        <h3 class="card-title">How it adds up</h3>
        <ul class="bullets muted small">
          <li><strong>Lent / borrowed</strong> — money between you and one person, from their page.</li>
          <li><strong>Shared expenses</strong> — add who paid on a trip, visit or activity; Kin splits it and shows who owes whom.</li>
          <li><strong>Gifts / thanks</strong> — record money help, care, favors, or gifts; they don't count as debt.</li>
          <li><strong>Households</strong> — group people sharing an address; record a visit and meet everyone at once.</li>
          <li><strong>Settled</strong> — tap the check to close an entry; it stops counting.</li>
        </ul>
      </section>
    `;
  };
})(window);