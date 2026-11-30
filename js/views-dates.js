/* Kin — birthdays & dates view */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const dateState = { mode: 'upcoming' };

  function row(contact, birth) {
    const ageLine = birth.age != null ? `turns ${birth.age}` : 'birthday';
    const tone = birth.days === 0 ? 'chip-accent' : birth.days <= 7 ? 'chip-warm' : '';
    return `
      <a class="row" href="#/person/${encodeURIComponent(contact.id)}">
        ${UI().avatar(contact, 46)}
        <span class="row-main">
          <span class="row-title">${UI().esc(Kin.displayName(contact))}</span>
          <span class="row-sub">${UI().esc(UI().dateText(birth.date))} · ${ageLine}</span>
        </span>
        <span class="chip ${tone}">${UI().esc(UI().daysText(birth.days))}</span>
      </a>`;
  }

  Kin.views.dates = function (root) {
    const s = Kin.state();
    const withBirthday = s.contacts
      .map((c) => ({ contact: c, birth: Kin.nextBirthday(c.birthday) }))
      .filter((x) => x.birth);

    Kin.setHeader({
      title: 'Dates',
      subtitle: withBirthday.length ? `${withBirthday.length} birthday${withBirthday.length === 1 ? '' : 's'} saved` : 'Birthdays & reminders',
      actions: [{ icon: 'calendar', label: 'Export to calendar', onClick: exportCalendar }]
    });

    if (!withBirthday.length) {
      root.innerHTML = `<div class="empty">
        ${UI().icon('cake', 38)}
        <h3>No birthdays yet</h3>
        <p>Open a person and add their birthday — it will show up here, sorted by what's coming next.</p>
        <a class="btn btn-primary" href="#/people">${UI().icon('people', 18)} Go to people</a>
      </div>`;
      return;
    }

    const today = new Date();
    const todayMonth = today.getMonth();
    const windowDays = Number(Kin.getSettings().reminderDays) || 30;
    const sorted = withBirthday.slice().sort((a, b) => a.birth.days - b.birth.days);
    const soon = sorted.filter((x) => x.birth.days <= windowDays);
    const thisMonth = sorted.filter((x) => x.birth.date.getMonth() === todayMonth && x.birth.days <= 31);

    let html = '';

    if (dateState.mode === 'upcoming') {
      const soon30 = soon;
      const next = sorted.filter((x) => x.birth.days > windowDays).slice(0, 12);
      html += soon30.length ? `<div class="list">${soon30.map((x) => row(x.contact, x.birth)).join('')}</div>`
        : `<div class="card card-soft"><p class="muted small">No birthdays in the next ${windowDays} days.</p></div>`;
      if (next.length) {
        html += `<div class="list-letter">Later this year</div><div class="list">${next.map((x) => row(x.contact, x.birth)).join('')}</div>`;
      }
    } else {
      const byMonth = new Map();
      withBirthday.forEach((x) => {
        const m = x.birth.date.getMonth();
        if (!byMonth.has(m)) byMonth.set(m, []);
        byMonth.get(m).push(x);
      });
      for (let m = 0; m < 12; m++) {
        const items = byMonth.get(m);
        if (!items) continue;
        items.sort((a, b) => a.birth.date.getDate() - b.birth.date.getDate());
        html += `<div class="list-letter">${UI().MONTHS[m]}</div><div class="list">${items.map((x) => row(x.contact, x.birth)).join('')}</div>`;
      }
    }

    root.innerHTML = `
      ${soon.length ? `<div class="banner">
        ${UI().icon('cake', 20)}
        <div><strong>${soon.length === 1 ? '1 birthday' : soon.length + ' birthdays'} in the next ${windowDays} days</strong>
        <span class="muted small">${UI().esc(soon.slice(0, 3).map((x) => `${x.contact.first || Kin.displayName(x.contact)} ${UI().daysText(x.birth.days).toLowerCase()}`).join(' · '))}</span></div>
      </div>` : ''}
      ${thisMonth.length ? `<p class="muted small page-note">${thisMonth.length} birthday${thisMonth.length === 1 ? '' : 's'} in ${UI().MONTHS[todayMonth]}.</p>` : ''}

      <div class="seg" role="tablist">
        <button class="seg-btn ${dateState.mode === 'upcoming' ? 'active' : ''}" type="button" data-mode="upcoming" role="tab">Coming up</button>
        <button class="seg-btn ${dateState.mode === 'all' ? 'active' : ''}" type="button" data-mode="all" role="tab">All months</button>
      </div>

      ${html}

      <section class="card card-soft calendar-hint">
        <h3 class="card-title">${UI().icon('calendar', 18)} Get reminders on your phone</h3>
        <p class="muted small">This app keeps everything on your device, so it can't wake you up in the background. Export your birthdays as a calendar file and your phone's own calendar will remind you every year.</p>
        <button class="btn btn-ghost sm" type="button" data-export>${UI().icon('download', 16)} Export .ics file</button>
      </section>
    `;

    root.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => { dateState.mode = b.getAttribute('data-mode'); Kin.rerender(); });
    });
    const exp = root.querySelector('[data-export]');
    if (exp) exp.addEventListener('click', exportCalendar);
  };

  function exportCalendar() {
    const s = Kin.state();
    if (!s.contacts.some((c) => c.birthday)) {
      Kin.UI.toast('No birthdays to export yet', { error: true });
      return;
    }
    const ics = Kin.buildICS();
    Kin.UI.downloadFile('kin-birthdays.ics', ics, 'text/calendar');
    Kin.UI.toast('Calendar file saved — open it to import');
  }

  Kin.exportCalendar = exportCalendar;
})(window);
