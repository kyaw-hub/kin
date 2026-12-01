/* Kin — settings, backup & install */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  Kin.views.settings = function (root) {
    const s = Kin.state();
    const me = s.settings.meId ? Kin.getContact(s.settings.meId) : null;
    const jobs = s.contacts.reduce((n, c) => n + ((c.career || []).length), 0);
    const counts = `${s.contacts.length} people · ${s.relationships.length} links · ${jobs} jobs · ${s.events.length} moments`;
    const installed = global.matchMedia && global.matchMedia('(display-mode: standalone)').matches;

    Kin.setHeader({ title: 'Settings', subtitle: 'Private by design', back: true });

    root.innerHTML = `
      <section class="card">
        <h3 class="card-title">You</h3>
        <button class="row row-btn" type="button" data-pick-me>
          ${me ? UI().avatar(me, 40) : `<span class="avatar avatar-ghost">${UI().icon('people', 18)}</span>`}
          <span class="row-main">
            <span class="row-title">${me ? UI().esc(Kin.displayName(me)) : 'Choose who you are'}</span>
            <span class="row-sub">${me ? 'The family tree opens on you' : 'Used to centre your family tree'}</span>
          </span>
          ${UI().icon('chevron', 18)}
        </button>
      </section>

      <section class="card">
        <h3 class="card-title">Appearance</h3>
        <div class="setting-row">
          <span>Theme</span>
          <div class="seg seg-inline">
            ${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark'], ['golden', 'Gold']].map(([v, l]) => `<button class="seg-btn ${s.settings.theme === v ? 'active' : ''}" type="button" data-theme="${v}">${l}</button>`).join('')}
          </div>
        </div>
        <div class="setting-row">
          <span>Sort people by</span>
          <div class="seg seg-inline">
            ${[['first', 'First name'], ['last', 'Last name']].map(([v, l]) => `<button class="seg-btn ${s.settings.sort === v ? 'active' : ''}" type="button" data-sort="${v}">${l}</button>`).join('')}
          </div>
        </div>
      </section>

      <section class="card">
        <h3 class="card-title">Reminders</h3>
        <div class="setting-row">
          <span>Look ahead</span>
          <select id="reminder-days" class="select">
            ${[7, 14, 30, 60].map((d) => `<option value="${d}" ${String(s.settings.reminderDays) === String(d) ? 'selected' : ''}>${d} days</option>`).join('')}
          </select>
        </div>
        <p class="muted small pad">The Dates tab highlights birthdays inside this window when you open the app. For reminders when the app is closed, export your birthdays to your phone calendar.</p>
      </section>

      <section class="card">
        <h3 class="card-title">Catch-up nudges</h3>
        <div class="setting-row">
          <span>Show on Home</span>
          <div class="seg seg-inline">
            <button class="seg-btn ${s.settings.showCatchUp ? 'active' : ''}" type="button" data-catchup-on="1">On</button>
            <button class="seg-btn ${!s.settings.showCatchUp ? 'active' : ''}" type="button" data-catchup-on="0">Off</button>
          </div>
        </div>
        <div class="setting-row">
          <span>Remind me after</span>
          <select id="catchup-days" class="select">
            ${[30, 60, 90, 180].map((d) => `<option value="${d}" ${String(s.settings.catchUpDays) === String(d) ? 'selected' : ''}>${d} days</option>`).join('')}
          </select>
        </div>
        <p class="muted small pad">Kin counts a visit, trip, event, call, message or social catch-up as being in touch. People past this window appear in “Time to catch up”.</p>
      </section>

      <section class="card">
        <h3 class="card-title">Backup</h3>
        <p class="muted small">Everything lives on this device only — including health notes and contact history. Export a backup file now and then, or before switching phones.</p>
        <div class="stack">
          <button class="btn btn-ghost" type="button" data-export-json>${UI().icon('download', 18)} Export backup (.json)</button>
          <button class="btn btn-ghost" type="button" data-share-backup>${UI().icon('send', 18)} Share / Save backup</button>
          <button class="btn btn-ghost" type="button" data-qr-backup>${UI().icon('qr', 18)} Quick transfer — all data in one QR</button>
          <button class="btn btn-ghost" type="button" data-import-json>${UI().icon('upload', 18)} Restore from backup</button>
          <button class="btn btn-ghost" type="button" data-export-ics>${UI().icon('calendar', 18)} Export birthdays (.ics)</button>
          <input type="file" id="import-input" accept="application/json,.json" hidden />
        </div>
        <p class="muted small pad">The QR quick transfer packs everything except photos into one code — the other person scans it with their camera and merges it into their own Kin.</p>
      </section>

      <section class="card">
        <h3 class="card-title">Money</h3>
        <div class="setting-row">
          <span>Currency</span>
          <select id="currency" class="select">
            ${Kin.CURRENCIES.map((c) => `<option value="${UI().esc(c)}" ${s.settings.currency === c ? 'selected' : ''}>${UI().esc(c)}</option>`).join('')}
          </select>
        </div>
        <p class="muted small pad">Used for lent / borrowed amounts and shared expenses. All amounts are assumed to be in this one currency.</p>
      </section>

      <section class="card">
        <h3 class="card-title">Google Drive <span class="chip chip-sm">optional</span></h3>
        <p class="muted small">Keep a free copy in your own Google Drive. Kin uses a Google OAuth client ID you create once — it can only see the “Kin backups” folder it makes. No Kin servers, no account with us.</p>
        <div class="kv"><span>Client ID</span><span>${Kin.drive.isConfigured() ? 'Set — change any time' : 'Not set yet'}</span></div>
        <div class="stack">
          <button class="btn btn-ghost" type="button" data-drive-setup>${UI().icon('key', 18)} ${Kin.drive.isConfigured() ? 'Change' : 'Set'} Google client ID</button>
          <button class="btn btn-ghost" type="button" data-drive-save>${UI().icon('cloud', 18)} Save backup to Drive</button>
          <button class="btn btn-ghost" type="button" data-drive-restore>${UI().icon('download', 18)} Restore from Drive</button>
        </div>
      </section>

      <section class="card">
        <h3 class="card-title">Install</h3>
        ${installed
          ? `<p class="muted small">Kin is running as an installed app. You're all set.</p>`
          : `<p class="muted small">Add Kin to your home screen so it opens like a normal app:</p>
             <ul class="bullets muted small">
               <li><strong>Android / Chrome:</strong> menu ⋮ → “Add to Home screen”.</li>
               <li><strong>iPhone / Safari:</strong> Share button → “Add to Home Screen”.</li>
             </ul>
             <button class="btn btn-primary" type="button" data-install hidden>${UI().icon('download', 18)} Install Kin</button>`}
      </section>

      <section class="card card-plain">
        <h3 class="card-title">Your data</h3>
        <div class="kv"><span>Saved</span><span>${UI().esc(counts)}</span></div>
        <div class="kv"><span>Storage</span><span>${Kin.storageMode() === 'idb' ? 'On device (IndexedDB)' : Kin.storageMode() === 'local' ? 'On device (browser storage)' : 'Temporary (memory only)'}</span></div>
        <div class="kv"><span>Last change</span><span>${new Date(s.updatedAt).toLocaleString()}</span></div>
        <div class="kv"><span>Last backed up</span><span>${s.settings.lastBackupAt ? new Date(s.settings.lastBackupAt).toLocaleString() : 'Never'}</span></div>
      </section>

      <section class="card card-plain">
        <h3 class="card-title">About</h3>
        <p class="muted small">Kin — a private contact and family book for keeping up with the people who matter. People, jobs and school, extended family and friendships, gender and blood group, hobbies, direct app links, birthdays, moments and contact history, regular group activities with attendance. A connected family chart you can export as an image, PDF or QR code, major life events, who is alive, in memory or lost touch, favourites and who you meet most. Share contacts as vCards or QR codes, track money lent and borrowed and split shared expenses. No account, no servers, no tracking. Version 7.0.</p>
      </section>

      <div class="danger-zone">
        <button class="btn btn-ghost btn-danger-text" type="button" data-erase>${UI().icon('trash', 18)} Erase all data</button>
      </div>
    `;

    root.querySelector('[data-pick-me]').addEventListener('click', async () => {
      const id = await UI().personPicker({ title: 'Who are you?', subtitle: 'Your tree will open on this person' });
      if (!id) return;
      if (id === '__new__') {
        const created = await Kin.openContactForm(null);
        if (!created) return;
        Kin.setSettings({ meId: created.id });
      } else {
        Kin.setSettings({ meId: id });
      }
      UI().toast('Saved');
    });

    root.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
      Kin.setSettings({ theme: b.getAttribute('data-theme') });
    }));
    root.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => {
      Kin.setSettings({ sort: b.getAttribute('data-sort') });
    }));
    root.querySelector('#reminder-days').addEventListener('change', (e) => {
      Kin.setSettings({ reminderDays: Number(e.target.value) });
    });
    root.querySelectorAll('[data-catchup-on]').forEach((b) => b.addEventListener('click', () => {
      Kin.setSettings({ showCatchUp: b.getAttribute('data-catchup-on') === '1' });
    }));
    root.querySelector('#catchup-days').addEventListener('change', (e) => {
      Kin.setSettings({ catchUpDays: Number(e.target.value) });
    });
    root.querySelector('#currency').addEventListener('change', (e) => {
      Kin.setSettings({ currency: e.target.value });
      UI().toast('Currency saved');
    });

    root.querySelector('[data-export-json]').addEventListener('click', () => {
      const stamp = new Date().toISOString().slice(0, 10);
      const data = JSON.stringify(Kin.exportData(), null, 2);
      UI().downloadFile(`kin-backup-${stamp}.json`, data);
      Kin.setSettings({ lastBackupAt: Date.now() });
      UI().toast('Backup file saved');
    });

    root.querySelector('[data-share-backup]').addEventListener('click', async () => {
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `kin-backup-${stamp}.json`;
      const data = JSON.stringify(Kin.exportData(), null, 2);
      Kin.setSettings({ lastBackupAt: Date.now() });

      if (navigator.share) {
        try {
          const file = new File([data], filename, { type: 'application/json' });
          await navigator.share({
            files: [file],
            title: 'Kin backup',
            text: `Kin family backup (${new Date().toLocaleDateString()})`
          });
          UI().toast('Backup shared');
          return;
        } catch (e) {
          // Share cancelled or unavailable — fall through to download.
        }
      }

      UI().downloadFile(filename, data);
      UI().toast('Backup file saved');
    });

    const importInput = root.querySelector('#import-input');
    root.querySelector('[data-import-json]').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        const count = (payload.data && payload.data.contacts ? payload.data.contacts : payload.contacts || []).length;
        const replace = await UI().confirm({
          title: 'Restore backup?',
          message: `This file has ${count} people. Choose “Replace” to overwrite what is on this device, or cancel and use a merge-safe import.`,
          confirmText: 'Replace everything',
          cancelText: 'Merge instead',
          danger: true
        });
        const mode = replace ? 'replace' : 'merge';
        const res = Kin.importData(payload, mode);
        UI().toast(`${mode === 'merge' ? 'Merged' : 'Restored'} ${res.count} people`);
      } catch (err) {
        UI().toast(err.message || 'Could not read that file', { error: true });
      } finally {
        importInput.value = '';
      }
    });

    root.querySelector('[data-export-ics]').addEventListener('click', () => Kin.exportCalendar());
    root.querySelector('[data-qr-backup]').addEventListener('click', () => Kin.share.dataQR());

    root.querySelector('[data-drive-setup]').addEventListener('click', () => openDriveSetup());
    root.querySelector('[data-drive-save]').addEventListener('click', async (ev) => {
      if (!Kin.drive.isConfigured()) { UI().toast('Set a Google client ID first', { error: true }); return openDriveSetup(); }
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        const file = await Kin.drive.save();
        UI().toast(`Saved to Drive: ${file.name}`);
      } catch (err) {
        UI().toast(err.message || 'Drive save failed', { error: true });
      } finally { btn.disabled = false; }
    });
    root.querySelector('[data-drive-restore]').addEventListener('click', () => openDriveRestore());

    const installBtn = root.querySelector('[data-install]');
    if (installBtn) {
      installBtn.hidden = !Kin.canInstall;
      installBtn.addEventListener('click', () => Kin.promptInstall && Kin.promptInstall());
    }

    root.querySelector('[data-erase]').addEventListener('click', async () => {
      const ok = await UI().confirm({
        title: 'Erase everything?',
        message: 'All people, family links and photos on this device will be deleted. Export a backup first if you might want it back.',
        confirmText: 'Erase all data',
        danger: true
      });
      if (ok) { Kin.clearAll(); UI().toast('All data erased'); location.hash = '#/people'; }
    });
  };

  /* ------------------------------------------------------- Google Drive */

  function openDriveSetup() {
    return new Promise((resolve) => {
      let settled = false;
      const body = `
        <form class="form" id="drive-setup-form" autocomplete="off" novalidate>
          <label class="field"><span>Google OAuth client ID</span>
            <input name="client-id" type="text" value="${UI().esc(Kin.drive.clientId())}" placeholder="1234567890-abc.apps.googleusercontent.com" />
          </label>
          <p class="muted small">Create one free at <strong>console.cloud.google.com</strong>:</p>
          <ol class="bullets muted small">
            <li>Create a project, then enable the <strong>Google Drive API</strong>.</li>
            <li>OAuth consent screen → External → add your Google account as a test user.</li>
            <li>Credentials → Create credentials → <strong>OAuth client ID</strong> → Web application.</li>
            <li>Authorised JavaScript origin: <code>${UI().esc(location.origin)}</code></li>
            <li>Paste the client ID below. It is stored only on this device.</li>
          </ol>
        </form>`;
      UI().sheet({
        title: 'Google Drive setup',
        subtitle: 'One-time, free, stays on this device',
        body,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
        onMount(el, close) {
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const v = el.querySelector('[name="client-id"]').value.trim();
            if (!v) { UI().toast('Paste a client ID', { error: true }); el.querySelector('[name="client-id"]').focus(); return; }
            Kin.drive.setClientId(v);
            settled = true;
            close();
            UI().toast('Client ID saved');
            resolve(v);
          });
        },
        onClose() { if (!settled) resolve(null); }
      });
    });
  }

  function openDriveRestore() {
    if (!Kin.drive.isConfigured()) { UI().toast('Set a Google client ID first', { error: true }); return openDriveSetup(); }
    return (async () => {
      let files;
      try {
        files = await Kin.drive.listBackups();
      } catch (err) {
        UI().toast(err.message || 'Could not list Drive backups', { error: true });
        return;
      }
      if (!files.length) { UI().toast('No Kin backups in Drive yet'); return; }

      const rows = files.map((f) => `
        <button class="row row-btn" type="button" data-file="${UI().esc(f.id)}" data-name="${UI().esc(f.name)}">
          <span class="row-icon">${UI().icon('file', 20)}</span>
          <span class="row-main"><span class="row-title">${UI().esc(f.name)}</span>
          <span class="row-sub">${UI().esc(String(f.modifiedTime || '').slice(0, 10))}</span></span>
          ${UI().icon('chevron', 18)}
        </button>`).join('');

      UI().sheet({
        title: 'Restore from Drive',
        subtitle: 'Pick a Kin backup file',
        body: `<div class="list">${rows}</div>`,
        onMount(el, close) {
          el.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
            const name = b.getAttribute('data-name');
            const fileId = b.getAttribute('data-file');
            close();
            try {
              const payload = await Kin.drive.restore(fileId);
              const count = (payload.data && payload.data.contacts ? payload.data.contacts : payload.contacts || []).length;
              const replace = await UI().confirm({
                title: `Restore ${UI().esc(name)}?`,
                message: `This backup has ${count} people. Replace everything on this device, or merge it in.`,
                confirmText: 'Replace everything',
                cancelText: 'Merge instead',
                danger: true
              });
              const mode = replace ? 'replace' : 'merge';
              const res = Kin.importData(payload, mode);
              UI().toast(`${mode === 'merge' ? 'Merged' : 'Restored'} ${res.count} people`);
            } catch (err) {
              UI().toast(err.message || 'Restore failed', { error: true });
            }
          }));
        }
      });
    })();
  }
})(window);
