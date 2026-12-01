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

  // Horizontal bar chart rows
  const moneyChart = (lent, borrowed, given) => {
    const max = Math.max(lent, borrowed, given, 1);
    const rows = [
      { val: lent, label: 'Money Lent', color: 'var(--accent)', cls: 'money-pos' },
      { val: borrowed, label: 'Money Borrowed', color: 'var(--danger)', cls: 'money-neg' },
      { val: given, label: 'Gifts Given', color: 'var(--warm)', cls: 'warm' }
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

  /* ------------------------------------------------------ helpers */
  const formatAddr = (h) => {
    if (!h || !h.address) return 'No address';
    const a = h.address;
    const parts = [a.street, a.city, a.state, a.postalCode, a.country].filter(Boolean);
    return parts.length ? parts.join(', ') : 'No address';
  };

  /* ------------------------------------------------------ households list view */
  const renderHouseholdsView = (root, s) => {
    const households = Kin.households();
    const householdsWithPeople = households.filter((h) => h.people && h.people.length > 0);
    const emptyHouseholds = households.filter((h) => (!h.people || h.people.length === 0));

    Kin.setHeader({
      title: 'Households',
      subtitle: 'Shared homes & visits',
      back: true,
      actions: [{ icon: 'plus', label: 'Add household', onClick: () => Kin.openHouseholdForm && Kin.openHouseholdForm(null) }]
    });

    root.innerHTML = `
      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('home', 20)}</div>
          <div>
            <div class="card-header-title">Your Households</div>
            <div class="card-header-sub">${households.length} household${households.length === 1 ? '' : 's'} · ${householdsWithPeople.length} with residents</div>
          </div>
        </div>
        ${householdsWithPeople.length ? `
          <div class="list">
            ${householdsWithPeople.map((h) => {
              const people = (h.people || []).map((pid) => Kin.getContact(pid)).filter(Boolean);
              return `
                <a class="row row-link premium-row" href="#/household/${encodeURIComponent(h.id)}">
                  <div class="row-icon-wrap">${UI().icon('home', 22)}</div>
                  <span class="row-main">
                    <span class="row-title">${UI().esc(h.name || 'Unnamed household')}</span>
                    <span class="row-sub">${people.length} resident${people.length === 1 ? '' : 's'} · ${UI().esc(formatAddr(h))}</span>
                  </span>
                  <div class="row-avatar-wrap">${people.slice(0, 3).map((p) => UI().avatar(p, 26)).join('')}</div>
                  ${UI().icon('chevron', 18)}
                </a>`;
            }).join('')}
          </div>` : `<p class="empty-msg">No households with residents yet.</p>`}
        ${emptyHouseholds.length ? `
          <div class="list">
            ${emptyHouseholds.map((h) => `
              <a class="row row-link premium-row" href="#/household/${encodeURIComponent(h.id)}">
                <div class="row-icon-wrap">${UI().icon('home', 22)}</div>
                <span class="row-main">
                  <span class="row-title">${UI().esc(h.name || 'Unnamed household')}</span>
                  <span class="row-sub">No residents · ${UI().esc(formatAddr(h))}</span>
                </span>
                ${UI().icon('chevron', 18)}
              </a>`).join('')}
          </div>` : ''}
        <button class="btn btn-primary block" type="button" data-new-household style="margin:12px 16px;">
          ${UI().icon('plus', 16)} Add Household
        </button>
      </section>

      <section class="card card-plain">
        <h3 class="card-title">How Households Work</h3>
        <ul class="bullets">
          <li><strong>Group by address</strong> — add people who live together to one household.</li>
          <li><strong>One-tap visit</strong> — record a visit that counts as meeting every resident.</li>
          <li><strong>Visit history</strong> — see when you last visited each home.</li>
        </ul>
      </section>
    `;

    root.querySelector('[data-new-household]')?.addEventListener('click', () => {
      if (Kin.openHouseholdForm) Kin.openHouseholdForm(null);
    });
  };

  /* ------------------------------------------------------ special thanks view */
  const renderThanksView = (root, s) => {
    const thanks = Kin.thanks();
    const byKind = {};
    thanks.forEach((t) => { byKind[t.kind] = (byKind[t.kind] || 0) + 1; });
    const totalAmount = thanks.reduce((sum, t) => sum + (t.amount || 0), 0);

    Kin.setHeader({
      title: 'Special Thanks',
      subtitle: 'Gratitude given & received',
      back: true,
      actions: [{ icon: 'plus', label: 'Record thanks', onClick: () => { /* handled via person pages */ UI().toast('Open a person page to record thanks'); } }]
    });

    root.innerHTML = `
      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('heart', 20)}</div>
          <div>
            <div class="card-header-title">Special Thanks</div>
            <div class="card-header-sub">${thanks.length} recorded · ${UI().esc(Kin.money(totalAmount))} shared</div>
          </div>
        </div>
        <div class="stat-grid">
          ${tile('Total thanks', thanks.length)}
          ${tile('Money shared', totalAmount ? UI().esc(Kin.money(totalAmount)) : '—')}
          ${tile('Given by you', thanks.filter((t) => t.direction === 'from_me').length)}
          ${tile('Received from others', thanks.filter((t) => t.direction === 'from_them').length)}
        </div>
        <div class="chip-line" style="padding:0 16px 12px">
          <span class="chip-label">By Kind</span>
          ${Object.entries(byKind).map(([k, v]) => {
            const tk = Kin.THANK_KINDS.find((x) => x.value === k) || { icon: 'sparkle', label: k };
            return `<span class="chip chip-sm chip-kind">${UI().icon(tk.icon, 14)} ${UI().esc(tk.label)} <span class="chip-count">${v}</span></span>`;
          }).join('')}
        </div>
        ${thanks.length ? `
          <div class="list">
            ${thanks.map((t) => {
              const c = Kin.getContact(t.personId);
              const k = Kin.THANK_KINDS.find((x) => x.value === t.kind) || { icon: 'sparkle', label: t.kind };
              const dir = t.direction === 'from_me' ? 'from_me' : t.direction === 'from_them' ? 'from_them' : 'other';
              const dirLabel = dir === 'from_me' ? 'I gave' : dir === 'from_them' ? 'They gave' : 'Recorded';
              const dirCls = dir === 'from_me' ? 'money-pos' : dir === 'from_them' ? 'money-neg' : 'muted';
              return `
                <a class="row row-link premium-row" href="#/person/${encodeURIComponent(t.personId || '')}">
                  <div class="row-icon-wrap thank-kind-${t.kind}">${UI().icon(k.icon, 20)}</div>
                  <span class="row-main">
                    <span class="row-title">${UI().esc(t.title || k.label)}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : 'Unknown contact'} · ${UI().esc(t.date)}</span>
                  </span>
                  <span class="row-cta ${dirCls}">${dirLabel}</span>
                </a>`;
            }).join('')}
          </div>
        ` : `
          <div class="empty-msg">
            ${UI().icon('heart', 40)}
            <h3>No special thanks yet</h3>
            <p>Record moments of kindness — money help, care, favors, gifts — from any person's page.</p>
          </div>`}
      </section>
    `;
  };

  /* ------------------------------------------------------ donations view */
  const renderDonationsView = (root, s) => {
    const allThanks = Kin.thanks();
    const donations = allThanks.filter((t) => t.kind === 'donation');
    const given = donations.filter((t) => t.direction === 'from_me');
    const received = donations.filter((t) => t.direction === 'from_them');
    const givenTotal = given.reduce((sum, t) => sum + (t.amount || 0), 0);
    const receivedTotal = received.reduce((sum, t) => sum + (t.amount || 0), 0);

    Kin.setHeader({
      title: 'Donations',
      subtitle: 'Random & specific giving',
      back: true,
      actions: [{ icon: 'plus', label: 'Add donation', onClick: () => { UI().toast('Donation sheet coming soon'); } }]
    });

    root.innerHTML = `
      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('gift', 20)}</div>
          <div>
            <div class="card-header-title">Donations</div>
            <div class="card-header-sub">${donations.length} recorded · ${UI().esc(Kin.money(givenTotal - receivedTotal))} net given</div>
          </div>
        </div>
        <div class="stat-grid">
          <div class="stat donation-given">
            <span class="stat-value">${UI().esc(Kin.money(givenTotal))}</span>
            <span class="stat-label">Given</span>
          </div>
          <div class="stat donation-received">
            <span class="stat-value">${UI().esc(Kin.money(receivedTotal))}</span>
            <span class="stat-label">Received</span>
          </div>
          <div class="stat donation-count">
            <span class="stat-value">${donations.length}</span>
            <span class="stat-label">Donations</span>
          </div>
          <div class="stat donation-net ${givenTotal >= receivedTotal ? 'money-pos' : 'money-neg'}">
            <span class="stat-value">${UI().esc(Kin.money(Math.abs(givenTotal - receivedTotal)))}</span>
            <span class="stat-label">Net ${givenTotal >= receivedTotal ? 'given' : 'received'}</span>
          </div>
        </div>

        <div class="section-head"><h3>Random Donations</h3></div>
        ${given.length ? `
          <div class="list">
            ${given.map((t) => {
              const c = Kin.getContact(t.personId);
              return `
                <div class="row">
                  <div class="row-icon-wrap donation-random">${UI().icon('gift', 20)}</div>
                  <span class="row-main">
                    <span class="row-title">${UI().esc(t.title || 'Random donation')}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : 'Anonymous / random person'} · ${UI().esc(t.date)}${t.note ? ` · ${UI().esc(t.note)}` : ''}</span>
                  </span>
                  <span class="row-cta money-neg">-${UI().esc(Kin.money(t.amount || 0))}</span>
                </div>`;
            }).join('')}
          </div>` : `<p class="empty-msg">No random donations recorded yet.</p>`}

        <div class="section-head"><h3>Specific Donations (Religious / Social / Educational)</h3></div>
        ${received.length ? `
          <div class="list">
            ${received.map((t) => {
              const c = Kin.getContact(t.personId);
              return `
                <div class="row">
                  <div class="row-icon-wrap donation-specific">${UI().icon('sparkle', 20)}</div>
                  <span class="row-main">
                    <span class="row-title">${UI().esc(t.title || 'Specific donation')}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : 'Organization / cause'} · ${UI().esc(t.date)}${t.note ? ` · ${UI().esc(t.note)}` : ''}</span>
                  </span>
                  <span class="row-cta money-pos">+${UI().esc(Kin.money(t.amount || 0))}</span>
                </div>`;
            }).join('')}
          </div>` : `<p class="empty-msg">No specific donations recorded yet.</p>`}
      </section>
    `;
  };

  /* ------------------------------------------------------ main insights overview */
  const renderInsightsOverview = (root, s) => {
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

    /* households */
    const households = Kin.households();
    const householdsWithPeople = households.filter((h) => h.people && h.people.length > 0);

    /* special thanks */
    const thanks = Kin.thanks();
    const recentThanks = thanks.slice(0, 6);

    /* transactions */
    const allTx = [];
    s.debts.forEach((d) => {
      allTx.push({ type: 'debt', subtype: d.direction, title: d.direction === 'out' ? 'Lent' : d.direction === 'in' ? 'Borrowed' : 'Gift', amount: d.amount, date: d.date, personId: d.personId, note: d.note, ref: d.id, settled: d.settled });
      (d.repayments || []).forEach((r) => allTx.push({ type: 'repayment', title: 'Repayment', amount: r.amount, date: r.date, personId: d.personId, note: r.note, ref: r.id, parent: d.id }));
    });
    s.expenses.forEach((x) => allTx.push({ type: 'expense', title: x.title, amount: x.amount, date: x.date, personId: x.paidBy, note: x.note, ref: x.id, settled: x.settled, splitAmong: x.splitAmong }));
    s.thanks.forEach((t) => allTx.push({ type: 'thank', kind: t.kind, title: t.title || thankKindLabel(t.kind), amount: t.amount || null, date: t.date, personId: t.personId, note: t.note, ref: t.id }));
    allTx.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const recentTx = allTx.slice(0, 8);

    Kin.setHeader({
      title: 'Insights',
      subtitle: 'Your circle, in numbers',
      back: true
    });

    root.innerHTML = `
      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('coins', 20)}</div>
          <div>
            <div class="card-header-title">Money Overview</div>
            <div class="card-header-sub">${UI().esc(s.settings.currency || '€')} · ${balances.length} active balance${balances.length === 1 ? '' : 's'}</div>
          </div>
        </div>
        <div class="stat-grid">
          ${tile('Lent out', UI().esc(Kin.money(summary.lent)), 'money-pos')}
          ${tile('Borrowed', UI().esc(Kin.money(summary.borrowed)), 'money-neg')}
          ${tile('Gifts given', UI().esc(Kin.money(summary.given)), 'warm')}
          ${tile('Net', UI().esc(Kin.money(summary.net)), summary.net >= 0 ? 'money-pos' : 'money-neg')}
        </div>
        <div class="chart-wrap pad">
          <div class="chart-title">${UI().icon('chart', 14)} Money Flow</div>
          <div class="chart-inner">${moneyChart(summary.lent, summary.borrowed, summary.given)}</div>
        </div>
        ${balances.length ? `<div class="list">
          ${balances.slice(0, 5).map(({ c, net }) => `
            <a class="row row-link premium-row" href="#/person/${encodeURIComponent(c.id)}">
              ${UI().avatar(c, 40)}
              <span class="row-main">
                <span class="row-title">${UI().esc(Kin.displayName(c))}</span>
                <span class="row-sub">${net > 0 ? 'owes you' : 'you owe'}</span>
              </span>
              <span class="row-cta ${net > 0 ? 'money-pos' : 'money-neg'}">${UI().esc(Kin.money(Math.abs(net)))}</span>
            </a>`).join('')}
        </div>` : `<p class="empty-msg">No outstanding money yet.</p>`}
        <p class="privacy-note">${UI().icon('info', 13)} All amounts in ${UI().esc(s.settings.currency || '€')}. Change currency in Settings.</p>
      </section>

      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('heart', 20)}</div>
          <div>
            <div class="card-header-title">Social Circle</div>
            <div class="card-header-sub">${s.contacts.length} people · ${catchUp} catch-up due</div>
          </div>
        </div>
        <div class="stat-grid">
          ${tile('People', s.contacts.length)}
          ${tile('Links', s.relationships.length)}
          ${tile('Catch-up due', catchUp, catchUp ? 'warm' : '')}
          ${tile('Moments this month', monthMoments)}
        </div>
        <div class="chip-line" style="padding:0 16px 12px">
          <span class="chip-label">Circles</span>
          <span class="chip chip-sm chip-family">Family ${circles.family}</span>
          <span class="chip chip-sm chip-work">Work ${circles.work}</span>
          <span class="chip chip-sm chip-friend">Friends ${circles.friend}</span>
        </div>
        <div class="kv"><span>Activity attendance</span><span>${rate}% <span class="muted">(${going}/${att})</span></span></div>
        <div class="bar"><span style="width:${rate}%"></span></div>
        ${mostMet.length ? `<div class="chip-line" style="margin-top:10px">
          <span class="chip-label">Most met</span>
          ${mostMet.map(({ contact, count }) => `
            <a class="chip chip-sm chip-met" href="#/person/${encodeURIComponent(contact.id)}">${UI().esc(Kin.displayName(contact))} · ${count}×</a>`).join('')}
        </div>` : ''}
        ${bdays.length ? `<div class="chip-line">
          <span class="chip-label">Birthdays · 30 days</span>
          ${bdays.slice(0, 6).map(({ contact, birth }) => `
            <a class="chip chip-sm chip-birthday" href="#/person/${encodeURIComponent(contact.id)}">${UI().icon('cake', 13)} ${UI().esc(Kin.displayName(contact))} · ${UI().esc(UI().daysText(birth.days))}</a>`).join('')}
        </div>` : ''}
        <div class="stat-grid" style="margin-top:12px">
          ${tile('Life events this year', lifeThisYear)}
          ${tile('Favourites', favCount)}
          ${tile('In memory', deceased)}
          ${tile('Lost touch', lost, (deceased || lost) ? 'warm' : '')}
        </div>
      </section>

      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('users', 20)}</div>
          <div>
            <div class="card-header-title">Households</div>
            <div class="card-header-sub">${householdsWithPeople.length} active household${householdsWithPeople.length === 1 ? '' : 's'}</div>
          </div>
        </div>
        ${householdsWithPeople.length ? `
          <div class="list">
            ${householdsWithPeople.slice(0, 4).map((h) => `
              <a class="row row-link premium-row" href="#/household/${encodeURIComponent(h.id)}">
                <div class="row-icon-wrap">${UI().icon('home', 20)}</div>
                <span class="row-main">
                  <span class="row-title">${UI().esc(h.name || 'Unnamed household')}</span>
                  <span class="row-sub">${h.people.length} residents · ${h.address.city || h.address.street || 'no address'}</span>
                </span>
                ${UI().icon('chevron', 18)}
              </a>`).join('')}
          </div>
          <p class="muted small pad" style="text-align:center"><a href="#/households" class="link-inline">View all households →</a></p>
        ` : `<p class="empty-msg">${UI().icon('home', 32)}<h3>No households yet</h3><p>Create a household to group people who live together.</p></p>`}
      </section>

      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('heart', 20)}</div>
          <div>
            <div class="card-header-title">Special Thanks</div>
            <div class="card-header-sub">${tSummary.total} recorded</div>
          </div>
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
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : 'Unknown'} · ${UI().esc(t.date)}${t.note ? ` · ${UI().esc(t.note)}` : ''}${dirLabel}</span>
                  </span>
                  <span class="row-cta">${t.amount ? UI().esc(Kin.money(t.amount)) : ''}</span>
                </div>`;
            }).join('')}
          </div>
        ` : `<p class="empty-msg">No special thanks yet.</p>`}
        <p class="muted small pad" style="text-align:center"><a href="#/thanks" class="link-inline">View all special thanks →</a></p>
      </section>

      <section class="card premium-card">
        <div class="card-header gradient-row">
          <div class="card-header-icon">${UI().icon('receipt', 20)}</div>
          <div>
            <div class="card-header-title">Transactions History</div>
            <div class="card-header-sub">${recentTx.length} recent entries</div>
          </div>
        </div>
        ${recentTx.length ? `
          <div class="list">
            ${recentTx.map((tx) => {
              const c = tx.personId ? Kin.getContact(tx.personId) : null;
              let label = ''; let cls = ''; let icon = 'coins';
              if (tx.type === 'debt') {
                label = tx.subtype === 'out' ? 'Lent' : tx.subtype === 'in' ? 'Borrowed' : 'Gift';
                cls = tx.subtype === 'out' ? 'money-pos' : tx.subtype === 'in' ? 'money-neg' : 'warm';
                icon = tx.subtype === 'out' ? 'arrowUpRight' : tx.subtype === 'in' ? 'arrowDownLeft' : 'heart';
              } else if (tx.type === 'repayment') {
                label = 'Repayment'; cls = 'money-pos'; icon = 'repeat';
              } else if (tx.type === 'expense') {
                label = tx.title; cls = 'muted'; icon = 'receipt';
              } else if (tx.type === 'thank') {
                const k = Kin.THANK_KINDS.find((x) => x.value === tx.kind) || { icon: 'sparkle' };
                label = `${UI().icon(k.icon, 12)} ${UI().esc(tx.title)}`; cls = 'warm'; icon = k.icon;
              }
              const amt = tx.amount != null ? ` ${UI().esc(Kin.money(tx.amount))}` : '';
              return `
                <div class="row premium-row">
                  <div class="row-icon-wrap">${UI().icon(icon, 18)}</div>
                  <span class="row-main">
                    <span class="row-title">${label}${amt}</span>
                    <span class="row-sub">${c ? UI().esc(Kin.displayName(c)) : '—'} · ${UI().esc(tx.date)}${tx.note ? ` · ${UI().esc(tx.note)}` : ''}${tx.splitAmong && tx.splitAmong.length ? ` · split ${tx.splitAmong.length} ways` : ''}</span>
                  </span>
                  <span class="row-cta ${cls}">${tx.settled ? '✓' : ''}</span>
                </div>`;
            }).join('')}
          </div>
        ` : `<p class="empty-msg">No transactions yet.</p>`}
        <p class="muted small pad" style="text-align:center"><a href="#/insights" class="link-inline">Full history on Money cards →</a></p>
      </section>
    `;
  };

  /* ------------------------------------------------------ main view entry */
  Kin.views.insights = function (root, params) {
    const s = Kin.state();
    const tab = (params && params[0]) || 'insights';

    if (tab === 'households') {
      renderHouseholdsView(root, s);
      return;
    }
    if (tab === 'thanks') {
      renderThanksView(root, s);
      return;
    }
    if (tab === 'donations') {
      renderDonationsView(root, s);
      return;
    }
    renderInsightsOverview(root, s);
  };
})(window);