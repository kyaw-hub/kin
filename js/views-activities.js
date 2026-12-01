/* Kin — activities: regular group get-togethers with attendance */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  function activityChip(a) {
    const cat = Kin.ACTIVITY_CATEGORIES.find((c) => c.value === a.category) || Kin.ACTIVITY_CATEGORIES[4];
    const next = Kin.nextActivityDate(a);
    return `
      <div class="card">
        <div class="card-title-row">
          <h3 class="card-title">${cat.emoji} ${UI().esc(a.name)}</h3>
          <span class="chip chip-act-cat">${UI().esc(cat.label)}</span>
        </div>
        <div class="kv"><span>Usual day</span><span>${a.usualDay >= 0 ? Kin.DAYS[a.usualDay] : 'Flexible / occasional'}</span></div>
        ${a.usualTime ? `<div class="kv"><span>Usual time</span><span>${UI().esc(a.usualTime)}</span></div>` : ''}
        <div class="kv"><span>Usual people</span><span>${(a.usualPeople || []).map((pId) => { const p = Kin.getContact(pId); return p ? UI().esc(Kin.displayName(p)) : '—'; }).join(', ') || 'None set'}</span></div>
        ${next ? `<div class="kv"><span>Next ${Kin.DAYS[a.usualDay]}</span><span>${UI().esc(next)}</span></div>` : ''}
        <div class="btn-row" style="margin-top:8px">
          <button class="btn btn-ghost sm" type="button" data-log-session="${UI().esc(a.id)}">${UI().icon('home', 16)} Log session</button>
          <button class="btn btn-ghost sm" type="button" data-edit-act="${UI().esc(a.id)}">${UI().icon('edit', 16)} Edit</button>
        </div>
      </div>`;
  }

  Kin.views.activities = function (root) {
    const s = Kin.state();
    const acts = (s.activities || []).filter((a) => a.active).sort((a, b) => a.name.localeCompare(b.name));

    Kin.setHeader({
      title: 'Activities',
      subtitle: 'Regular get-togethers',
      back: true,
      actions: [{ icon: 'plus', label: 'Add activity', onClick: () => openActivityForm(null) }]
    });

    root.innerHTML = `
      ${acts.length ? `<div class="list">${acts.map(activityChip).join('')}</div>` : `
        <div class="empty">
          ${UI().icon('users', 38)}
          <h3>No activities yet</h3>
          <p>Add a regular get-together — football every Saturday, a monthly hike, occasional golf…</p>
          <button class="btn btn-primary" type="button" data-add-act>${UI().icon('plus', 18)} Add activity</button>
        </div>`}
    `;

    root.querySelectorAll('[data-log-session]').forEach((b) => {
      b.addEventListener('click', () => openLogSession(Kin.getActivity(b.getAttribute('data-log-session'))));
    });
    root.querySelectorAll('[data-edit-act]').forEach((b) => {
      b.addEventListener('click', () => openActivityForm(Kin.getActivity(b.getAttribute('data-edit-act'))));
    });
    const addBtn = root.querySelector('[data-add-act]');
    if (addBtn) addBtn.addEventListener('click', () => openActivityForm(null));
  };

  Kin.views.activity = function (root, params) {
    const id = decodeURIComponent(params[0] || '');
    const a = Kin.getActivity(id);
    if (!a) {
      Kin.setHeader({ title: 'Not found', back: true });
      root.innerHTML = `<div class="empty">${UI().icon('info', 34)}<h3>Activity gone</h3><p>It may have been deleted.</p></div>`;
      return;
    }

    const sessions = (Kin.events() || []).filter((e) => e.activityId === id).sort((x, y) => (parseYMD(y.date) || 0) - (parseYMD(x.date) || 0));
    const cat = Kin.ACTIVITY_CATEGORIES.find((c) => c.value === a.category) || Kin.ACTIVITY_CATEGORIES[4];

    Kin.setHeader({
      title: a.name,
      subtitle: cat.label,
      back: true,
      actions: [
        { icon: 'edit', label: 'Edit', onClick: () => openActivityForm(a) },
        { icon: 'home', label: 'Log session', onClick: () => openLogSession(a) }
      ]
    });

    const usualPeopleHtml = (a.usualPeople || []).map((pId) => {
      const p = Kin.getContact(pId);
      return p ? `<span class="chip chip-person chip-sm">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></span>` : '';
    }).join('');

    root.innerHTML = `
      <div class="hero">
        <div class="hero-text">
          <h2>${UI().esc(a.name)}</h2>
          <p class="muted small">${cat.emoji} ${UI().esc(cat.label)} · ${a.usualDay >= 0 ? Kin.DAYS[a.usualDay] : 'Flexible'}${a.usualTime ? ` · ${UI().esc(a.usualTime)}` : ''}</p>
          <div class="chips">${usualPeopleHtml || '<span class="chips-empty">No usual people set</span>'}</div>
        </div>
      </div>

      <section class="card">
        <h3 class="card-title">Sessions</h3>
        ${sessions.length ? `
          <div class="list">
            ${sessions.map((e) => {
              const att = (e.attendance || []).map((at) => {
                const p = Kin.getContact(at.personId);
                const st = Kin.ATTEND_STATUS.find((s) => s.value === at.status);
                return `<span class="chip chip-attend chip-attend-${at.status}" style="--att-color:${st.color}">${p ? UI().esc(Kin.displayName(p)) : '?'}${at.note ? ` · ${UI().esc(at.note)}` : ''}</span>`;
              }).join('');
              return `
                <a class="row row-link" href="#/moment/${UI().esc(e.id)}">
                  <span class="row-main">
                    <span class="row-title">${UI().esc(e.title || 'Session')}</span>
                    <span class="row-sub">${UI().esc(e.date)} · ${UI().esc(e.place || '')}</span>
                  </span>
                  <span class="row-cta">${UI().icon('chevron', 14)}</span>
                </a>
                <div class="attend-row">${att}</div>`;
            }).join('')}
          </div>` : `<p class="muted small pad">No sessions logged yet.</p>`}
        <button class="btn btn-primary" type="button" data-log-session>${UI().icon('home', 18)} Log a session</button>
      </section>

      <div class="danger-zone">
        <button class="btn btn-ghost btn-danger-text" type="button" data-delete-act>${UI().icon('trash', 18)} Delete activity</button>
      </div>
    `;

    root.querySelector('[data-log-session]').addEventListener('click', () => openLogSession(a));
    root.querySelector('[data-delete-act]').addEventListener('click', async () => {
      const ok = await UI().confirm({
        title: `Delete ${UI().esc(a.name)}?`,
        message: 'Sessions already logged will stay in your history but lose their activity link.',
        confirmText: 'Delete activity',
        danger: true
      });
      if (ok) { Kin.deleteActivity(id); location.hash = '#/activities'; }
    });
  };

  /* -------------------------------------------------------------- forms */

  function openActivityForm(activity) {
    return new Promise((resolve) => {
    const isNew = !activity;
    const a = activity || {};
    let settled = false;

    const catOpts = Kin.ACTIVITY_CATEGORIES.map((c) =>
      `<option value="${c.value}" ${a.category === c.value ? 'selected' : ''}>${c.emoji} ${c.label}</option>`).join('');
    const dayOpts = Kin.DAYS.map((d, i) =>
      `<option value="${i}" ${a.usualDay === i ? 'selected' : ''}>${d}</option>`).join('');

    const body = `
      <form class="form" id="activity-form" autocomplete="off" novalidate>
        <label class="field"><span>Activity name</span><input name="name" type="text" value="${UI().esc(a.name || '')}" placeholder="e.g. Saturday football" required /></label>
        <label class="field"><span>Category</span><select name="category">${catOpts}</select></label>
        <div class="field-grid">
          <label class="field"><span>Usual day</span><select name="usual-day"><option value="-1">Flexible / occasional</option>${dayOpts}</select></label>
          <label class="field"><span>Usual time</span><input name="usual-time" type="time" value="${UI().esc(a.usualTime || '')}" /></label>
        </div>
        <label class="field"><span>Usual people</span>
          <button class="btn btn-ghost sm" type="button" id="pick-usual">${UI().icon('users', 16)} Choose usual people</button>
          <div id="usual-people-chips">${(a.usualPeople || []).map((pId) => {
            const p = Kin.getContact(pId);
            return p ? `<span class="chip chip-person chip-sm" data-rem-usual="${UI().esc(pId)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>${UI().icon('x', 12)}</span>` : '';
          }).join('')}</div>
          <small class="hint">People who usually join. You can change who attends each session.</small>
        </label>
        <label class="field"><span>Active</span>
          <div class="switch-row">
            <input type="checkbox" name="active" ${a.active !== false ? 'checked' : ''} />
            <span>Show this activity in the list</span>
          </div>
        </label>
      </form>`;

    const chosen = new Set(a.usualPeople || []);

    UI().sheet({
      title: isNew ? 'Add activity' : 'Edit activity',
      subtitle: isNew ? 'A regular get-together with friends' : '',
      full: true,
      body,
      footer: `
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} ${isNew ? 'Add' : 'Save'}</button>`,
      onMount(el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', () => close());

        const pickBtn = el.querySelector('#pick-usual');
        pickBtn.addEventListener('click', async () => {
          const picked = await UI().multiPicker({
            title: 'Choose usual people',
            subtitle: 'Who normally joins this activity',
            selected: Array.from(chosen)
          });
          if (!picked) return;
          picked.forEach((id) => { if (id !== '__new__') chosen.add(id); });
          renderChips();
        });

        el.querySelector('#usual-people-chips').addEventListener('click', (ev) => {
          const rm = ev.target.closest('[data-rem-usual]');
          if (rm) { chosen.delete(rm.getAttribute('data-rem-usual')); renderChips(); }
        });

        function renderChips() {
          const wrap = el.querySelector('#usual-people-chips');
          wrap.innerHTML = Array.from(chosen).map((pId) => {
            const p = Kin.getContact(pId);
            return p ? `<span class="chip chip-person chip-sm" data-rem-usual="${UI().esc(pId)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>${UI().icon('x', 12)}</span>` : '';
          }).join('');
        }

        el.querySelector('[data-save]').addEventListener('click', () => {
          const form = el.querySelector('#activity-form');
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const name = get('name').trim();
          if (!name) { UI().toast('Add a name', { error: true }); form.querySelector('[name="name"]').focus(); return; }
          const payload = {
            name,
            category: get('category'),
            usualDay: get('usual-day') ? Number(get('usual-day')) : -1,
            usualTime: get('usual-time'),
            usualPeople: Array.from(chosen),
            active: form.querySelector('[name="active"]').checked
          };
          let saved;
          if (isNew) saved = Kin.addActivity(payload);
          else saved = Kin.updateActivity(a.id, payload);
          settled = true;
          close();
          UI().toast(isNew ? `${UI().esc(saved.name)} added` : 'Saved');
          resolve(saved);
        });
      },
      onClose() { if (!settled) resolve(null); }
    });
    });
  }

  function openLogSession(activity) {
    return new Promise((resolve) => {
    const s = Kin.state();
    const now = new Date();
    now.setSeconds(0, 0);
    const defaultDate = Kin.toYMD(now);
    const defaultTime = now.toTimeString().slice(0, 5);

    let settled = false;
    const chosen = new Set((activity.usualPeople || []).filter((pId) => Kin.getContact(pId)));
    const attendStatus = new Map(); // personId -> 'attending'|'busy'|'maybe'

    (activity.usualPeople || []).forEach((pId) => attendStatus.set(pId, 'attending'));

    const peopleList = s.contacts.slice().sort((a, b) => Kin.displayName(a).localeCompare(Kin.displayName(b), undefined, { sensitivity: 'base' }));

    const personRow = (p) => {
      const inUsual = chosen.has(p.id);
      const st = attendStatus.get(p.id) || 'attending';
      const stSel = Kin.ATTEND_STATUS.map((s) =>
        `<option value="${s.value}" ${st === s.value ? 'selected' : ''}>${s.label}</option>`).join('');
      return `
        <div class="attend-person-row" data-attend-person="${UI().esc(p.id)}">
          <span class="attend-person-avatar">${UI().avatar(p, 32)}</span>
          <span class="attend-person-name">${UI().esc(Kin.displayName(p))}</span>
          <label class="field" style="margin:0;min-width:110px"><span>Status</span>
            <select name="attend-${UI().esc(p.id)}">${stSel}</select>
          </label>
          ${inUsual ? `<span class="chip chip-sm chip-attend-chip chip-attend-usual">Usual</span>` : ''}
          <label class="switch-row" style="margin:0">
            <input type="checkbox" name="invite-${UI().esc(p.id)}" ${inUsual ? 'checked' : ''} />
            <span>Invite</span>
          </label>
        </div>`;
    };

    const body = `
      <form class="form" id="log-session-form" autocomplete="off" novalidate>
        <label class="field"><span>Session name</span><input name="title" type="text" value="${UI().esc(activity.name)}" required /></label>
        <div class="field-grid">
          <label class="field"><span>Date</span><input name="date" type="date" value="${UI().esc(defaultDate)}" /></label>
          <label class="field"><span>Time</span><input name="time" type="time" value="${UI().esc(defaultTime)}" /></label>
        </div>
        <label class="field"><span>Place</span><input name="place" type="text" value="${UI().esc('')}" placeholder="e.g. Local pitch" /></label>
        <label class="field"><span>Notes</span><textarea name="notes" rows="2" placeholder="What happened, who scored…"></textarea></label>
        <label class="field"><span>Open invitation</span>
          <div class="switch-row">
            <input type="checkbox" name="open-invitation" />
            <span>Anyone can see and join this session</span>
          </div>
        </label>
        <h4 class="card-title">Who attended</h4>
        <div class="attend-list">${peopleList.map(personRow).join('')}</div>
        <label class="field"><span>Add more people</span>
          <button class="btn btn-ghost sm" type="button" id="add-more-person">${UI().icon('plus', 16)} Add person</button>
          <div id="extra-people-chips"></div>
        </label>
      </form>`;

    const extra = new Set();

    UI().sheet({
      title: 'Log session',
      subtitle: activity.name,
      full: true,
      body,
      footer: `
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save session</button>`,
      onMount(el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', () => close());

        el.querySelectorAll('select[name^="attend-"]').forEach((sel) => {
          sel.addEventListener('change', (ev) => {
            const id = ev.target.getAttribute('name').replace('attend-', '');
            attendStatus.set(id, sel.value);
          });
        });

        el.querySelectorAll('input[name^="invite-"]').forEach((cb) => {
          cb.addEventListener('change', (ev) => {
            const id = ev.target.getAttribute('name').replace('invite-', '');
            if (cb.checked) chosen.add(id); else chosen.delete(id);
          });
        });

        const addBtn = el.querySelector('#add-more-person');
        addBtn.addEventListener('click', async () => {
          const picked = await UI().multiPicker({
            title: 'Add person to session',
            subtitle: 'Who took part',
            selected: [],
            exclude: Array.from(new Set([...chosen, ...extra]))
          });
          if (!picked) return;
          picked.forEach((id) => { if (id !== '__new__') extra.add(id); });
          renderExtra();
        });

        el.querySelector('#extra-people-chips').addEventListener('click', (ev) => {
          const rm = ev.target.closest('[data-rem-extra]');
          if (rm) { extra.delete(rm.getAttribute('data-rem-extra')); renderExtra(); }
        });

        function renderExtra() {
          const wrap = el.querySelector('#extra-people-chips');
          wrap.innerHTML = Array.from(extra).map((pId) => {
            const p = Kin.getContact(pId);
            return p ? `<span class="chip chip-person chip-sm" data-rem-extra="${UI().esc(pId)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span>${UI().icon('x', 12)}</span>` : '';
          }).join('');
        }

        el.querySelector('[data-save]').addEventListener('click', () => {
          const form = el.querySelector('#log-session-form');
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const title = get('title').trim();
          if (!title) { UI().toast('Add a name', { error: true }); form.querySelector('[name="title"]').focus(); return; }
          const date = get('date') || defaultDate;
          const time = get('time');
          const fullDate = time ? `${date}T${time}:00` : date;
          const people = Array.from(new Set([...chosen, ...extra])).filter((pId) => Kin.getContact(pId));
          const attendance = people.map((pId) => ({
            personId: pId,
            status: attendStatus.get(pId) || 'attending',
            note: ''
          }));
          const e = {
            type: 'activity',
            title,
            date,
            place: get('place'),
            notes: get('notes'),
            people,
            direction: '', via: '',
            activityId: activity.id,
            attendance,
            openInvitation: !!form.querySelector('[name="open-invitation"]').checked,
            meetups: [],
            createdAt: Date.now(), updatedAt: Date.now()
          };
          Kin.addEvent(e);
          settled = true;
          close();
          UI().toast('Session logged');
          resolve(e);
        });
      },
      onClose() { if (!settled) resolve(null); }
    });
    });
  }

  Kin.openActivityForm = openActivityForm;
  Kin.openLogSession = openLogSession;
})(window);
