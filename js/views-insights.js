/* Kin — insights overview + Special Thanks + Donations views */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  const currencySymbol = () => Kin.money(0).replace(/[\d.,\s]/g, '');

  const tile = (label, value, cls) => `
    <div class="stat ${cls || ''}">
      <span class="stat-value">${value}</span>
      <span class="stat-label">${UI().esc(label)}</span>
    </div>`;

  const thankKind = (kind) =>
    Kin.THANK_KINDS.find((x) => x.value === kind) || { value: kind, label: kind, icon: 'sparkle' };

  const thankKindLabel = (kind) => thankKind(kind).label;

  const directionLabel = (dir) =>
    dir === 'from_me' ? 'I gave' : dir === 'from_them' ? 'They gave' : 'Thanks';

  const directionChipClass = (dir) =>
    dir === 'from_me' ? 'chip-given' : dir === 'from_them' ? 'chip-received' : 'chip-thanks';

  // Money flow chart rows
  const moneyChart = (lent, borrowed, given) => {
    const max = Math.max(lent, borrowed, given, 1);
    const rows = [
      { val: lent, label: 'Lent', cls: 'money-pos' },
      { val: borrowed, label: 'Borrowed', cls: 'money-neg' },
      { val: given, label: 'Donations', cls: 'warm' }
    ];
    return rows.map((b) => `
      <div class="chart-row">
        <span class="k">${b.label}</span>
        <div class="chart-track">
          <div class="chart-fill ${b.cls}" style="width:${(b.val / max) * 100}%"></div>
        </div>
        <span class="v">${UI().esc(Kin.money(b.val))}</span>
      </div>`).join('');
  };

  const thankRow = (t) => {
    const k = thankKind(t.kind);
    const who = Kin.thankName(t) || 'Unknown person';
    return `
      <div class="row thanks-row">
        <span class="row-icon-wrap thanks-icon">${UI().icon(k.icon, 18)}</span>
        <span class="row-main">
          <span class="row-title">${UI().esc(t.title || k.label)}</span>
          <span class="row-sub">${UI().esc(who)} · ${UI().esc(t.date)}${t.note ? ` · ${UI().esc(t.note)}` : ''}</span>
        </span>
        <span class="thanks-side">
          <span class="chip chip-sm ${directionChipClass(t.direction)}">${directionLabel(t.direction)}</span>
          ${t.amount ? `<span class="thanks-amount">${UI().esc(Kin.money(t.amount))}</span>` : ''}
        </span>
      </div>`;
  };

  const donationRow = (t) => {
    const who = Kin.thankName(t) || 'Anonymous';
    return `
      <div class="row thanks-row">
        <span class="row-icon-wrap donation-icon">${UI().icon('gift', 18)}</span>
        <span class="row-main">
          <span class="row-title">${UI().esc(who)}${t.anonymous ? ' <span class="muted small">· anonymous</span>' : ''}</span>
          <span class="row-sub">${UI().esc(t.date)}${t.note ? ` · ${UI().esc(t.note)}` : ''}</span>
        </span>
        <span class="thanks-side">
          <span class="chip chip-sm ${directionChipClass(t.direction)}">${directionLabel(t.direction)}</span>
          <span class="thanks-amount">${UI().esc(Kin.money(t.amount || 0))}</span>
        </span>
        <button class="icon-btn sm" type="button" data-del-donation="${UI().esc(t.id)}" aria-label="Delete donation">${UI().icon('trash', 15)}</button>
      </div>`;
  };

  const emptyBlock = (icon, title, text) => `
    <div class="empty compact">
      ${UI().icon(icon, 30)}
      <h3>${UI().esc(title)}</h3>
      <p>${UI().esc(text)}</p>
    </div>`;

  /* ------------------------------------------------------- insights overview */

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

    /* households */
    const households = Kin.households();
    const householdsWithPeople = households.filter((h) => h.people && h.people.length > 0);

    /* special thanks (donations live on their own tab) */
    const thanks = Kin.thanks().filter((t) => t.kind !== 'donation');
    const recentThanks = thanks.slice(0, 4);
    const givenThanks = thanks.filter((t) => t.direction === 'from_me');
    const receivedThanks = thanks.filter((t) => t.direction === 'from_them');
    const thanksMoney = thanks.reduce((n, t) => n + (Number(t.amount) || 0), 0);
    const donations = Kin.thanks().filter((t) => t.kind === 'donation');
    const donatedTotal = donations
      .filter((t) => t.direction !== 'from_them')
      .reduce((n, t) => n + (Number(t.amount) || 0), 0);

    /* money transactions (thanks live in their own section) */
    const allTx = [];
    s.debts.forEach((d) => {
      allTx.push({ type: 'debt', subtype: d.direction, title: d.direction === 'out' ? 'Lent' : d.direction === 'in' ? 'Borrowed' : 'Gift', amount: d.amount, date: d.date, personId: d.personId, note: d.note, ref: d.id, settled: d.settled });
      (d.repayments || []).forEach((r) => allTx.push({ type: 'repayment', title: 'Repayment', amount: r.amount, date: r.date, personId: d.personId, note: r.note, ref: r.id, parent: d.id }));
    });
    s.expenses.forEach((x) => allTx.push({ type: 'expense', title: x.title, amount: x.amount, date: x.date, personId: x.paidBy, note: x.note, ref: x.id, settled: x.settled, splitAmong: x.splitAmong }));
    allTx.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const recentTx = allTx.slice(0, 12);

    Kin.setHeader({
      title: 'Insights',
      subtitle: 'Your circle, in numbers',
      back: true
    });

    root.innerHTML = `
      <section class="insights-hero">
        <div class="insights-hero-glow"></div>
        <p class="insights-hero-kicker">${UI().icon('sparkle', 14)} Your circle at a glance</p>
        <h2>${UI().esc(Kin.money(Math.abs(summary.net)))} ${summary.net >= 0 ? 'in your favour' : 'to settle up'}</h2>
        <div class="insights-hero-chips">
          <span class="hero-chip">${UI().icon('people', 14)} ${s.contacts.length} people</span>
          <span class="hero-chip">${UI().icon('link', 14)} ${s.relationships.length} links</span>
          <span class="hero-chip">${UI().icon('home', 14)} ${households.length} households</span>
          <span class="hero-chip">${UI().icon('heart', 14)} ${thanks.length} thanks</span>
        </div>
      </section>

      <section class="card card-money">
        <h3 class="card-title">${UI().icon('coins', 15)} Money</h3>
        <div class="stat-grid">
          ${tile('Lent out', UI().esc(Kin.money(summary.lent)), 'money-pos')}
          ${tile('Borrowed', UI().esc(Kin.money(summary.borrowed)), 'money-neg')}
          ${tile('Donations given', UI().esc(Kin.money(donatedTotal)), 'warm')}
          ${tile('Net', UI().esc(Kin.money(summary.net)), summary.net >= 0 ? 'money-pos' : 'money-neg')}
        </div>
        <div class="chart-wrap pad">
          <div class="chart-title">${UI().icon('chart', 14)} Money flow — where your money goes</div>
          <div class="chart-inner">${moneyChart(summary.lent, summary.borrowed, donatedTotal)}</div>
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

      <section class="card card-social">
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

      <section class="card card-households">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('home', 15)} Households</h3>
          <a class="link-btn" href="#/households">See all</a>
        </div>
        ${householdsWithPeople.length
          ? `<div class="list">${householdsWithPeople.slice(0, 4).map((h) => `
              <a class="row row-link" href="#/household/${encodeURIComponent(h.id)}">
                <span class="row-icon-wrap">${UI().icon('home', 20)}</span>
                <span class="row-main">
                  <span class="row-title">${UI().esc(h.name || 'Unnamed household')}</span>
                  <span class="row-sub">${h.people.length} resident${h.people.length === 1 ? '' : 's'} · ${UI().esc((h.address && (h.address.city || h.address.street)) || 'No address')}</span>
                </span>
                ${UI().icon('chevron', 18)}
              </a>`).join('')}</div>`
          : emptyBlock('home', 'No households yet', 'Group people who share an address and record a visit for everyone at once.')}
        <p class="muted small pad center"><a class="btn btn-ghost sm" href="#/households">${UI().icon('plus', 15)} Manage households</a></p>
      </section>

      <section class="card card-thanks">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('heart', 15)} Special Thanks</h3>
          <a class="link-btn" href="#/thanks">See all</a>
        </div>
        <div class="stat-grid">
          ${tile('Total thanks', thanks.length)}
          ${tile('I gave', givenThanks.length, 'warm')}
          ${tile('They gave', receivedThanks.length)}
          ${tile('Money shared', UI().esc(Kin.money(thanksMoney)))}
        </div>
        ${recentThanks.length
          ? `<div class="list">${recentThanks.map(thankRow).join('')}</div>`
          : emptyBlock('heart', 'No special thanks yet', 'Record gratitude from a person page — it stays separate from money you lend or borrow.')}
        <div class="thanks-donation-line">
          <span>${UI().icon('gift', 14)} Donations given: <strong>${UI().esc(Kin.money(donatedTotal))}</strong></span>
          <a class="link-btn" href="#/donations">Donations →</a>
        </div>
      </section>

      <section class="card card-history">
        <h3 class="card-title">${UI().icon('receipt', 15)} Money history</h3>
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
              }
              const amt = tx.amount != null ? ` ${UI().esc(Kin.money(tx.amount))}` : '';
              return `
                <div class="row">
                  ${c ? UI().avatar(c, 32) : UI().icon('users', 32)}
                  <span class="row-main">
                    <span class="row-title">${UI().esc(label)}${amt}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : '—'} · ${UI().esc(tx.date)}${tx.note ? ` · ${UI().esc(tx.note)}` : ''}${tx.splitAmong && tx.splitAmong.length ? ` · split ${tx.splitAmong.length} ways` : ''}</span>
                  </span>
                  <span class="row-cta ${cls}">${tx.settled ? '✓' : ''}</span>
                </div>`;
            }).join('')}
          </div>
          <p class="muted small pad">Showing ${recentTx.length} most recent. Thanks and donations are listed in their own tabs.</p>
        ` : `<p class="muted small pad">No money transactions yet. Add a debt or shared expense from a person's page.</p>`}
      </section>

      <section class="card card-plain">
        <h3 class="card-title">How it adds up</h3>
        <ul class="bullets muted small">
          <li><strong>Lent / borrowed</strong> — money between you and one person, from their page.</li>
          <li><strong>Shared expenses</strong> — add who paid on a trip, visit or activity; Kin splits it and shows who owes whom.</li>
          <li><strong>Special thanks</strong> — gratitude, gifts and care, kept separate from money you lend or borrow.</li>
          <li><strong>Donations</strong> — random or specific giving, tracked on its own tab.</li>
          <li><strong>Households</strong> — group people sharing an address; record a visit and meet everyone at once.</li>
          <li><strong>Settled</strong> — tap the check to close an entry; it stops counting.</li>
        </ul>
      </section>
    `;
  };

  /* ------------------------------------------------------------- thanks view */

  Kin.views.thanks = function (root) {
    const all = Kin.thanks().filter((t) => t.kind !== 'donation');
    const given = all.filter((t) => t.direction === 'from_me');
    const received = all.filter((t) => t.direction === 'from_them');
    const moneyShared = all.reduce((n, t) => n + (Number(t.amount) || 0), 0);

    Kin.setHeader({
      title: 'Special Thanks',
      subtitle: 'Gratitude given & received',
      back: true
    });

    root.innerHTML = `
      <section class="insights-hero thanks-hero">
        <div class="insights-hero-glow"></div>
        <p class="insights-hero-kicker">${UI().icon('heart', 14)} Gratitude, not debt</p>
        <h2>${all.length} moment${all.length === 1 ? '' : 's'} of thanks</h2>
        <div class="insights-hero-chips">
          <span class="hero-chip">${UI().icon('heart', 14)} ${given.length} I gave</span>
          <span class="hero-chip">${UI().icon('sparkle', 14)} ${received.length} they gave</span>
          <span class="hero-chip">${UI().icon('coins', 14)} ${UI().esc(Kin.money(moneyShared))} shared</span>
        </div>
      </section>

      <section class="card card-thanks">
        <div class="stat-grid">
          ${tile('Total thanks', all.length)}
          ${tile('I gave', given.length, 'warm')}
          ${tile('They gave', received.length)}
          ${tile('Money shared', UI().esc(Kin.money(moneyShared)))}
        </div>
      </section>

      <section class="card card-thanks">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('sparkle', 15)} All thanks</h3>
          <span class="chip chip-sm">${all.length}</span>
        </div>
        ${all.length
          ? `<div class="list">${all.map(thankRow).join('')}</div>`
          : emptyBlock('heart', 'No special thanks yet', 'Open a person and tap “Record special thanks” to keep the story of their kindness.')}
      </section>

      <section class="card card-plain">
        <h3 class="card-title">${UI().icon('info', 15)} Keep it separate</h3>
        <p class="muted small">Thanks never change who owes what. Money lent, borrowed or split lives on the Money card and in Insights — gratitude lives here.</p>
        <p class="muted small pad center"><a class="btn btn-ghost sm" href="#/people">${UI().icon('people', 15)} Open people</a></p>
      </section>
    `;
  };

  /* ----------------------------------------------------------- donations view */

  function openDonationForm() {
    const s = Kin.state();
    const contacts = s.contacts
      .slice()
      .sort((a, b) => Kin.displayName(a).localeCompare(Kin.displayName(b)));
    const options = contacts
      .map((c) => `<option value="${UI().esc(c.id)}">${UI().esc(Kin.displayName(c))}</option>`)
      .join('');
    const hasContacts = contacts.length > 0;
    UI().sheet({
      title: 'Record donation',
      subtitle: 'Contacts, someone else, or anonymous',
      body: `
        <form class="form" id="donation-form" autocomplete="off" novalidate>
          <label class="field"><span>Direction</span>
            <select name="direction">
              <option value="from_me">I gave</option>
              <option value="from_them">They gave me</option>
            </select></label>
          <label class="field"><span>Recipient / giver</span>
            <select name="recipientMode" id="donation-mode">
              ${hasContacts ? '<option value="contact">A person in contacts</option>' : ''}
              <option value="other">Someone not in contacts</option>
              <option value="anonymous">Anonymous</option>
            </select></label>
          <label class="field" id="donation-contact-field" ${hasContacts ? '' : 'hidden'}><span>Contact</span>
            <select name="personId">${options}</select></label>
          <label class="field" id="donation-name-field" ${hasContacts ? 'hidden' : ''}><span>Name or place</span>
            <input name="personName" type="text" placeholder="e.g. Monastery, a monk, charity" maxlength="120" /></label>
          <div class="field-grid">
            <label class="field"><span>Amount (${UI().esc(currencySymbol())})</span>
              <input name="amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" required /></label>
            <label class="field"><span>Date</span>
              <input name="date" type="date" value="${Kin.todayYMD()}" /></label>
          </div>
          <label class="field"><span>Note</span>
            <textarea name="note" rows="2" placeholder="What was it for?"></textarea></label>
          <p class="privacy-note">${UI().icon('info', 13)} Donations can go to anyone — a monk, a monastery, a charity, or an anonymous person. No contact record is required.</p>
        </form>`,
      footer: `
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
      onMount(el, close) {
        const mode = el.querySelector('#donation-mode');
        const contactField = el.querySelector('#donation-contact-field');
        const nameField = el.querySelector('#donation-name-field');
        const syncMode = () => {
          const v = mode.value;
          contactField.hidden = v !== 'contact';
          nameField.hidden = v !== 'other';
        };
        mode.addEventListener('change', syncMode);
        syncMode();
        el.querySelector('[data-cancel]').addEventListener('click', () => close());
        el.querySelector('[data-save]').addEventListener('click', () => {
          const form = el.querySelector('#donation-form');
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const amount = Number(get('amount'));
          if (!(amount > 0)) { UI().toast('Enter an amount', { error: true }); return; }
          const selectedMode = get('recipientMode');
          const payload = {
            amount,
            note: get('note'),
            direction: get('direction'),
            date: get('date')
          };
          if (selectedMode === 'contact') {
            payload.personId = get('personId');
            if (!payload.personId) { UI().toast('Pick a contact', { error: true }); return; }
          } else if (selectedMode === 'other') {
            payload.personName = get('personName').trim();
            if (!payload.personName) { UI().toast('Enter a name or place', { error: true }); return; }
          } else {
            payload.anonymous = true;
          }
          const res = Kin.donate(payload);
          if (res.error) { UI().toast(res.error, { error: true }); return; }
          UI().toast('Donation recorded');
          close();
          Kin.rerender();
        });
      }
    });
  }

  Kin.views.donations = function (root) {
    const all = Kin.thanks().filter((t) => t.kind === 'donation');
    const given = all.filter((t) => t.direction !== 'from_them');
    const received = all.filter((t) => t.direction === 'from_them');
    const givenTotal = given.reduce((n, t) => n + (Number(t.amount) || 0), 0);
    const receivedTotal = received.reduce((n, t) => n + (Number(t.amount) || 0), 0);
    const net = givenTotal - receivedTotal;

    Kin.setHeader({
      title: 'Donations',
      subtitle: 'Random & specific giving',
      back: true,
      actions: [{ icon: 'plus', label: 'Record donation', onClick: openDonationForm }]
    });

    root.innerHTML = `
      <section class="insights-hero donations-hero">
        <div class="insights-hero-glow"></div>
        <p class="insights-hero-kicker">${UI().icon('gift', 14)} Giving, on its own</p>
        <h2>${UI().esc(Kin.money(givenTotal))} given</h2>
        <div class="insights-hero-chips">
          <span class="hero-chip">${UI().icon('gift', 14)} ${all.length} donation${all.length === 1 ? '' : 's'}</span>
          <span class="hero-chip">${UI().icon('arrowUpRight', 14)} ${UI().esc(Kin.money(receivedTotal))} received</span>
          <span class="hero-chip">${UI().icon('chart', 14)} ${UI().esc(Kin.money(Math.abs(net)))} net ${net >= 0 ? 'given' : 'received'}</span>
        </div>
      </section>

      <section class="card card-donations">
        <div class="stat-grid">
          ${tile('Given', UI().esc(Kin.money(givenTotal)), 'warm')}
          ${tile('Received', UI().esc(Kin.money(receivedTotal)))}
          ${tile('Donations', all.length)}
          ${tile('Net', UI().esc(Kin.money(Math.abs(net))), net >= 0 ? 'money-pos' : 'money-neg')}
        </div>
      </section>

      <section class="card card-donations">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('gift', 15)} Donation history</h3>
          <button class="link-btn" type="button" data-new-donation>${UI().icon('plus', 14)} Add</button>
        </div>
        ${all.length
          ? `<div class="list">${all.map(donationRow).join('')}</div>`
          : emptyBlock('gift', 'No donations yet', 'Record a one-off gift or regular giving — to a contact, a monk, a charity, or an anonymous person.')}
        <p class="muted small pad center"><button class="btn btn-ghost sm" type="button" data-new-donation>${UI().icon('plus', 15)} Record donation</button></p>
      </section>
    `;

    root.querySelectorAll('[data-new-donation]').forEach((b) =>
      b.addEventListener('click', openDonationForm));
    root.querySelectorAll('[data-del-donation]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-donation');
        const ok = await UI().confirm({
          title: 'Delete donation?',
          message: 'This donation record will be removed.',
          confirmText: 'Delete',
          danger: true
        });
        if (ok) {
          Kin.deleteThank(id);
          UI().toast('Donation deleted');
          Kin.rerender();
        }
      }));
  };
  /* ------------------------------------------------------- money record view */

  Kin.views.record = function (root) {
    const settlements = (Kin.settlements && Kin.settlements()) || [];
    const eventExpenses = (Kin.expenses && Kin.expenses('')) || [];
    const linkedExpenses = eventExpenses.filter((x) => x.eventId);
    const donations = Kin.thanks().filter((t) => t.kind === 'donation');

    const expenseSettlements = settlements.filter((r) => r.kind === 'expense');
    const settledExpenseRefs = new Set(expenseSettlements.map((r) => r.refId));
    // Settled event money already appears as one clean settlement row; keep the rest here.
    const openLinkedExpenses = linkedExpenses
      .filter((x) => !x.settled && !settledExpenseRefs.has(x.id))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const settledTotal = settlements.reduce((n, r) => n + (Number(r.amount) || 0), 0);
    const eventTotal = openLinkedExpenses.reduce((n, x) => n + (Number(x.amount) || 0), 0);
    const donationGiven = donations
      .filter((t) => t.direction !== 'from_them')
      .reduce((n, t) => n + (Number(t.amount) || 0), 0);
    const donationReceived = donations
      .filter((t) => t.direction === 'from_them')
      .reduce((n, t) => n + (Number(t.amount) || 0), 0);

    const settlementRow = (r) => {
      const c = r.personId ? Kin.getContact(r.personId) : null;
      const who = c ? Kin.displayName(c) : (r.personId ? 'Unknown person' : '—');
      const ev = r.eventId ? Kin.getEvent(r.eventId) : null;
      const label = r.kind === 'expense'
        ? (r.title || 'Shared expense')
        : (r.direction === 'out' ? 'Lent — settled' : 'Borrowed — settled');
      return `
        <div class="row">
          <span class="row-icon-wrap record-icon">${UI().icon(r.kind === 'expense' ? 'receipt' : 'check', 18)}</span>
          <span class="row-main">
            <span class="row-title">${UI().esc(label)}</span>
            <span class="row-sub">${UI().esc(who)}${ev ? ` · ${UI().esc(ev.title || ev.type)}` : ''} · ${UI().esc(r.date)}${r.note ? ` · ${UI().esc(r.note)}` : ''}</span>
          </span>
          <span class="row-cta">${UI().esc(Kin.money(r.amount))}</span>
        </div>`;
    };

    const eventRow = (x) => {
      const ev = Kin.getEvent(x.eventId);
      const typeLabel = ev ? (ev.type === 'activity' ? 'Activity' : ev.type === 'trip' ? 'Trip' : 'Event') : 'Event';
      return `
        <div class="row">
          <span class="row-icon-wrap event-icon">${UI().icon('calendar', 18)}</span>
          <span class="row-main">
            <span class="row-title">${UI().esc(x.title || 'Shared expense')}</span>
            <span class="row-sub">${UI().esc(typeLabel)}${ev ? ` · ${UI().esc(ev.title || '')}` : ''} · ${UI().esc(x.date)}</span>
          </span>
          <span class="row-cta">${UI().esc(Kin.money(x.amount))}</span>
        </div>`;
    };

    Kin.setHeader({
      title: 'Money Record',
      subtitle: 'Settlements, events & giving',
      back: true
    });

    root.innerHTML = `
      <section class="insights-hero record-hero">
        <div class="insights-hero-glow"></div>
        <p class="insights-hero-kicker">${UI().icon('receipt', 14)} The clean record</p>
        <h2>${UI().esc(Kin.money(settledTotal + eventTotal + donationGiven))} recorded</h2>
        <div class="insights-hero-chips">
          <span class="hero-chip">${UI().icon('check', 14)} ${settlements.length} settlements</span>
          <span class="hero-chip">${UI().icon('calendar', 14)} ${openLinkedExpenses.length} event/activity</span>
          <span class="hero-chip">${UI().icon('gift', 14)} ${donations.length} donations</span>
        </div>
      </section>

      <section class="card card-record">
        <div class="stat-grid">
          ${tile('Settlements', UI().esc(Kin.money(settledTotal)), 'money-pos')}
          ${tile('Event & activity', UI().esc(Kin.money(eventTotal)), 'warm')}
          ${tile('Donations given', UI().esc(Kin.money(donationGiven)), 'money-neg')}
          ${tile('Donations received', UI().esc(Kin.money(donationReceived)))}
        </div>
      </section>

      <section class="card card-record">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('check', 15)} Settlements</h3>
          <span class="chip chip-sm">${settlements.length}</span>
        </div>
        ${settlements.length
          ? `<div class="list">${settlements.map(settlementRow).join('')}</div>`
          : emptyBlock('check', 'No settlements yet', 'When a debt or shared expense is settled, it is saved here as one clean record — no partial payment details.')}
        <p class="muted small pad">One row per completed settlement. Partial repayments stay on the original money card.</p>
      </section>

      <section class="card card-record">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('calendar', 15)} Event & activity money</h3>
          <span class="chip chip-sm">${openLinkedExpenses.length}</span>
        </div>
        ${openLinkedExpenses.length
          ? `<div class="list">${openLinkedExpenses.map(eventRow).join('')}</div>`
          : emptyBlock('calendar', 'No open event money', 'Shared expenses added to a trip, visit or activity appear here until they are settled.')}
      </section>

      <section class="card card-record">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('gift', 15)} Donations</h3>
          <span class="chip chip-sm">${donations.length}</span>
        </div>
        ${donations.length
          ? `<div class="list">${donations.map(donationRow).join('')}</div>`
          : emptyBlock('gift', 'No donations yet', 'Donations to contacts, monks, charities or anonymous people will be listed here.')}
      </section>
    `;

    root.querySelectorAll('[data-del-donation]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-donation');
        const ok = await UI().confirm({
          title: 'Delete donation?',
          message: 'This donation record will be removed.',
          confirmText: 'Delete',
          danger: true
        });
        if (ok) {
          Kin.deleteThank(id);
          UI().toast('Donation deleted');
          Kin.rerender();
        }
      }));
  };

})(window);
