/* Kin — data layer: state, IndexedDB persistence, relationships, birthdays */
(function (global) {
  'use strict';

  const IDB_NAME = 'kin-db';
  const IDB_STORE = 'kv';
  const LS_KEY = 'kin-state-v1';
  const SCHEMA = 9;

  const ACTIVITY_CATEGORIES = [
    { value: 'sport', label: 'Sport', emoji: '⚽' },
    { value: 'outdoor', label: 'Outdoor', emoji: '🏔️' },
    { value: 'food', label: 'Food & drink', emoji: '🍽️' },
    { value: 'game', label: 'Game', emoji: '🎲' },
    { value: 'other', label: 'Other', emoji: '💬' }
  ];

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const ATTEND_STATUS = [
    { value: 'attending', label: 'Attending', color: '#2f6f5e' },
    { value: 'busy', label: 'Busy / can’t make it', color: '#b0433a' },
    { value: 'maybe', label: 'Maybe', color: '#9c7a2e' }
  ];

  const GENDER_OPTIONS = [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
    { value: 'other', label: 'Other' },
    { value: 'unspecified', label: 'Prefer not to say' }
  ];
  const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const CONNECTION_OPTIONS = [
    { value: 'family', label: 'Family' },
    { value: 'friend', label: 'Friend' },
    { value: 'work', label: 'Work' },
    { value: 'school', label: 'School' },
    { value: 'neighbour', label: 'Neighbour' },
    { value: 'other', label: 'Other' }
  ];
  const HANDLE_KEYS = ['viber', 'telegram', 'messenger', 'signal', 'instagram'];
  const CONTACT_STATUSES = [
    { value: 'alive', label: 'Alive' },
    { value: 'deceased', label: 'Deceased' },
    { value: 'lost', label: 'Lost touch' }
  ];
  const LIFE_EVENT_KINDS = [
    { value: 'marriage', label: 'Marriage', icon: 'heart' },
    { value: 'exam', label: 'Exam passed', icon: 'school' },
    { value: 'graduation', label: 'Graduation', icon: 'school' },
    { value: 'operation', label: 'Operation', icon: 'pulse' },
    { value: 'project', label: 'Project', icon: 'briefcase' },
    { value: 'award', label: 'Award', icon: 'star' },
    { value: 'child', label: 'New child', icon: 'people' },
    { value: 'job', label: 'New job', icon: 'briefcase' },
    { value: 'move', label: 'Moved', icon: 'home' },
    { value: 'other', label: 'Other', icon: 'sparkle' }
  ];
  const BLANK_HANDLES = { viber: '', telegram: '', messenger: '', signal: '', instagram: '' };
  const BLANK_CONNECTION = { kind: '', place: '', via: '', note: '' };
  const THANK_KINDS = [
    { value: 'money_help', label: 'Money help', icon: 'coins' },
    { value: 'care', label: 'Care / support', icon: 'heart' },
    { value: 'favor', label: 'Favor', icon: 'star' },
    { value: 'gift', label: 'Gift given', icon: 'sparkle' },
    { value: 'donation', label: 'Donation', icon: 'receipt' },
    { value: 'other', label: 'Other', icon: 'sparkle' }
  ];
  const CURRENCIES = ['€', '$', '£', '₹', 'MMK', '฿', '¥', '₩', '₫', '₱', 'RM', 'SGD', 'HK$', 'kr'];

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
        theme: 'golden', reminderDays: 14, meId: null, sort: 'first',
        catchUpDays: 60, showCatchUp: true, lastBackupAt: null, currency: '€'
      },
      activities: [],
      debts: [],
      expenses: [],
      thanks: [],
      households: [],
      settlements: [],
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

  /* --------------------------------------------------------- settlements */

  function settlementFromDebt(d) {
    return {
      id: uid('sr'),
      kind: 'debt',
      refId: d.id,
      personId: d.personId || '',
      title: d.direction === 'out' ? 'Lent settlement' : 'Borrowed settlement',
      amount: round2(Number(d.amount) || 0),
      date: d.settledAt || d.date || todayYMD(),
      direction: d.direction || 'out',
      eventId: '',
      note: String(d.note || '').slice(0, 200),
      createdAt: Date.now()
    };
  }

  function settlementFromExpense(x) {
    return {
      id: uid('sr'),
      kind: 'expense',
      refId: x.id,
      personId: x.paidBy || '',
      title: x.title || 'Shared expense',
      amount: round2(Number(x.amount) || 0),
      date: x.settledAt || x.date || todayYMD(),
      direction: '',
      eventId: x.eventId || '',
      note: String(x.note || '').slice(0, 200),
      createdAt: Date.now()
    };
  }

  function normalizeSettlement(r) {
    if (!r || typeof r !== 'object') return null;
    const amount = round2(Number(r.amount) || 0);
    if (!(amount > 0)) return null;
    return {
      id: r.id || uid('sr'),
      kind: r.kind === 'expense' ? 'expense' : 'debt',
      refId: String(r.refId || ''),
      personId: String(r.personId || ''),
      title: String(r.title || '').slice(0, 120),
      amount,
      date: parseYMD(r.date) ? r.date : todayYMD(),
      direction: r.direction === 'in' ? 'in' : r.direction === 'out' ? 'out' : '',
      eventId: String(r.eventId || ''),
      note: String(r.note || '').slice(0, 200),
      createdAt: r.createdAt || Date.now()
    };
  }

  function recordSettlement(record) {
    if (!record || !record.refId) return null;
    state.settlements = (state.settlements || []).filter((r) => r.refId !== record.refId);
    state.settlements.push(record);
    return record;
  }

  function dropSettlement(refId) {
    state.settlements = (state.settlements || []).filter((r) => r.refId !== refId);
  }

  function settlements() {
    return (state.settlements || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function migrate(input) {
    const base = blankState();
    const s = Object.assign({}, base, input || {});
    s.schema = SCHEMA;
    s.contacts = Array.isArray(s.contacts) ? s.contacts : [];
    s.relationships = Array.isArray(s.relationships) ? s.relationships : [];
    s.events = Array.isArray(s.events) ? s.events : [];
    s.settings = Object.assign({}, base.settings, s.settings || {});
    if (!CURRENCIES.includes(s.settings.currency)) s.settings.currency = '€';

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
      c.career = Array.isArray(c.career) ? c.career.filter((j) => j && (j.title || j.employer)).map((j) => ({
        id: j.id || uid('j'),
        title: String(j.title || ''),
        employer: String(j.employer || ''),
        from: String(j.from || ''),
        to: String(j.to || ''),
        current: !!j.current
      })) : [];
      c.school = Object.assign({ name: '', grade: '', class: '', note: '' }, c.school && typeof c.school === 'object' ? c.school : {});
      c.abilities = Array.isArray(c.abilities) ? c.abilities.filter(Boolean) : (typeof c.abilities === 'string' ? splitTags(c.abilities) : []);
      c.hobbies = Array.isArray(c.hobbies) ? c.hobbies.filter(Boolean) : (typeof c.hobbies === 'string' ? splitTags(c.hobbies) : []);
      c.gender = GENDER_OPTIONS.some((o) => o.value === c.gender) ? c.gender : '';
      c.bloodGroup = BLOOD_GROUPS.includes(c.bloodGroup) ? c.bloodGroup : '';
      const handles = c.handles && typeof c.handles === 'object' ? c.handles : {};
      c.handles = {};
      HANDLE_KEYS.forEach((k) => { c.handles[k] = String(handles[k] || ''); });
      const conn = c.connection && typeof c.connection === 'object' ? c.connection : {};
      c.connection = {
        kind: CONNECTION_OPTIONS.some((o) => o.value === conn.kind) ? conn.kind : '',
        place: String(conn.place || ''),
        via: String(conn.via || ''),
        note: String(conn.note || '')
      };
      c.health = Object.assign({ conditions: [], allergies: [], notes: '' }, c.health && typeof c.health === 'object' ? c.health : {});
      c.health.conditions = Array.isArray(c.health.conditions) ? c.health.conditions.filter(Boolean) : splitTags(c.health.conditions || '');
      c.health.allergies = Array.isArray(c.health.allergies) ? c.health.allergies.filter(Boolean) : splitTags(c.health.allergies || '');
      c.health.notes = String(c.health.notes || '');
      c.favorite = !!c.favorite;
      c.status = CONTACT_STATUSES.some((o) => o.value === c.status) ? c.status : 'alive';
      c.statusDate = String(c.statusDate || '').slice(0, 10);
      c.statusNote = String(c.statusNote || '').slice(0, 200);
      c.lifeEvents = Array.isArray(c.lifeEvents) ? c.lifeEvents.filter((x) => x && typeof x === 'object').map((x) => ({
        id: x.id || uid('le'),
        kind: LIFE_EVENT_KINDS.some((o) => o.value === x.kind) ? x.kind : 'other',
        title: String(x.title || '').slice(0, 120),
        date: String(x.date || '').slice(0, 10),
        note: String(x.note || '').slice(0, 200),
        people: Array.isArray(x.people) ? x.people.filter(Boolean) : [],
        createdAt: x.createdAt || Date.now()
      })) : [];
      c.createdAt = c.createdAt || Date.now();
      c.updatedAt = c.updatedAt || c.createdAt;
      return c;
    });

    const ids = new Set(s.contacts.map((c) => c.id));
    const actIds = new Set(s.activities.map((a) => a.id));
    s.contacts.forEach((c) => {
      if (c.connection.via && (c.connection.via === c.id || !ids.has(c.connection.via))) c.connection.via = '';
      c.lifeEvents.forEach((x) => { x.people = x.people.filter((p) => p !== c.id && ids.has(p)); });
    });
    s.relationships = s.relationships.filter((r) =>
      r && ids.has(r.a) && ids.has(r.b) && r.a !== r.b &&
      ['parent', 'partner', 'sibling', 'friend'].includes(r.type)
    ).map((r) => ({ id: r.id || uid('r'), type: r.type, a: r.a, b: r.b, note: r.note || '', createdAt: r.createdAt || Date.now() }));

    s.activities = Array.isArray(s.activities) ? s.activities : [];
    s.activities = s.activities.filter((a) => a && typeof a === 'object').map((a) => ({
      id: a.id || uid('a'),
      name: String(a.name || '').slice(0, 80),
      category: ACTIVITY_CATEGORIES.some((o) => o.value === a.category) ? a.category : 'other',
      usualDay: Number.isInteger(a.usualDay) && a.usualDay >= 0 && a.usualDay <= 6 ? a.usualDay : -1,
      usualTime: String(a.usualTime || ''),
      usualPeople: Array.isArray(a.usualPeople) ? a.usualPeople.filter((p) => ids.has(p)) : [],
      active: !!a.active,
      lastHeld: a.lastHeld || '',
      createdAt: a.createdAt || Date.now(),
      updatedAt: a.updatedAt || a.createdAt
    }));

    s.events = s.events.filter((e) => e && typeof e === 'object').map((e) => ({
      id: e.id || uid('e'),
      type: ['visit', 'trip', 'event', 'call', 'message', 'social', 'activity'].includes(e.type) ? e.type : 'event',
      title: String(e.title || '').slice(0, 120),
      date: parseYMD(e.date) ? e.date : todayYMD(),
      endDate: parseYMD(e.endDate) && parseYMD(e.endDate) >= parseYMD(e.date) ? e.endDate : '',
      place: String(e.place || ''),
      notes: String(e.notes || ''),
      people: Array.isArray(e.people) ? e.people.filter((p) => ids.has(p)) : [],
      direction: e.direction === 'in' || e.direction === 'out' ? e.direction : '',
      via: String(e.via || ''),
      activityId: e.activityId && actIds.has(e.activityId) ? e.activityId : '',
      householdId: String(e.householdId || ''),
      attendance: Array.isArray(e.attendance) ? e.attendance.filter((att) => att && ids.has(att.personId)).map((att) => ({
        personId: att.personId,
        status: ['attending', 'busy', 'maybe'].includes(att.status) ? att.status : 'attending',
        note: String(att.note || '')
      })) : [],
      openInvitation: !!e.openInvitation,
      meetups: Array.isArray(e.meetups) ? e.meetups.filter((m) => m && parseYMD(m.date)).map((m) => ({
        id: m.id || uid('m'),
        date: m.date,
        people: Array.isArray(m.people) ? m.people.filter((p) => ids.has(p)) : [],
        place: String(m.place || ''),
        note: String(m.note || '')
      })) : [],
      createdAt: e.createdAt || Date.now(),
      updatedAt: e.updatedAt || e.createdAt || Date.now()
    }));

    const evIds = new Set(s.events.map((e) => e.id));
    const validPayer = (pid) => ids.has(pid) || !!(s.settings.meId && pid === s.settings.meId);

    s.debts = Array.isArray(s.debts) ? s.debts : [];
    s.debts = s.debts.filter((d) => d && typeof d === 'object' && ids.has(d.personId) && Number(d.amount) > 0).map((d) => ({
      id: d.id || uid('d'),
      personId: d.personId,
      amount: round2(Number(d.amount)),
      direction: ['in', 'give'].includes(d.direction) ? d.direction : 'out',
      date: parseYMD(d.date) ? d.date : todayYMD(),
      dueDate: parseYMD(d.dueDate) ? d.dueDate : '',
      note: String(d.note || '').slice(0, 200),
      repayments: Array.isArray(d.repayments) ? d.repayments.filter((r) => r && Number(r.amount) > 0).map((r) => ({
        id: r.id || uid('rp'),
        amount: round2(Number(r.amount)),
        date: parseYMD(r.date) ? r.date : todayYMD(),
        note: String(r.note || '').slice(0, 200),
        createdAt: r.createdAt || Date.now()
      })) : [],
      settled: !!d.settled,
      settledAt: d.settledAt || '',
      createdAt: d.createdAt || Date.now(),
      updatedAt: d.updatedAt || d.createdAt || Date.now()
    }));

    s.expenses = Array.isArray(s.expenses) ? s.expenses : [];
    s.expenses = s.expenses.filter((x) => x && typeof x === 'object' && Number(x.amount) > 0 && validPayer(x.paidBy)).map((x) => ({
      id: x.id || uid('x'),
      eventId: evIds.has(x.eventId) ? x.eventId : '',
      title: String(x.title || '').slice(0, 120),
      amount: round2(Number(x.amount)),
      paidBy: x.paidBy,
      splitAmong: Array.isArray(x.splitAmong) ? x.splitAmong.filter((p) => p && validPayer(p)) : [],
      date: parseYMD(x.date) ? x.date : todayYMD(),
      note: String(x.note || '').slice(0, 200),
      settled: !!x.settled,
      settledAt: x.settledAt || '',
      createdAt: x.createdAt || Date.now(),
      updatedAt: x.updatedAt || x.createdAt || Date.now()
    }));

    s.thanks = Array.isArray(s.thanks) ? s.thanks.filter((t) => t && typeof t === 'object').map((t) => ({
      id: t.id || uid('th'), personId: t.personId || '', kind: t.kind || 'help', amount: round2(Number(t.amount) || 0),
      personName: String(t.personName || '').slice(0, 120), anonymous: !!t.anonymous,
      title: String(t.title || '').slice(0, 120), date: parseYMD(t.date) ? t.date : todayYMD(),
      note: String(t.note || '').slice(0, 200), direction: t.direction || 'receiver', createdAt: t.createdAt || Date.now()
    })) : [];
    s.households = Array.isArray(s.households) ? s.households.filter((h) => h && typeof h === 'object').map((h) => ({
      id: h.id || uid('hh'), name: String(h.name || '').slice(0, 80),
      address: h.address && typeof h.address === 'object' ? h.address : {},
      people: Array.isArray(h.people) ? h.people.filter((x) => ids.has(x)) : [],
      createdAt: h.createdAt || Date.now()
    })) : [];
    if (Array.isArray(input && input.settlements)) {
      s.settlements = input.settlements.map(normalizeSettlement).filter(Boolean);
    } else {
      // First load of pre-schema-9 data: snapshot already-settled debts and expenses once.
      s.settlements = [];
      s.debts.filter((d) => d.settled && d.direction !== 'give').forEach((d) => {
        s.settlements.push(settlementFromDebt(d));
      });
      s.expenses.filter((x) => x.settled).forEach((x) => {
        s.settlements.push(settlementFromExpense(x));
      });
    }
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

  function genderLabel(value) {
    const hit = GENDER_OPTIONS.find((o) => o.value === value);
    return hit ? hit.label : '';
  }

  function connectionLabel(value) {
    const hit = CONNECTION_OPTIONS.find((o) => o.value === value);
    return hit ? hit.label : '';
  }

  function primaryNumber(c) {
    const p = ((c && c.phones) || []).find((x) => x && x.number && String(x.number).trim());
    return p ? String(p.number).trim() : '';
  }

  function bareNumber(raw) {
    return String(raw || '').replace(/[^\d]/g, '');
  }

  function cleanHandle(raw) {
    return String(raw || '').trim()
      .replace(/^@+/, '')
      .replace(/^https?:\/\/(?:www\.)?(?:t\.me|m\.me|ig\.me)\/(?:m\/)?/i, '')
      .replace(/[/?#].*$/, '')
      .trim();
  }

  /* Direct links into the messaging apps people actually use. */
  function appLinks(c) {
    if (!c) return [];
    const phone = primaryNumber(c);
    const h = c.handles || {};
    const bare = bareNumber(phone);
    const viber = String(h.viber || '').trim() || phone;
    const viberNum = viber.replace(/[^\d+]/g, '');
    const signal = String(h.signal || '').trim() || phone;
    const signalNum = signal.replace(/[^\d+]/g, '');
    const tg = cleanHandle(h.telegram);
    const msgr = cleanHandle(h.messenger);
    const ig = cleanHandle(h.instagram);
    const links = [];
    const add = (row) => { if (row.message || row.call) links.push(row); };

    add({
      id: 'viber', name: 'Viber', initial: 'V', color: '#7360f2',
      account: viber,
      message: viberNum ? `viber://chat?number=${encodeURIComponent(viberNum)}` : '',
      call: viberNum ? `viber://keypad?number=${encodeURIComponent(viberNum)}` : '',
      callHint: 'Viber opens the keypad with the number — tap call.'
    });

    add({
      id: 'telegram', name: 'Telegram', initial: 'T', color: '#2aabee',
      account: tg ? '@' + tg : phone,
      message: tg ? `https://t.me/${encodeURIComponent(tg)}` : (bare ? `tg://resolve?phone=${bare}` : ''),
      call: tg ? `tg://resolve?domain=${encodeURIComponent(tg)}` : (bare ? `tg://resolve?phone=${bare}` : ''),
      callHint: 'Telegram opens the chat — tap the call button there.'
    });

    add({
      id: 'messenger', name: 'Messenger', initial: 'M', color: '#0084ff',
      account: msgr ? '@' + msgr : '',
      message: msgr ? `https://m.me/${encodeURIComponent(msgr)}` : '',
      call: msgr ? `https://m.me/${encodeURIComponent(msgr)}` : '',
      callHint: 'Messenger opens the chat — tap the call button there.'
    });

    add({
      id: 'whatsapp', name: 'WhatsApp', initial: 'W', color: '#25d366',
      account: phone,
      message: bare ? `https://wa.me/${bare}` : '',
      call: bare ? `https://wa.me/${bare}` : '',
      callHint: 'WhatsApp opens the chat — tap the call button there.'
    });

    add({
      id: 'signal', name: 'Signal', initial: 'S', color: '#3a76f0',
      account: signal,
      message: signalNum ? `https://signal.me/#p/${encodeURIComponent(signalNum)}` : '',
      call: signalNum ? `https://signal.me/#p/${encodeURIComponent(signalNum)}` : '',
      callHint: 'Signal opens the chat — start the call there.'
    });

    add({
      id: 'instagram', name: 'Instagram', initial: 'I', color: '#e1306c',
      account: ig ? '@' + ig : '',
      message: ig ? `https://ig.me/m/${encodeURIComponent(ig)}` : ''
    });

    return links;
  }

  function circleOf(c) {
    if (!c) return '';
    if (c.connection && c.connection.kind) return c.connection.kind;
    const rels = state.relationships.filter((r) => r.a === c.id || r.b === c.id);
    if (rels.some((r) => r.type !== 'friend')) return 'family';
    if (rels.some((r) => r.type === 'friend')) return 'friend';
    return '';
  }

  function inCircle(c, key) {
    if (!c || !key || key === 'all') return true;
    const connKind = c.connection && c.connection.kind;
    const rels = state.relationships.filter((r) => r.a === c.id || r.b === c.id);
    if (key === 'family') return connKind === 'family' || rels.some((r) => r.type !== 'friend');
    if (key === 'friend') return connKind === 'friend' || rels.some((r) => r.type === 'friend');
    if (key === 'work') return connKind === 'work';
    return connKind === key;
  }

  /* Colleagues grouped by workplace, for “people from my jobs”. */
  function workCircles() {
    const groups = new Map();
    state.contacts.forEach((c) => {
      if (!c.connection || c.connection.kind !== 'work') return;
      const place = (c.connection.place || '').trim() || 'No workplace set';
      if (!groups.has(place)) groups.set(place, []);
      groups.get(place).push(c);
    });
    return Array.from(groups, ([place, contacts]) => ({ place, contacts }))
      .sort((a, b) => a.place.localeCompare(b.place));
  }

  function matchContact(c, q) {
    if (!q) return true;
    const via = c.connection && c.connection.via ? getContact(c.connection.via) : null;
    const hay = [
      c.first, c.last, c.nickname, c.notes,
      (c.tags || []).join(' '),
      (c.abilities || []).join(' '),
      (c.hobbies || []).join(' '),
      c.bloodGroup || '',
      genderLabel(c.gender),
      (c.career || []).map((j) => [j.title, j.employer].filter(Boolean).join(' ')).join(' '),
      c.school ? [c.school.name, c.school.grade, c.school.class].filter(Boolean).join(' ') : '',
      (c.phones || []).map((p) => p.number).join(' '),
      (c.emails || []).join(' '),
      Object.values(c.handles || {}).join(' '),
      c.connection ? [connectionLabel(c.connection.kind), c.connection.place, c.connection.note].filter(Boolean).join(' ') : '',
      via ? displayName(via) : '',
      Object.values(c.address || {}).join(' ')
    ].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every((term) => hay.includes(term));
  }

  function getContact(id) { return state.contacts.find((c) => c.id === id) || null; }

  function addContact(data) {
    const now = Date.now();
    const c = Object.assign({
      id: uid('p'), first: '', last: '', nickname: '', phones: [], emails: [],
      address: {}, birthday: null, notes: '', photo: '', tags: [],
      career: [], school: { name: '', grade: '', class: '', note: '' },
      abilities: [], hobbies: [], gender: '', bloodGroup: '',
      handles: Object.assign({}, BLANK_HANDLES),
      connection: Object.assign({}, BLANK_CONNECTION),
      health: { conditions: [], allergies: [], notes: '' },
      favorite: false, status: 'alive', statusDate: '', statusNote: '', lifeEvents: [],
      lastContacted: '', createdAt: now, updatedAt: now
    }, data || {});
    if (!c.school) c.school = { name: '', grade: '', class: '', note: '' };
    if (!c.health) c.health = { conditions: [], allergies: [], notes: '' };
    if (!Array.isArray(c.lifeEvents)) c.lifeEvents = [];
    if (!Array.isArray(c.career)) c.career = [];
    if (!Array.isArray(c.abilities)) c.abilities = [];
    if (!Array.isArray(c.hobbies)) c.hobbies = [];
    c.handles = Object.assign({}, BLANK_HANDLES, c.handles && typeof c.handles === 'object' ? c.handles : {});
    c.connection = Object.assign({}, BLANK_CONNECTION, c.connection && typeof c.connection === 'object' ? c.connection : {});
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
    const person = getContact(id);
    state.debts.filter((d) => d.personId === id).forEach((d) => dropSettlement(d.id));
    state.expenses.filter((x) => x.paidBy === id).forEach((x) => dropSettlement(x.id));
    // Keep the name on gifts and thanks so they still read well after the contact is gone.
    state.thanks.forEach((t) => {
      if (t.personId === id) {
        if (!t.personName && person) t.personName = displayName(person);
        t.personId = '';
      }
    });
    state.contacts = state.contacts.filter((c) => c.id !== id);
    state.relationships = state.relationships.filter((r) => r.a !== id && r.b !== id);
    state.events.forEach((e) => {
      e.people = e.people.filter((p) => p !== id);
      (e.meetups || []).forEach((m) => { m.people = (m.people || []).filter((p) => p !== id); });
    });
    // A one-to-one call or message has no meaning without the person.
    state.events = state.events.filter((e) => !(['call', 'message', 'social'].includes(e.type) && !e.people.length));
    state.contacts.forEach((x) => {
      if (x.connection && x.connection.via === id) x.connection.via = '';
      (x.lifeEvents || []).forEach((le) => { le.people = (le.people || []).filter((p) => p !== id); });
    });
    state.activities.forEach((a) => {
      a.usualPeople = (a.usualPeople || []).filter((p) => p !== id);
    });
    // Money: drop their debts, and any expense they paid (their spending is moot).
    state.debts = state.debts.filter((d) => d.personId !== id);
    state.expenses = state.expenses.filter((x) => x.paidBy !== id).map((x) => {
      x.splitAmong = (x.splitAmong || []).filter((p) => p !== id);
      if (!x.splitAmong.length) x.splitAmong = [x.paidBy];
      return x;
    });
    if (state.settings.meId === id) state.settings.meId = null;
    commit();
  }

  /* ---------------------------------------------------------- life events */

  function blankLifeEvent() {
    return { id: uid('le'), kind: 'other', title: '', date: '', note: '', people: [], createdAt: Date.now() };
  }

  function addLifeEvent(contactId, data) {
    const c = getContact(contactId);
    if (!c) return null;
    const le = Object.assign(blankLifeEvent(), data || {});
    if (!LIFE_EVENT_KINDS.some((o) => o.value === le.kind)) le.kind = 'other';
    le.title = String(le.title || '').slice(0, 120);
    le.date = String(le.date || '').slice(0, 10);
    le.note = String(le.note || '').slice(0, 200);
    le.people = (Array.isArray(le.people) ? le.people : []).filter((p) => p && p !== contactId && getContact(p));
    c.lifeEvents = (c.lifeEvents || []).concat([le]);
    c.updatedAt = Date.now();
    commit();
    return le;
  }

  function updateLifeEvent(contactId, eventId, patch) {
    const c = getContact(contactId);
    if (!c) return null;
    const le = (c.lifeEvents || []).find((x) => x.id === eventId);
    if (!le) return null;
    Object.assign(le, patch, { id: le.id });
    if (!LIFE_EVENT_KINDS.some((o) => o.value === le.kind)) le.kind = 'other';
    le.people = (Array.isArray(le.people) ? le.people : []).filter((p) => p && p !== contactId && getContact(p));
    c.updatedAt = Date.now();
    commit();
    return le;
  }

  function deleteLifeEvent(contactId, eventId) {
    const c = getContact(contactId);
    if (!c) return;
    c.lifeEvents = (c.lifeEvents || []).filter((x) => x.id !== eventId);
    c.updatedAt = Date.now();
    commit();
  }

  /* ------------------------------------------------------- social metrics */

  /* People you have actually met (visits, trips, events, activities) most
     often — calls and messages do not count as meeting. */
  function mostMet(limit) {
    const counts = new Map();
    const today = startOfDay(new Date());
    state.events.forEach((e) => {
      if (['call', 'message', 'social'].includes(e.type)) return;
      const d = parseYMD(e.endDate) || parseYMD(e.date);
      if (!d || d > today) return;
      (e.people || []).forEach((pid) => counts.set(pid, (counts.get(pid) || 0) + 1));
    });
    const list = Array.from(counts.entries())
      .map(([pid, count]) => ({ contact: getContact(pid), count }))
      .filter((x) => x.contact)
      .sort((a, b) => b.count - a.count || displayName(a.contact).localeCompare(displayName(b.contact)));
    return typeof limit === 'number' ? list.slice(0, limit) : list;
  }

  /* Contacts seen (or logged with) inside the last N days. */
  function seenWithin(days) {
    return state.contacts
      .map((c) => ({ contact: c, days: daysSinceSeen(c.id) }))
      .filter((x) => x.days != null && x.days <= days)
      .sort((a, b) => a.days - b.days);
  }

  /* -------------------------------------------------------------- activities */

  function blankActivity() {
    return {
      id: uid('a'), name: '', category: 'other', usualDay: -1, usualTime: '',
      usualPeople: [], active: true, lastHeld: '', createdAt: Date.now(), updatedAt: Date.now()
    };
  }

  function addActivity(data) {
    const now = Date.now();
    const a = Object.assign({}, blankActivity(), data || {}, { id: data && data.id ? data.id : uid('a'), createdAt: now, updatedAt: now });
    a.usualPeople = Array.isArray(a.usualPeople) ? a.usualPeople : [];
    state.activities.push(a);
    commit();
    return a;
  }

  function updateActivity(id, patch) {
    const a = state.activities.find((x) => x.id === id);
    if (!a) return null;
    Object.assign(a, patch, { updatedAt: Date.now() });
    commit();
    return a;
  }

  function deleteActivity(id) {
    state.activities = state.activities.filter((a) => a.id !== id);
    // Unlink events from this activity but keep the events themselves.
    state.events.forEach((e) => { if (e.activityId === id) e.activityId = ''; });
    commit();
  }

  function getActivity(id) { return state.activities.find((a) => a.id === id) || null; }

  function activities() { return state.activities.slice(); }

  function nextActivityDate(a) {
    if (!a || a.usualDay < 0) return '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = (a.usualDay - today.getDay() + 7) % 7 || 7; // next occurrence, at least 7 days ahead
    const next = new Date(today);
    next.setDate(today.getDate() + diff);
    return toYMD(next);
  }

  /* --------------------------------------------------------------- money */

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function money(n) {
    const cur = state.settings.currency || '€';
    const val = round2(Number(n) || 0);
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(val);
    } catch (e) {
      return `${cur}${val}`;
    }
  }

  function blankDebt() {
    return {
      id: uid('d'), personId: '', amount: 0, direction: 'out', date: todayYMD(),
      dueDate: '', note: '', repayments: [], settled: false, settledAt: '',
      createdAt: Date.now(), updatedAt: Date.now()
    };
  }

  function debts() { return state.debts.slice(); }

  function addDebt(data) {
    const d = Object.assign({}, blankDebt(), data || {});
    if (!getContact(d.personId)) return { error: 'Pick a person first.' };
    d.amount = round2(Number(d.amount));
    if (!(d.amount > 0)) return { error: 'Enter an amount.' };
    d.direction = ['in', 'give'].includes(d.direction) ? d.direction : 'out';
    d.date = parseYMD(d.date) ? d.date : todayYMD();
    d.dueDate = parseYMD(d.dueDate) ? d.dueDate : '';
    d.note = String(d.note || '').slice(0, 200);
    d.repayments = [];
    d.settled = false;
    d.settledAt = '';
    d.id = d.id || uid('d');
    state.debts.push(d);
    commit();
    return { debt: d };
  }

  function updateDebt(id, patch) {
    const d = state.debts.find((x) => x.id === id);
    if (!d) return null;
    Object.assign(d, patch, { updatedAt: Date.now() });
    if (patch.amount != null) d.amount = round2(Number(d.amount));
    commit();
    return d;
  }

  function deleteDebt(id) {
    state.debts = state.debts.filter((d) => d.id !== id);
    dropSettlement(id);
    commit();
  }

  function settleDebt(id, settled) {
    const d = state.debts.find((x) => x.id === id);
    if (!d) return null;
    d.settled = settled !== false;
    d.settledAt = d.settled ? todayYMD() : '';
    d.updatedAt = Date.now();
    if (d.settled && d.direction !== 'give') recordSettlement(settlementFromDebt(d));
    else dropSettlement(d.id);
    commit();
    return d;
  }

  /* how much of a debt is still outstanding (gifts are never outstanding) */
  function debtRemaining(d) {
    if (!d || d.direction === 'give' || d.settled) return 0;
    const repaid = (d.repayments || []).reduce((n, r) => n + Number(r.amount || 0), 0);
    return round2(Math.max(0, Number(d.amount) - repaid));
  }

  /* partial repayment — record any amount until the debt is fully covered */
  function repayDebt(id, amount, date, note) {
    const d = state.debts.find((x) => x.id === id);
    if (!d) return { error: 'That entry is gone.' };
    if (d.direction === 'give') return { error: 'A gift is never paid back.' };
    if (d.settled) return { error: 'This one is already settled — reopen it first.' };
    const remaining = debtRemaining(d);
    const amt = round2(Number(amount));
    if (!(amt > 0)) return { error: 'Enter an amount.' };
    if (amt > remaining) return { error: `Only ${money(remaining)} is left on this one.` };
    d.repayments = (d.repayments || []).concat([{
      id: uid('rp'), amount: amt,
      date: parseYMD(date) ? date : todayYMD(),
      note: String(note || '').slice(0, 200),
      createdAt: Date.now()
    }]);
    if (debtRemaining(d) <= 0) {
      d.settled = true;
      d.settledAt = todayYMD();
      recordSettlement(settlementFromDebt(d));
    }
    d.updatedAt = Date.now();
    commit();
    return { debt: d, remaining: debtRemaining(d) };
  }

  function removeRepayment(id, repaymentId) {
    const d = state.debts.find((x) => x.id === id);
    if (!d) return null;
    d.repayments = (d.repayments || []).filter((r) => r.id !== repaymentId);
    if (d.settled && debtRemaining(d) > 0) {
      d.settled = false;
      d.settledAt = '';
      dropSettlement(d.id);
    }
    d.updatedAt = Date.now();
    commit();
    return d;
  }

  function blankExpense() {
    return {
      id: uid('x'), eventId: '', title: '', amount: 0, paidBy: '',
      splitAmong: [], date: todayYMD(), note: '', settled: false, settledAt: '',
      createdAt: Date.now(), updatedAt: Date.now()
    };
  }

  function expenses(eventId) {
    return state.expenses.filter((x) => !eventId || x.eventId === eventId).slice();
  }

  function addExpense(data) {
    const x = Object.assign({}, blankExpense(), data || {});
    const me = state.settings.meId;
    const validPerson = (pid) => pid && (getContact(pid) || pid === me);
    if (!validPerson(x.paidBy)) return { error: 'Choose who paid.' };
    x.amount = round2(Number(x.amount));
    if (!(x.amount > 0)) return { error: 'Enter an amount.' };
    x.title = String(x.title || '').slice(0, 120) || 'Expense';
    x.eventId = getEvent(x.eventId) ? x.eventId : '';
    x.splitAmong = Array.isArray(x.splitAmong) ? x.splitAmong.filter(validPerson) : [];
    if (!x.splitAmong.length) x.splitAmong = [x.paidBy];
    x.date = parseYMD(x.date) ? x.date : todayYMD();
    x.note = String(x.note || '').slice(0, 200);
    x.settled = false;
    x.settledAt = '';
    x.id = x.id || uid('x');
    state.expenses.push(x);
    commit();
    return { expense: x };
  }

  function updateExpense(id, patch) {
    const x = state.expenses.find((e) => e.id === id);
    if (!x) return null;
    Object.assign(x, patch, { updatedAt: Date.now() });
    if (patch.amount != null) x.amount = round2(Number(x.amount));
    commit();
    return x;
  }

  function deleteExpense(id) {
    state.expenses = state.expenses.filter((x) => x.id !== id);
    dropSettlement(id);
    commit();
  }

  function settleExpense(id, settled) {
    const x = state.expenses.find((e) => e.id === id);
    if (!x) return null;
    x.settled = settled !== false;
    x.settledAt = x.settled ? todayYMD() : '';
    x.updatedAt = Date.now();
    if (x.settled) recordSettlement(settlementFromExpense(x));
    else dropSettlement(x.id);
    commit();
    return x;
  }

  /* Net balance per person for unsettled expenses: positive = gets back. */
  function expenseBalances(eventId) {
    const list = state.expenses.filter((x) => !x.settled && (!eventId || x.eventId === eventId));
    const map = new Map();
    list.forEach((x) => {
      const people = (x.splitAmong && x.splitAmong.length) ? x.splitAmong : [x.paidBy];
      const share = x.amount / people.length;
      people.forEach((pid) => {
        const b = map.get(pid) || { paid: 0, share: 0 };
        b.share += share;
        map.set(pid, b);
      });
      const payer = map.get(x.paidBy) || { paid: 0, share: 0 };
      payer.paid += x.amount;
      map.set(x.paidBy, payer);
    });
    const out = [];
    map.forEach((b, pid) => {
      out.push({ personId: pid, paid: round2(b.paid), share: round2(b.share), net: round2(b.paid - b.share) });
    });
    return out;
  }

  /* Combined money position with one person (debts + shared expenses). */
  function personMoney(personId) {
    let net = 0;
    state.debts.forEach((d) => {
      if (d.personId !== personId || d.direction === 'give') return;
      net += (d.direction === 'out' ? 1 : -1) * debtRemaining(d);
    });
    const ex = expenseBalances('').find((b) => b.personId === personId);
    if (ex) net += ex.net;
    return round2(net);
  }

  function moneySummary() {
    let lent = 0;
    let borrowed = 0;
    let given = 0;
    state.debts.forEach((d) => {
      if (d.direction === 'give') { given += d.amount; return; }
      if (d.settled) return;
      const left = debtRemaining(d);
      if (d.direction === 'out') lent += left;
      else borrowed += left;
    });
    return { lent: round2(lent), borrowed: round2(borrowed), given: round2(given), net: round2(lent - borrowed) };
  }

  /* --------------------------------------------------------- special thanks */

  function blankThank() {
    return { id: uid('th'), personId: '', personName: '', anonymous: false, kind: 'money_help', title: '', amount: 0, date: todayYMD(), note: '', createdAt: Date.now() };
  }

  function addThank(data, direction) {
    const t = Object.assign({}, blankThank(), data || {});
    if (t.personId && !getContact(t.personId)) return { error: 'Pick a person first.' };
    t.kind = THANK_KINDS.some((k) => k.value === t.kind) && t.kind !== 'donation' ? t.kind : 'other';
    t.title = String(t.title || '').slice(0, 120);
    t.date = parseYMD(t.date) ? t.date : todayYMD();
    t.note = String(t.note || '').slice(0, 200);
    t.personName = String(t.personName || '').slice(0, 120);
    t.direction = direction || 'receiver'; // who receives the help
    t.id = t.id || uid('th');
    state.thanks.push(t);
    commit();
    return { thank: t };
  }

  function donate(input, note, direction, personId) {
    const data = (input && typeof input === 'object')
      ? input
      : { amount: input, note, direction, personId };
    const t = Object.assign({}, blankThank(), {
      amount: round2(Number(data.amount)),
      kind: 'donation',
      title: String(data.title || '').slice(0, 120),
      date: parseYMD(data.date) ? data.date : todayYMD(),
      note: String(data.note || '').slice(0, 200),
      direction: data.direction === 'from_them' ? 'from_them' : 'from_me',
      personId: data.personId && getContact(data.personId) ? data.personId : '',
      personName: String(data.personName || '').trim().slice(0, 120),
      anonymous: !!data.anonymous
    });
    if (!(t.amount > 0)) return { error: 'Enter an amount.' };
    if (!t.personId && !t.personName) t.anonymous = true;
    t.id = t.id || uid('d');
    state.thanks.push(t);
    commit();
    return { thank: t };
  }

  function updateThank(id, patch) {
    const t = state.thanks.find((x) => x.id === id);
    if (!t) return null;
    Object.assign(t, patch);
    commit();
    return t;
  }

  function deleteThank(id) {
    state.thanks = state.thanks.filter((t) => t.id !== id);
    commit();
  }

  function getThank(id) { return state.thanks.find((t) => t.id === id) || null; }

  function thankName(t) {
    if (!t) return '';
    if (t.personId) {
      const c = getContact(t.personId);
      if (c) return displayName(c);
    }
    return t.personName || (t.anonymous ? 'Anonymous' : '');
  }

  function thanks(personId) {
    return (personId ? state.thanks.filter((t) => t.personId === personId) : state.thanks).slice().sort((a,b) => String(b.date).localeCompare(String(a.date)));
  }

  function thanksSummary() {
    const byKind = {};
    state.thanks.forEach((t) => { byKind[t.kind] = (byKind[t.kind] || 0) + 1; });
    return { total: state.thanks.length, byKind };
  }

  /* --------------------------------------------------------- households */

  function blankHousehold() {
    return { id: uid('hh'), name: '', address: {}, people: [], createdAt: Date.now() };
  }

  function addHousehold(data) {
    const h = Object.assign({}, blankHousehold(), data || {});
    h.name = String(h.name || '').slice(0, 80);
    h.address = h.address && typeof h.address === 'object' ? h.address : {};
    h.people = Array.isArray(h.people) ? h.people : [];
    h.id = h.id || uid('hh');
    state.households.push(h);
    commit();
    return { household: h };
  }

  function updateHousehold(id, patch) {
    const h = state.households.find((x) => x.id === id);
    if (!h) return null;
    Object.assign(h, patch);
    if (patch.address && typeof patch.address === 'object') h.address = patch.address;
    if (Array.isArray(patch.people)) h.people = patch.people;
    commit();
    return h;
  }

  function deleteHousehold(id) {
    state.households = state.households.filter((h) => h.id !== id);
    commit();
  }

  function getHousehold(id) { return state.households.find((h) => h.id === id) || null; }

  function households() { return state.households.slice(); }

  function householdOf(personId) {
    return state.households.find((h) => h.people.includes(personId)) || null;
  }

  function peopleAtAddress(address) {
    if (!address) return [];
    const key = Object.values(address).filter(Boolean).join('|').toLowerCase();
    if (!key) return [];
    return state.contacts.filter((c) => {
      const k = Object.values(c.address || {}).filter(Boolean).join('|').toLowerCase();
      return k === key;
    });
  }

  function visitHousehold(householdId, date, note, people) {
    const h = getHousehold(householdId);
    if (!h) return { error: 'Household not found.' };
    const attendees = (people && people.length) ? people : h.people;
    const e = addEvent({ type: 'visit', householdId: h.id, title: 'Visit ' + h.name, date, place: h.address.city || h.address.street || 'their home', people: attendees, notes: note || 'Visited household' });
    return e;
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

  function friendsOf(id) {
    const out = new Map();
    state.relationships.forEach((r) => {
      if (r.type !== 'friend') return;
      if (r.a !== id && r.b !== id) return;
      const other = getContact(r.a === id ? r.b : r.a);
      if (other) out.set(other.id, other);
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
      if (type === 'partner' || type === 'sibling' || type === 'friend') {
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

  const EVENT_TYPES = {
    visit: 'Visit', trip: 'Trip', event: 'Event',
    call: 'Call', message: 'Message', social: 'Social',
    activity: 'Activity'
  };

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
      direction: '',
      via: '',
      householdId: '',
      meetups: [],
      createdAt: now,
      updatedAt: now
    };
    Object.assign(e, data || {});
    if (!Array.isArray(e.meetups)) e.meetups = [];
    e.id = e.id || uid('e');
    e.people = Array.isArray(e.people) ? e.people.filter((id) => getContact(id)) : [];
    e.meetups.forEach((m) => { m.people = (m.people || []).filter((id) => getContact(id)); });
    e.attendance = Array.isArray(e.attendance)
      ? e.attendance.filter((att) => att && getContact(att.personId)).map((att) => ({
        personId: att.personId,
        status: ['attending', 'busy', 'maybe'].includes(att.status) ? att.status : 'attending',
        note: String(att.note || '')
      }))
      : [];
    if (e.activityId && !getActivity(e.activityId)) e.activityId = '';
    e.openInvitation = !!e.openInvitation;
    state.events.push(e);
    commit();
    return e;
  }

  function updateEvent(id, patch) {
    const e = getEvent(id);
    if (!e) return null;
    Object.assign(e, patch, { updatedAt: Date.now() });
    if (Array.isArray(e.people)) e.people = e.people.filter((pid) => getContact(pid));
    if (Array.isArray(e.meetups)) e.meetups.forEach((m) => { m.people = (m.people || []).filter((pid) => getContact(pid)); });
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

  /* -------------------------------------------------------------- career */

  function currentJob(c) {
    if (!c || !Array.isArray(c.career) || !c.career.length) return null;
    return c.career.find((j) => j.current) || c.career[0];
  }

  function normalizePlace(v) {
    return String(v || '')
      .toLowerCase()
      .replace(/[.,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* Contacts whose city (or region) matches a free-text place. */
  function contactsInPlace(place) {
    const q = normalizePlace(place);
    if (!q) return [];
    const parts = q.split(/[,/]/).map((x) => x.trim()).filter(Boolean);
    return state.contacts.filter((c) => {
      const city = normalizePlace(c.address && c.address.city);
      const region = normalizePlace(c.address && c.address.region);
      const country = normalizePlace(c.address && c.address.country);
      if (!city) return false;
      return parts.some((p) => p === city || (p.length > 3 && (city.includes(p) || p.includes(city)))) ||
        (region && parts.some((p) => p === region));
    });
  }

  /* -------------------------------------------------------------- meetups */

  function addMeetup(eventId, data) {
    const e = getEvent(eventId);
    if (!e) return null;
    const m = {
      id: uid('m'),
      date: (data && data.date) || e.date,
      people: (data && data.people) || [],
      place: (data && data.place) || '',
      note: (data && data.note) || ''
    };
    e.meetups = (e.meetups || []).concat(m);
    e.updatedAt = Date.now();
    commit();
    return m;
  }

  function updateMeetup(eventId, meetupId, patch) {
    const e = getEvent(eventId);
    if (!e) return null;
    const m = (e.meetups || []).find((x) => x.id === meetupId);
    if (!m) return null;
    Object.assign(m, patch);
    e.updatedAt = Date.now();
    commit();
    return m;
  }

  function removeMeetup(eventId, meetupId) {
    const e = getEvent(eventId);
    if (!e) return;
    e.meetups = (e.meetups || []).filter((m) => m.id !== meetupId);
    e.updatedAt = Date.now();
    commit();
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
      const eventIds = new Set(state.events.map((e) => e.id));
      (next.events || []).forEach((e) => {
        if (!eventIds.has(e.id)) state.events.push(e);
      });
      const actIds = new Set(state.activities.map((a) => a.id));
      (next.activities || []).forEach((a) => {
        if (!actIds.has(a.id)) state.activities.push(a);
      });
      const debtIds = new Set(state.debts.map((d) => d.id));
      (next.debts || []).forEach((d) => {
        if (!debtIds.has(d.id)) state.debts.push(d);
      });
      const expIds = new Set(state.expenses.map((x) => x.id));
      (next.expenses || []).forEach((x) => {
        if (!expIds.has(x.id)) state.expenses.push(x);
      });
      const thIds = new Set(state.thanks.map((t) => t.id || 'th'));
      (next.thanks || []).forEach((t) => {
        if (!thIds.has(t.id)) state.thanks.push(t);
      });
      const hhIds = new Set(state.households.map((h) => h.id || 'hh'));
      (next.households || []).forEach((h) => {
        if (!hhIds.has(h.id)) state.households.push(h);
      });
      const srIds = new Set((state.settlements || []).map((r) => r.id));
      (next.settlements || []).forEach((r) => {
        if (!srIds.has(r.id)) state.settlements.push(r);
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
    const blankHandles = { viber: '', telegram: '', messenger: '', signal: '', instagram: '' };
    const handles = (obj) => Object.assign({}, blankHandles, obj || {});
    const connection = (obj) => Object.assign({ kind: '', place: '', via: '', note: '' }, obj || {});
    const mk = (data, extra) => Object.assign({
      id: uid('p'), first: '', last: '', nickname: '', phones: [], emails: [],
      address: {}, birthday: null, notes: '', photo: '', tags: [],
      career: [], school: { name: '', grade: '', class: '', note: '' },
      abilities: [], hobbies: [], gender: '', bloodGroup: '',
      handles: handles(), connection: connection(),
      health: { conditions: [], allergies: [], notes: '' },
      lastContacted: '', createdAt: Date.now(), updatedAt: Date.now()
    }, data, extra);

    const rosa = mk({
      first: 'Rosa', last: 'Delgado', birthday: { y: 1949, m: 3, d: 8 },
      phones: [{ label: 'home', number: '+34 954 221 118' }],
      address: { street: 'Calle Feria 12', city: 'Sevilla', country: 'Spain' },
      tags: ['grandmother'], notes: 'Makes the best tortilla. Visits on Sunday afternoons.',
      career: [{ id: 'j_rosa', title: 'Primary school teacher', employer: 'CEIP Feria', from: '1968-09', to: '2010-06', current: false }],
      abilities: ['cooking', 'telling stories', 'keeping everyone fed'],
      health: { conditions: ['arthritis'], allergies: [], notes: 'Knee replaced in 2019. Prefers the ground floor.' }
    });
    const miguel = mk({
      first: 'Miguel', last: 'Delgado', birthday: { y: 1946, m: 9, d: 21 },
      phones: [{ label: 'mobile', number: '+34 611 452 900' }], tags: ['grandfather'],
      career: [{ id: 'j_miguel', title: 'Mechanic', employer: 'Talleres Delgado', from: '1962-01', to: '2008-12', current: false }],
      abilities: ['fixing anything', 'gardening']
    });
    const carmen = mk({
      first: 'Carmen', last: 'Delgado', birthday: { y: 1952, m: 12, d: 2 },
      address: { city: 'Córdoba', country: 'Spain' }, tags: ['great-aunt'],
      career: [{ id: 'j_carmen', title: 'Nurse', employer: 'Hospital Reina Sofía', from: '1974-09', to: '2017-03', current: false }],
      abilities: ['knitting', 'remembering every birthday']
    });
    const elena = mk({
      first: 'Elena', last: 'Delgado', birthday: { y: 1974, m: 7, d: 14 },
      phones: [{ label: 'mobile', number: '+34 622 118 330' }], emails: ['elena@example.com'],
      address: { street: 'Calle Betis 40', city: 'Sevilla', country: 'Spain' },
      tags: ['cousin'], notes: 'Organises the summer trip every August.',
      career: [{ id: 'j_elena', title: 'Architect', employer: 'Estudio Sur', from: '2001-09', current: true }],
      abilities: ['drawing plans', 'finding cheap flights', 'hosting']
    });
    const tomas = mk({
      first: 'Tomás', last: 'Delgado', birthday: { y: 1978, m: 1, d: 30 },
      phones: [{ label: 'mobile', number: '+34 699 004 512' }], tags: ['uncle'],
      career: [{ id: 'j_tomas', title: 'History teacher', employer: 'IES Triana', from: '2004-09', current: true }],
      abilities: ['explaining things', 'chess']
    });
    const james = mk({
      first: 'James', last: 'Okafor', birthday: { y: 1972, m: 4, d: 5 },
      emails: ['james@example.com'], tags: ['partner'],
      career: [{ id: 'j_james', title: 'Software engineer', employer: 'Freelance', from: '1998-06', current: true }],
      abilities: ['making coffee', 'patience']
    });
    const priya = mk({
      first: 'Priya', last: 'Nair', birthday: { y: 1980, m: 11, d: 19 },
      address: { city: 'Granada', country: 'Spain' }, tags: ['partner'],
      career: [{ id: 'j_priya', title: 'Doctor', employer: 'Hospital Virgen de las Nieves', from: '2006-09', current: true }],
      abilities: ['staying calm', 'running']
    });
    const maya = mk({
      first: 'Maya', last: 'Okafor', birthday: { y: 2003, m: 6, d: 25 }, tags: ['daughter'],
      school: { name: 'University of Sevilla', grade: '3rd year', class: 'Biology', note: '' },
      abilities: ['painting', 'languages']
    });
    const noah = mk({
      first: 'Noah', last: 'Okafor', birthday: { y: 2007, m: 2, d: 11 }, tags: ['son'],
      school: { name: 'IES Triana', grade: 'Grade 12', class: '12B', note: 'Exams in June' },
      abilities: ['football', 'maths'],
      health: { conditions: ['asthma'], allergies: ['pollen'], notes: 'Inhaler in his school bag.' }
    });
    const leo = mk({
      first: 'Leo', last: 'Delgado', birthday: { y: 2012, m: 10, d: 7 }, tags: ['cousin'],
      school: { name: 'CEIP San Jacinto', grade: 'Grade 8', class: '8A', note: '' },
      abilities: ['guitar', 'making friends']
    });
    const sol = mk({
      first: 'Sol', last: 'Muñoz', birthday: { y: 1982, m: 8, d: 17 },
      phones: [{ label: 'mobile', number: '+34 655 890 123' }], emails: ['sol@example.com'],
      address: { city: 'Sevilla', country: 'Spain' }, tags: ['colleague'],
      career: [{ id: 'j_sol', title: 'Project architect', employer: 'Estudio Sur', from: '2012-04', current: true }],
      abilities: ['model making', 'calm under pressure'],
      connection: { kind: 'work', place: 'Estudio Sur', via: '', note: 'Colleague from my own studio.' }
    });
    const nadia = mk({
      first: 'Nadia', last: 'Haddad', birthday: { y: 1986, m: 5, d: 9 },
      phones: [{ label: 'mobile', number: '+34 677 200 441' }],
      address: { city: 'Sevilla', country: 'Spain' }, tags: ['colleague'],
      career: [{ id: 'j_nadia', title: 'Exam invigilator', employer: 'IES Triana', from: '2018-09', current: false }],
      abilities: ['organising', 'patience'],
      connection: { kind: 'work', place: 'IES Triana', via: tomas.id, note: 'A colleague from Tomás’s school.' }
    });

    const all = [rosa, miguel, carmen, elena, tomas, james, priya, maya, noah, leo, sol, nadia];

    const details = {
      rosa: { gender: 'female', bloodGroup: 'A+', hobbies: ['gardening', 'baking'], handles: { viber: '+34954221118' } },
      miguel: { gender: 'male', bloodGroup: 'O+', hobbies: ['woodwork', 'football'] },
      carmen: { gender: 'female', bloodGroup: 'B+', hobbies: ['knitting', 'crosswords'] },
      elena: {
        gender: 'female', bloodGroup: 'A-', hobbies: ['hiking', 'photography'],
        handles: { viber: '+34622118330', telegram: 'elenadelgado', messenger: 'elena.delgado', instagram: 'elena.delgado' }
      },
      tomas: { gender: 'male', bloodGroup: 'O-', hobbies: ['chess', 'history walks'], handles: { telegram: 'tomasdelgado' } },
      james: { gender: 'male', bloodGroup: 'AB+', hobbies: ['running', 'coffee'], handles: { signal: '+447700900123', telegram: 'jokafor' } },
      priya: { gender: 'female', bloodGroup: 'B-', hobbies: ['yoga', 'running'], handles: { viber: '+34600111222' } },
      maya: { gender: 'female', bloodGroup: 'A+', hobbies: ['painting', 'languages'], handles: { instagram: 'maya.okafor' } },
      noah: { gender: 'male', bloodGroup: 'O+', hobbies: ['football', 'gaming'] },
      leo: { gender: 'male', bloodGroup: 'A+', hobbies: ['guitar', 'skateboarding'], handles: { telegram: 'leodelgado' } },
      sol: { gender: 'female', bloodGroup: 'AB-', hobbies: ['hiking', 'photography'], handles: { telegram: 'solmunoz', messenger: 'sol.munoz' } },
      nadia: { gender: 'female', bloodGroup: 'B-', hobbies: ['pottery', 'walking'], handles: { telegram: 'nadiyah' } }
    };
    const byKey = { rosa, miguel, carmen, elena, tomas, james, priya, maya, noah, leo, sol, nadia };
    Object.keys(details).forEach((key) => {
      const d = details[key];
      Object.assign(byKey[key], {
        gender: d.gender || '', bloodGroup: d.bloodGroup || '',
        hobbies: d.hobbies || [], handles: handles(d.handles), connection: connection(d.connection || byKey[key].connection)
      });
    });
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
    link('friend', elena, priya);
    link('friend', tomas, james);

    const football = addActivity({
      name: 'Saturday football',
      category: 'sport', usualDay: 6, usualTime: '10:00',
      usualPeople: [elena.id, james.id, noah.id, tomas.id],
      active: true
    });
    const hiking = addActivity({
      name: 'Sunday hike',
      category: 'outdoor', usualDay: 0, usualTime: '09:00',
      usualPeople: [elena.id, sol.id, priya.id],
      active: true
    });
    const golf = addActivity({
      name: 'Monthly golf',
      category: 'sport', usualDay: -1, usualTime: '',
      usualPeople: [tomas.id, james.id],
      active: true
    });

    const ago = (n) => toYMD(new Date(Date.now() - n * 86400000));
    const ahead = (n) => toYMD(new Date(Date.now() + n * 86400000));
    const moment = (type, title, date, endDate, place, people, notes) => {
      const e = {
        id: uid('e'), type, title, date, endDate: endDate || '', place: place || '',
        notes: notes || '', people: people.map((p) => p.id),
        direction: '', via: '', meetups: [],
        createdAt: Date.now(), updatedAt: Date.now()
      };
      state.events.push(e);
      return e;
    };
    const log = (type, date, contact, extra) => state.events.push(Object.assign({
      id: uid('e'), type, title: '', date, endDate: '', place: '', notes: '',
      people: [contact.id], direction: '', via: '', meetups: [],
      createdAt: Date.now(), updatedAt: Date.now()
    }, extra));

    moment('visit', 'Sunday lunch at Abuela’s', ago(9), '', 'Calle Feria 12, Sevilla', [rosa, miguel, elena, maya], 'Tortilla, lots of noise, Miguel told the same story twice.');
    moment('trip', 'Sierra de Grazalema', ago(64), ago(58), 'Grazalema', [elena, james, maya, noah], 'Long walks, cold nights, no phone signal.');
    moment('event', 'Noah’s birthday dinner', ago(35), '', 'Casa de Elena', [elena, james, noah, maya]);
    const granada = moment('trip', 'Granada in winter', ahead(26), ahead(30), 'Granada', [elena, james]);
    granada.meetups = [{
      id: uid('m'), date: ahead(27), people: [elena.id, james.id],
      place: 'Café Bib Rambla', note: 'Lunch at 1pm'
    }];
    log('call', ago(6), elena, { direction: 'out', via: 'WhatsApp', notes: 'Talked about the Granada trip.' });
    log('message', ago(12), rosa, { direction: 'in', via: 'SMS' });
    log('social', ago(20), james, { direction: 'out', via: 'Instagram' });

    // Sample activity sessions with attendance.
    const satFootball = {
      id: uid('e'), type: 'activity', title: 'Saturday football',
      date: ago(7), endDate: '', place: 'Parque de los Príncipes', notes: '',
      people: [elena.id, james.id, noah.id, tomas.id],
      direction: '', via: '', activityId: football.id, openInvitation: false,
      attendance: [
        { personId: elena.id, status: 'attending', note: '' },
        { personId: james.id, status: 'attending', note: '' },
        { personId: noah.id, status: 'busy', note: 'Exam revision' },
        { personId: tomas.id, status: 'attending', note: '' }
      ],
      meetups: [], createdAt: Date.now(), updatedAt: Date.now()
    };
    state.events.push(satFootball);

    const sunHike = {
      id: uid('e'), type: 'activity', title: 'Sunday hike',
      date: ago(14), endDate: '', place: 'Sierra de Grazalema', notes: '',
      people: [elena.id, sol.id, priya.id],
      direction: '', via: '', activityId: hiking.id, openInvitation: true,
      attendance: [
        { personId: elena.id, status: 'attending', note: '' },
        { personId: sol.id, status: 'maybe', note: 'Might be late' },
        { personId: priya.id, status: 'attending', note: '' }
      ],
      meetups: [], createdAt: Date.now(), updatedAt: Date.now()
    };
    state.events.push(sunHike);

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
    friendsOf,
    partnersOf,
    parentsOf,
    childrenOf,
    siblingsOf,
    descendantsOf,
    addRelationship,
    removeRelationship,

    EVENT_TYPES,
    currentJob,
    contactsInPlace,
    workCircles,
    circleOf,
    inCircle,
    genderLabel,
    connectionLabel,
    primaryNumber,
    appLinks,
    GENDER_OPTIONS,
    BLOOD_GROUPS,
    CONNECTION_OPTIONS,
    HANDLE_KEYS,
    addMeetup,
    updateMeetup,
    removeMeetup,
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
    mostMet,
    seenWithin,

    CONTACT_STATUSES,
    LIFE_EVENT_KINDS,
    addLifeEvent,
    updateLifeEvent,
    deleteLifeEvent,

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
    buildICS,

    activities,
    getActivity,
    addActivity,
    updateActivity,
    deleteActivity,
    nextActivityDate,
    ACTIVITY_CATEGORIES,
    THANK_KINDS,
    DAYS,
    ATTEND_STATUS,
    CURRENCIES,

    debts,
    getDebt: (id) => state.debts.find((d) => d.id === id) || null,
    addDebt,
    updateDebt,
    deleteDebt,
    settleDebt,
    thanks,
    thankName,
    householdOf,
    peopleAtAddress,
    visitHousehold,
    addThank,
    updateThank,
    deleteThank,
    getThank,
    thanksSummary,
    donate,
    addHousehold,
    updateHousehold,
    deleteHousehold,
    getHousehold,
    households,
    seedSample,
    debtRemaining,
    repayDebt,
    removeRepayment,
    expenses,
    getExpense: (id) => state.expenses.find((x) => x.id === id) || null,
    addExpense,
    updateExpense,
    deleteExpense,
    settleExpense,
    expenseBalances,
    personMoney,
    moneySummary,
    settlements,
    money,
    round2
  };
})(typeof window !== 'undefined' ? window : globalThis);
