/* Kin — data layer: state, IndexedDB persistence, relationships, birthdays */
(function (global) {
  'use strict';

  const IDB_NAME = 'kin-db';
  const IDB_STORE = 'kv';
  const LS_KEY = 'kin-state-v1';
  const SCHEMA = 2;

  let state = null;
  let storage = 'idb';            // idb | local | memory
  let dbPromise = null;
  let saveTimer = null;
  const listeners = new Set();

  let readyResolve;
  const ready = new Promise((r) => { readyResolve = r; });

  /* ------------------------------------------------------------------ utils */

  function uid(prefix) {
    const rnd = (global.crypto && global.crypto.randomUUID)
      ? global.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
    return (prefix || 'id') + '_' + rnd;
  }

  function splitTags(v) {
    return String(v).split(',').map((t) => t.trim()).filter(Boolean);
  }

  function startOfDay(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function blankState() {
    return {
      schema: SCHEMA,
      contacts: [],
      relationships: [],
      events: [],
      settings: {
        theme: 'system', reminderDays: 14, meId: null, sort: 'first',
        catchUpDays: 60, showCatchUp: true
      },
      updatedAt: Date.now()
    };
  }

  /* ------------------------------------------------------------ date utils */

  function parseYMD(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }

  function toYMD(d) {
    const x = d instanceof Date ? d : new Date(d);
    if (!x || isNaN(x)) return '';
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  }

  function todayYMD() { return toYMD(new Date()); }

  function daysBetween(from, to) {
    return Math.round((startOfDay(to) - startOfDay(from)) / 86400000);
  }


  /* -------------------------------------------------------------- storage */

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) { reject(new Error('no-indexeddb')); return; }
      let req;
      try { req = global.indexedDB.open(IDB_NAME, 1); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('idb-open-failed'));
      req.onblocked = () => reject(new Error('idb-blocked'));
    });
    return dbPromise;
  }

  function idbRun(mode, fn) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, mode);
      const store = tx.objectStore(IDB_STORE);
      let result;
      try { result = fn(store); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('idb-aborted'));
    }));
  }

  function idbGet() { return idbRun('readonly', (s) => s.get('state')); }
  function idbSet(value) { return idbRun('readwrite', (s) => s.put(value, 'state')); }

  function lsSave() {
    try {
      global.localStorage.setItem(LS_KEY, JSON.stringify(state));
      storage = 'local';
      return true;
    } catch (e) {
      storage = 'memory';
      return false;
    }
  }

  function scheduleSave() {
    state.updatedAt = Date.now();
    if (storage === 'memory') { lsSave(); return; }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 120);
  }

  async function flush() {
    if (!state) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    if (storage === 'local') { lsSave(); return; }
    try {
      await idbSet(state);
    } catch (e) {
      lsSave();
    }
  }

  function commit() {
    scheduleSave();
    for (const fn of Array.from(listeners)) {
      try { fn(state); } catch (e) { console.error('[kin] listener failed', e); }
    }
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('pagehide', () => { if (saveTimer) flush(); });
    global.addEventListener('beforeunload', () => { if (saveTimer) flush(); });
    global.document.addEventListener('visibilitychange', () => {
      if (global.document.visibilityState === 'hidden' && saveTimer) flush();
    });
  }

  /* -------------------------------------------------------------- migrate */

  function migrate(input) {
    const base = blankState();
    const s = Object.assign({}, base, input || {});
    s.schema = SCHEMA;
    s.contacts = Array.isArray(s.contacts) ? s.contacts : [];
    s.relationships = Array.isArray(s.relationships) ? s.relationships : [];
    s.events = Array.isArray(s.events) ? s.events : [];
    s.settings = Object.assign({}, base.settings, s.settings || {});

    s.contacts = s.contacts.filter((c) => c && typeof c === 'object').map((c) => {
      if (!c.id) c.id = uid('p');
      c.first = c.first || c.name || '';
      c.last = c.last || '';
      c.nickname = c.nickname || '';
      c.phones = Array.isArray(c.phones) ? c.phones.filter(Boolean) : [];
      c.emails = Array.isArray(c.emails) ? c.emails.filter(Boolean) : [];
      c.tags = Array.isArray(c.tags) ? c.tags : (typeof c.tags === 'string' ? splitTags(c.tags) : []);
      c.address = c.address && typeof c.address === 'object' ? c.address : {};
      c.birthday = normalizeBirthday(c.birthday);
      c.notes = c.notes || '';
      c.photo = c.photo || '';
      c.lastContacted = parseYMD(c.lastContacted) ? c.lastContacted : '';
      c.createdAt = c.createdAt || Date.now();
      c.updatedAt = c.updatedAt || c.createdAt;
      return c;
    });

    const ids = new Set(s.contacts.map((c) => c.id));
    s.relationships = s.relationships.filter((r) =>
      r && ids.has(r.a) && ids.has(r.b) && r.a !== r.b &&
      ['parent', 'partner', 'sibling'].includes(r.type)
    ).map((r) => ({ id: r.id || uid('r'), type: r.type, a: r.a, b: r.b, note: r.note || '', createdAt: r.createdAt || Date.now() }));

    s.events = s.events.filter((e) => e && typeof e === 'object').map((e) => ({
      id: e.id || uid('e'),
      type: ['visit', 'trip', 'event'].includes(e.type) ? e.type : 'event',
      title: String(e.title || '').slice(0, 120),
      date: parseYMD(e.date) ? e.date : todayYMD(),
      endDate: parseYMD(e.endDate) && parseYMD(e.endDate) >= parseYMD(e.date) ? e.endDate : '',
      place: String(e.place || ''),
      notes: String(e.notes || ''),
      people: Array.isArray(e.people) ? e.people.filter((p) => ids.has(p)) : [],
      createdAt: e.createdAt || Date.now(),
      updatedAt: e.updatedAt || e.createdAt || Date.now()
    }));

    if (s.settings.meId && !ids.has(s.settings.meId)) s.settings.meId = null;
    return s;
  }

  /* ------------------------------------------------------------- contacts */

  function displayName(c) {
    if (!c) return '';
    const n = [c.first, c.last].filter(Boolean).join(' ').trim();
    return n || c.nickname || 'Unnamed';
  }

  function sortKey(c) {
    const s = getSettings();
    const a = (s.sort === 'last' ? [c.last, c.first] : [c.first, c.last]).filter(Boolean).join(' ');
    return a.toLowerCase() || displayName(c).toLowerCase();
  }

  function matchContact(c, q) {
    if (!q) return true;
    const hay = [
      c.first, c.last, c.nickname, c.notes,
      (c.tags || []).join(' '),
      (c.phones || []).map((p) => p.number).join(' '),
      (c.emails || []).join(' '),
      Object.values(c.address || {}).join(' ')
    ].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every((term) => hay.includes(term));
  }

  function getContact(id) { return state.contacts.find((c) => c.id === id) || null; }

  function addContact(data) {
    const now = Date.now();
    const c = Object.assign({
      id: uid('p'), first: '', last: '', nickname: '', phones: [], emails: [],
      address: {}, birthday: null, notes: '', photo: '', tags: [], createdAt: now, updatedAt: now
    }, data || {});
    c.id = c.id || uid('p');
    state.contacts.push(c);
    commit();
    return c;
  }

  function updateContact(id, patch) {
    const c = getContact(id);
    if (!c) return null;
    Object.assign(c, patch, { updatedAt: Date.now() });
    commit();
    return c;
  }

  function deleteContact(id) {
    state.contacts = state.contacts.filter((c) => c.id !== id);
    state.relationships = state.relationships.filter((r) => r.a !== id && r.b !== id);
    state.events.forEach((e) => { e.people = e.people.filter((p) => p !== id); });
    if (state.settings.meId === id) state.settings.meId = null;
    commit();
  }

  /* --------------------------------------------------------- relationships */

  function getRelationships() { return state.relationships; }

  function partnersOf(id) {
    return state.relationships
      .filter((r) => r.type === 'partner' && (r.a === id || r.b === id))
      .map((r) => getContact(r.a === id ? r.b : r.a)).filter(Boolean);
  }

  function parentsOf(id) {
    return state.relationships
      .filter((r) => r.type === 'parent' && r.b === id)
      .map((r) => getContact(r.a)).filter(Boolean);
  }

  function childrenOf(id) {
    return state.relationships
      .filter((r) => r.type === 'parent' && r.a === id)
      .map((r) => getContact(r.b)).filter(Boolean);
  }

  function siblingsOf(id) {
    const out = new Map();
    state.relationships.forEach((r) => {
      if (r.type === 'sibling' && (r.a === id || r.b === id)) {
        const other = getContact(r.a === id ? r.b : r.a);
        if (other) out.set(other.id, other);
      }
    });
    parentsOf(id).forEach((p) => {
      childrenOf(p.id).forEach((sib) => { if (sib.id !== id) out.set(sib.id, sib); });
    });
    return Array.from(out.values());
  }

  function descendantsOf(id, seen) {
    seen = seen || new Set();
    childrenOf(id).forEach((c) => {
      if (seen.has(c.id)) return;
      seen.add(c.id);
      descendantsOf(c.id, seen);
    });
    return seen;
  }

  function relationExists(type, a, b) {
    return state.relationships.some((r) => {
      if (r.type !== type) return false;
      if (type === 'partner' || type === 'sibling') {
        return (r.a === a && r.b === b) || (r.a === b && r.b === a);
      }
      return r.a === a && r.b === b;
    });
  }

  function addRelationship(type, a, b) {
    if (!type || !a || !b || a === b) return { error: 'Pick two different people.' };
    if (!getContact(a) || !getContact(b)) return { error: 'That person no longer exists.' };
    if (relationExists(type, a, b)) return { error: 'That link already exists.' };
    if (type === 'parent' && descendantsOf(b).has(a)) {
      return { error: 'That would create a loop in the family tree.' };
    }
    const rel = { id: uid('r'), type, a, b, note: '', createdAt: Date.now() };
    state.relationships.push(rel);
    commit();
    return { rel };
  }

  function removeRelationship(id) {
    state.relationships = state.relationships.filter((r) => r.id !== id);
    commit();
  }

  /* --------------------------------------------------------------- events */

  const EVENT_TYPES = { visit: 'Visit', trip: 'Trip', event: 'Event' };

  function events() {
    return state.events.slice().sort((a, b) => {
      const d = (parseYMD(b.date) - parseYMD(a.date));
      if (d !== 0) return d;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function getEvent(id) { return state.events.find((e) => e.id === id) || null; }

  function addEvent(data) {
    const now = Date.now();
    const e = {
      id: uid('e'),
      type: 'event',
      title: '',
      date: todayYMD(),
      endDate: '',
      place: '',
      notes: '',
      people: [],
      createdAt: now,
      updatedAt: now
    };
    Object.assign(e, data || {});
    e.id = e.id || uid('e');
    e.people = Array.isArray(e.people) ? e.people.filter((id) => getContact(id)) : [];
    state.events.push(e);
    commit();
    return e;
  }

  function updateEvent(id, patch) {
    const e = getEvent(id);
    if (!e) return null;
    Object.assign(e, patch, { updatedAt: Date.now() });
    if (Array.isArray(e.people)) e.people = e.people.filter((pid) => getContact(pid));
    if (e.endDate && parseYMD(e.endDate) < parseYMD(e.date)) e.endDate = '';
    commit();
    return e;
  }

  function deleteEvent(id) {
    state.events = state.events.filter((e) => e.id !== id);
    commit();
  }

  function eventsFor(contactId) {
    return events().filter((e) => e.people.includes(contactId));
  }

  function upcomingEvents() {
    const today = startOfDay(new Date());
    return state.events
      .filter((e) => parseYMD(e.date) && parseYMD(e.date) >= today)
      .sort((a, b) => parseYMD(a.date) - parseYMD(b.date));
  }

  /* ------------------------------------------------------------ catch up */

  function lastSeen(id) {
    const c = getContact(id);
    if (!c) return null;
    let last = parseYMD(c.lastContacted);
    state.events.forEach((e) => {
      if (!e.people.includes(id)) return;
      const d = parseYMD(e.endDate) || parseYMD(e.date);
      if (!d) return;
      const today = startOfDay(new Date());
      if (d > today) return; // future plans do not count as seeing someone
      if (!last || d > last) last = d;
    });
    return last;
  }

  function daysSinceSeen(id) {
    const last = lastSeen(id);
    if (!last) return null;
    return daysBetween(last, new Date());
  }

  function catchUpList(limit) {
    const today = new Date();
    const threshold = Number(getSettings().catchUpDays) || 60;
    const list = state.contacts.map((c) => {
      const last = lastSeen(c.id);
      // People you have just added should not be nagged about straight away.
      const baseline = last || startOfDay(new Date(c.createdAt || Date.now()));
      return { contact: c, last, days: daysBetween(baseline, today), never: !last };
    }).filter((x) => x.days >= threshold)
      .sort((a, b) => b.days - a.days);
    return typeof limit === 'number' ? list.slice(0, limit) : list;
  }

  function markSeen(id, date) {
    const c = getContact(id);
    if (!c) return;
    c.lastContacted = date || todayYMD();
    c.updatedAt = Date.now();
    commit();
  }

  /* ------------------------------------------------------------ birthdays */

  function normalizeBirthday(b) {
    if (!b) return null;
    if (typeof b === 'string') {
      const m = b.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (m) return { y: +m[1], m: +m[2], d: +m[3] };
      const md = b.trim().match(/^(\d{1,2})[-/](\d{1,2})$/);
      if (md) return { y: null, m: +md[1], d: +md[2] };
      return null;
    }
    if (typeof b === 'object' && b.m && b.d) {
      return { y: b.y ? +b.y : null, m: +b.m, d: +b.d };
    }
    return null;
  }

  function nextBirthday(b, from) {
    if (!b || !b.m || !b.d) return null;
    const today = startOfDay(from || new Date());
    for (let add = 0; add <= 2; add++) {
      const year = today.getFullYear() + add;
      let date = new Date(year, b.m - 1, b.d);
      if (date.getMonth() !== b.m - 1) date = new Date(year, b.m, 1); // Feb 29 → Mar 1
      if (date.getTime() >= today.getTime()) {
        return {
          date,
          days: Math.round((date - today) / 86400000),
          age: b.y ? year - b.y : null
        };
      }
    }
    return null;
  }

  function upcomingBirthdays(withinDays) {
    const limit = typeof withinDays === 'number' ? withinDays : Infinity;
    return state.contacts
      .map((c) => ({ contact: c, birth: nextBirthday(c.birthday) }))
      .filter((x) => x.birth && x.birth.days <= limit)
      .sort((x, y) => x.birth.days - y.birth.days);
  }

  /* --------------------------------------------------------------- export */

  function exportData() {
    return {
      app: 'kin',
      schema: SCHEMA,
      exportedAt: new Date().toISOString(),
      data: state
    };
  }

  function importData(payload, mode) {
    const incoming = payload && payload.data ? payload.data : payload;
    if (!incoming || !Array.isArray(incoming.contacts)) {
      throw new Error('This file does not look like a Kin backup.');
    }
    const next = migrate(incoming);
    if (mode === 'merge') {
      const byId = new Map(state.contacts.map((c) => [c.id, c]));
      next.contacts.forEach((c) => { if (!byId.has(c.id)) state.contacts.push(c); });
      const relIds = new Set(state.relationships.map((r) => r.id));
      const ids = new Set(state.contacts.map((c) => c.id));
      next.relationships.forEach((r) => {
        if (!relIds.has(r.id) && ids.has(r.a) && ids.has(r.b)) state.relationships.push(r);
      });
      if (!state.settings.meId && next.settings.meId) state.settings.meId = next.settings.meId;
    } else {
      state = next;
    }
    commit();
    return { count: next.contacts.length };
  }

  function clearAll() {
    state = blankState();
    commit();
  }

  /* -------------------------------------------------------------- sample */

  function seedSample() {
    if (state.contacts.length) return { error: 'You already have people saved.' };
    const mk = (data, extra) => Object.assign({
      id: uid('p'), first: '', last: '', nickname: '', phones: [], emails: [],
      address: {}, birthday: null, notes: '', photo: '', tags: [],
      createdAt: Date.now(), updatedAt: Date.now()
    }, data, extra);

    const rosa = mk({ first: 'Rosa', last: 'Delgado', birthday: { y: 1949, m: 3, d: 8 }, phones: [{ label: 'home', number: '+34 954 221 118' }], address: { street: 'Calle Feria 12', city: 'Sevilla', country: 'Spain' }, tags: ['grandmother'], notes: 'Makes the best tortilla. Visits on Sunday afternoons.' });
    const miguel = mk({ first: 'Miguel', last: 'Delgado', birthday: { y: 1946, m: 9, d: 21 }, phones: [{ label: 'mobile', number: '+34 611 452 900' }], tags: ['grandfather'] });
    const carmen = mk({ first: 'Carmen', last: 'Delgado', birthday: { y: 1952, m: 12, d: 2 }, address: { city: 'Córdoba', country: 'Spain' }, tags: ['great-aunt'] });
    const elena = mk({ first: 'Elena', last: 'Delgado', birthday: { y: 1974, m: 7, d: 14 }, phones: [{ label: 'mobile', number: '+34 622 118 330' }], emails: ['elena@example.com'], address: { street: 'Calle Betis 40', city: 'Sevilla', country: 'Spain' }, tags: ['cousin'], notes: 'Organises the summer trip every August.' });
    const tomas = mk({ first: 'Tomás', last: 'Delgado', birthday: { y: 1978, m: 1, d: 30 }, phones: [{ label: 'mobile', number: '+34 699 004 512' }], tags: ['uncle'] });
    const james = mk({ first: 'James', last: 'Okafor', birthday: { y: 1972, m: 4, d: 5 }, emails: ['james@example.com'], tags: ['partner'] });
    const priya = mk({ first: 'Priya', last: 'Nair', birthday: { y: 1980, m: 11, d: 19 }, tags: ['partner'] });
    const maya = mk({ first: 'Maya', last: 'Okafor', birthday: { y: 2003, m: 6, d: 25 }, tags: ['daughter'] });
    const noah = mk({ first: 'Noah', last: 'Okafor', birthday: { y: 2007, m: 2, d: 11 }, tags: ['son'] });
    const leo = mk({ first: 'Leo', last: 'Delgado', birthday: { y: 2012, m: 10, d: 7 }, tags: ['cousin'] });

    const all = [rosa, miguel, carmen, elena, tomas, james, priya, maya, noah, leo];
    state.contacts.push(...all);
    const link = (type, a, b) => state.relationships.push({ id: uid('r'), type, a: a.id, b: b.id, note: '', createdAt: Date.now() });
    link('partner', rosa, miguel);
    link('sibling', rosa, carmen);
    link('parent', rosa, elena);
    link('parent', miguel, elena);
    link('parent', rosa, tomas);
    link('parent', miguel, tomas);
    link('partner', elena, james);
    link('partner', tomas, priya);
    link('parent', elena, maya);
    link('parent', james, maya);
    link('parent', elena, noah);
    link('parent', james, noah);
    link('parent', tomas, leo);
    link('parent', priya, leo);

    const ago = (n) => toYMD(new Date(Date.now() - n * 86400000));
    const ahead = (n) => toYMD(new Date(Date.now() + n * 86400000));
    const moment = (type, title, date, endDate, place, people, notes) => state.events.push({
      id: uid('e'), type, title, date, endDate: endDate || '', place: place || '',
      notes: notes || '', people: people.map((p) => p.id),
      createdAt: Date.now(), updatedAt: Date.now()
    });
    moment('visit', 'Sunday lunch at Abuela’s', ago(9), '', 'Calle Feria 12, Sevilla', [rosa, miguel, elena, maya], 'Tortilla, lots of noise, Miguel told the same story twice.');
    moment('trip', 'Sierra de Grazalema', ago(64), ago(58), 'Grazalema', [elena, james, maya, noah], 'Long walks, cold nights, no phone signal.');
    moment('event', 'Noah’s birthday dinner', ago(35), '', 'Casa de Elena', [elena, james, noah, maya]);
    moment('trip', 'Granada in winter', ahead(26), ahead(30), 'Granada', [elena, james]);
    // People have been in the book a while, so catch-up nudges have something to show.
    const longAgo = Date.now() - 400 * 86400000;
    all.forEach((p) => { p.createdAt = longAgo; });
    elena.lastContacted = ago(4);
    rosa.lastContacted = ago(9);
    james.lastContacted = ago(96);

    state.settings.meId = elena.id;
    commit();
    return { count: all.length };
  }

  /* ------------------------------------------------------------------ ics */

  function icsEscape(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function buildICS() {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Kin//Family Contacts//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Kin Birthdays'
    ];
    state.contacts.forEach((c) => {
      const b = c.birthday;
      if (!b) return;
      const year = b.y || 2000;
      const start = String(year) + pad2(b.m) + pad2(b.d);
      const desc = `Birthday of ${displayName(c)}` + (b.y ? `, born ${b.y}` : '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${c.id}-birthday@kin`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${start}`,
        'RRULE:FREQ=YEARLY',
        `SUMMARY:Birthday — ${icsEscape(displayName(c))}`,
        `DESCRIPTION:${icsEscape(desc)}`,
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:-P3D',
        `DESCRIPTION:${icsEscape('Coming up: birthday of ' + displayName(c))}`,
        'END:VALARM',
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  /* ------------------------------------------------------------- settings */

  function getSettings() { return state.settings; }

  function setSettings(patch) {
    Object.assign(state.settings, patch);
    commit();
  }

  /* ------------------------------------------------------------------ init */

  async function load() {
    let data = null;
    try {
      data = await idbGet();
      storage = 'idb';
    } catch (e) {
      storage = 'local';
    }
    if (!data) {
      try {
        const raw = global.localStorage.getItem(LS_KEY);
        if (raw) data = JSON.parse(raw);
      } catch (e) { /* ignore */ }
      if (storage !== 'local') storage = 'idb';
    }
    state = migrate(data);
    readyResolve(state);
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function notifyAll() { commit(); }

  /* --------------------------------------------------------------- public */

  global.Kin = {
    views: {},
    ready,
    load,
    subscribe,
    notifyAll,

    state: () => state,
    storageMode: () => storage,
    flush,

    displayName,
    sortKey,
    uid,
    nextBirthday,
    upcomingBirthdays,
    normalizeBirthday,

    contacts: () => state.contacts.slice(),
    getContact,
    matchContact,
    addContact,
    updateContact,
    deleteContact,

    relationships: getRelationships,
    partnersOf,
    parentsOf,
    childrenOf,
    siblingsOf,
    descendantsOf,
    addRelationship,
    removeRelationship,

    EVENT_TYPES,
    events,
    getEvent,
    addEvent,
    updateEvent,
    deleteEvent,
    eventsFor,
    upcomingEvents,

    lastSeen,
    daysSinceSeen,
    catchUpList,
    markSeen,

    parseYMD,
    toYMD,
    todayYMD,
    daysBetween,

    getSettings,
    setSettings,

    exportData,
    importData,
    clearAll,
    seedSample,
    buildICS
  };
})(typeof window !== 'undefined' ? window : globalThis);
