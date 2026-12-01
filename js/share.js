/* Kin — sharing & export: vCard contacts, family tree as PNG image or PDF.
   Everything is generated on-device; nothing is uploaded anywhere. */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  /* ------------------------------------------------------------- helpers */

  function stamp() {
    return new Date().toISOString().slice(0, 10);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  /* Share a file with the phone's share sheet when possible, otherwise
     download it. Returns 'shared' | 'downloaded' | 'cancelled'. */
  async function shareFile(file, title) {
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return 'shared';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
      }
    }
    downloadBlob(file.name, file);
    return 'downloaded';
  }

  /* -------------------------------------------------------------- vCards */

  function escV(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  /* vCard lines should be folded at 75 octets; 73 chars is safe for ASCII. */
  function foldLine(line) {
    const out = [line.slice(0, 73)];
    let rest = line.slice(73);
    while (rest.length) {
      out.push(' ' + rest.slice(0, 72));
      rest = rest.slice(72);
    }
    return out.join('\r\n');
  }

  function vcard(c) {
    const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    const first = c.first || '';
    const last = c.last || '';
    lines.push(`N:${escV(last)};${escV(first)};;;`);
    lines.push(`FN:${escV(Kin.displayName(c))}`);
    if (c.nickname) lines.push(`NICKNAME:${escV(c.nickname)}`);
    (c.phones || []).filter((p) => p && p.number).forEach((p) => {
      lines.push(`TEL;TYPE=${String(p.label || 'mobile').toUpperCase()}:${escV(p.number)}`);
    });
    (c.emails || []).filter(Boolean).forEach((e) => lines.push(`EMAIL;TYPE=INTERNET:${escV(e)}`));
    const a = c.address || {};
    if (a.street || a.city || a.region || a.postal || a.country) {
      lines.push(`ADR;TYPE=HOME:;;${escV(a.street)};${escV(a.city)};${escV(a.region)};${escV(a.postal)};${escV(a.country)}`);
    }
    if (c.birthday && c.birthday.y) {
      lines.push(`BDAY:${c.birthday.y}-${pad2(c.birthday.m)}-${pad2(c.birthday.d)}`);
    }
    const handles = c.handles || {};
    if (handles.telegram) lines.push(`URL:https://t.me/${escV(String(handles.telegram).replace(/^@/, ''))}`);
    if (c.notes) lines.push(`NOTE:${escV(c.notes)}`);
    lines.push('END:VCARD');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }

  function vcardText(list) {
    return (list || []).map(vcard).join('\r\n');
  }

  function vcardFile(list) {
    const name = list.length === 1 ? `kin-${Kin.displayName(list[0]).replace(/\s+/g, '-')}.vcf` : `kin-contacts-${stamp()}.vcf`;
    return new File([vcardText(list)], name, { type: 'text/vcard' });
  }

  async function contact(c) {
    if (!c) return;
    const file = vcardFile([c]);
    const res = await shareFile(file, `${Kin.displayName(c)} — contact`);
    if (res === 'shared') UI().toast('Contact shared');
    else if (res === 'downloaded') UI().toast('Contact file saved — open it to import');
  }

  async function contacts(list) {
    const people = (list || []).filter(Boolean);
    if (!people.length) { UI().toast('No contacts to share yet'); return; }
    const file = vcardFile(people);
    const res = await shareFile(file, `${people.length} Kin contacts`);
    if (res === 'shared') UI().toast(`${people.length} contacts shared`);
    else if (res === 'downloaded') UI().toast('Contacts file saved — open it to import');
  }

  /* ---------------------------------------------------- tree image / PDF */

  function themeColors() {
    const css = getComputedStyle(document.documentElement);
    const C = (n, fb) => (css.getPropertyValue(n) || fb).trim();
    return {
      bg: C('--bg', '#14110c'),
      surface: C('--surface', '#201a12'),
      line: C('--line', '#3a2f1e'),
      text: C('--text', '#f3ead7'),
      text2: C('--text-2', '#d8cbb2'),
      muted: C('--muted', '#a99a7e'),
      accent: C('--accent', '#d4af37'),
      accentText: C('--accent-text', '#241a05')
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  /* Draw the current tree (same chart layout as the Family tree view) to a
     canvas: partner lines, parent-child elbows, then the cards. */
  function drawTree() {
    const s = Kin.state();
    if (!s.contacts.length) return null;
    let focusId = Kin.treeFocus;
    if (!focusId || !Kin.getContact(focusId)) {
      focusId = (s.settings.meId && Kin.getContact(s.settings.meId)) ? s.settings.meId : s.contacts[0].id;
    }
    const extended = Kin.treeState ? Kin.treeState.extended : true;
    const chart = Kin.treeChart(focusId, extended);
    if (!chart) return null;
    const col = themeColors();

    const PAD = 30;
    const TITLE_H = 100;
    const FOOT_H = 40;
    const CSS_W = chart.width + PAD * 2;
    const height = TITLE_H + chart.height + FOOT_H;

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = CSS_W * scale;
    canvas.height = Math.ceil(height) * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);

    /* background */
    ctx.fillStyle = col.bg;
    ctx.fillRect(0, 0, CSS_W, height);

    /* title */
    ctx.fillStyle = col.text;
    ctx.font = '700 30px -apple-system, system-ui, sans-serif';
    ctx.fillText(fitText(ctx, Kin.displayName(chart.focus), CSS_W - PAD * 2), PAD, PAD + 34);
    ctx.fillStyle = col.muted;
    ctx.font = '400 15px -apple-system, system-ui, sans-serif';
    ctx.fillText(`Family tree · ${extended ? 'extended family' : 'immediate family'} · made with Kin`, PAD, PAD + 60);
    const grad = ctx.createLinearGradient(PAD, 0, PAD + 220, 0);
    grad.addColorStop(0, '#f3d98b');
    grad.addColorStop(1, col.accent);
    ctx.fillStyle = grad;
    roundRect(ctx, PAD, PAD + 74, 220, 3, 2);
    ctx.fill();

    ctx.save();
    ctx.translate(PAD, TITLE_H);

    /* connectors */
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = col.muted;
    ctx.lineCap = 'round';
    chart.couples.forEach(({ a, b }) => {
      const y = a.y + a.h / 2;
      const x1 = b.x > a.x ? a.x + a.w : a.x;
      const x2 = b.x > a.x ? b.x : b.x + b.w;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    });
    chart.links.forEach((l) => {
      const cx = l.child.x + l.child.w / 2;
      ctx.beginPath();
      ctx.moveTo(l.ax, l.ay);
      if (Math.abs(l.ax - cx) < 1) ctx.lineTo(cx, l.child.y);
      else { ctx.lineTo(l.ax, l.midY); ctx.lineTo(cx, l.midY); ctx.lineTo(cx, l.child.y); }
      ctx.stroke();
    });
    ctx.fillStyle = col.accent;
    chart.links.forEach((l) => {
      ctx.beginPath();
      ctx.arc(l.ax, l.ay, 2.6, 0, Math.PI * 2);
      ctx.fill();
    });

    /* cards */
    chart.nodes.forEach((n) => {
      const item = n.p;
      ctx.fillStyle = col.surface;
      roundRect(ctx, n.x, n.y, n.w, n.h, 14);
      ctx.fill();
      ctx.strokeStyle = n.self ? col.accent : col.line;
      ctx.lineWidth = n.self ? 2 : 1;
      ctx.stroke();

      /* avatar */
      const cx = n.x + 30;
      const cy = n.y + n.h / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fillStyle = Kin.UI.colorFor(item.id);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(Kin.UI.initials(Kin.displayName(item)), cx, cy + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      /* texts */
      const tx = n.x + 58;
      const maxW = n.w - 70;
      ctx.fillStyle = item.status === 'deceased' ? col.muted : col.text;
      ctx.font = '600 15px -apple-system, system-ui, sans-serif';
      const name = Kin.displayName(item) + (item.status === 'deceased' ? ' †' : '') + (item.favorite ? ' ★' : '');
      ctx.fillText(fitText(ctx, name, maxW), tx, n.y + 26);
      const bits = [n.relation];
      if (item.status === 'lost') bits.push('lost touch');
      ctx.fillStyle = col.muted;
      ctx.font = '400 12.5px -apple-system, system-ui, sans-serif';
      ctx.fillText(fitText(ctx, bits.join(' · '), maxW), tx, n.y + 45);
    });

    ctx.restore();

    /* footer */
    ctx.fillStyle = col.muted;
    ctx.font = '400 13px -apple-system, system-ui, sans-serif';
    ctx.fillText('Kin — private, on-device family contacts', PAD, height - 18);

    return canvas;
  }

  function canvasToJpegBytes(canvas) {
    const durl = canvas.toDataURL('image/jpeg', 0.92);
    const bin = atob(durl.split(',')[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  /* Minimal single-image PDF (JPEG XObject) — no dependencies. */
  function buildPDF(jpeg, w, h) {
    const enc = new TextEncoder();
    const parts = [];
    const offsets = [];
    let len = 0;
    const push = (u8) => { parts.push(u8); len += u8.length; };
    const pushStr = (str) => push(enc.encode(str));

    pushStr('%PDF-1.4\n');
    offsets[1] = len;
    pushStr('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');
    offsets[2] = len;
    pushStr('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n');
    offsets[3] = len;
    pushStr(`3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >> endobj\n`);
    offsets[4] = len;
    pushStr(`4 0 obj << /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >> stream\n`);
    push(jpeg);
    pushStr('\nendstream endobj\n');
    offsets[5] = len;
    const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q\n`;
    pushStr(`5 0 obj << /Length ${enc.encode(content).length} >> stream\n${content}endstream endobj\n`);
    const xref = len;
    pushStr('xref\n0 6\n0000000000 65535 f \n');
    for (let i = 1; i <= 5; i++) pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    pushStr(`trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(len);
    let o = 0;
    parts.forEach((p) => { out.set(p, o); o += p.length; });
    return out;
  }

  async function treeImage() {
    const canvas = drawTree();
    if (!canvas) { UI().toast('Could not draw the tree', { error: true }); return; }
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) { UI().toast('Could not create the image', { error: true }); return; }
    const file = new File([blob], `kin-tree-${stamp()}.png`, { type: 'image/png' });
    const out = await shareFile(file, 'Kin family tree');
    if (out === 'shared') UI().toast('Tree image shared');
    else if (out === 'downloaded') UI().toast('Tree image saved');
  }

  async function treePDF() {
    const canvas = drawTree();
    if (!canvas) { UI().toast('Could not draw the tree', { error: true }); return; }
    const jpeg = canvasToJpegBytes(canvas);
    const pdf = buildPDF(jpeg, canvas.width, canvas.height);
    const file = new File([pdf], `kin-tree-${stamp()}.pdf`, { type: 'application/pdf' });
    const out = await shareFile(file, 'Kin family tree');
    if (out === 'shared') UI().toast('Tree PDF shared');
    else if (out === 'downloaded') UI().toast('Tree PDF saved');
  }

  /* ------------------------------------------------- QR contact sharing */

  const ADD_BASE = 'https://kyaw-hub.github.io/kin/';

  function addBase() {
    if (global.location && (global.location.protocol === 'http:' || global.location.protocol === 'https:')) {
      return global.location.origin + global.location.pathname;
    }
    return ADD_BASE;
  }

  function addUrl(c) {
    const p = new URLSearchParams();
    p.set('n', Kin.displayName(c));
    const phone = (c.phones || []).find((x) => x && x.number);
    if (phone) p.set('p', phone.number);
    const email = (c.emails || []).find(Boolean);
    if (email) p.set('e', email);
    if (c.gender) p.set('g', c.gender);
    if (c.bloodGroup) p.set('b', c.bloodGroup);
    if (c.hobbies && c.hobbies.length) p.set('h', c.hobbies.join(','));
    if (c.handles && c.handles.telegram) p.set('t', c.handles.telegram);
    if (c.birthday && c.birthday.y) {
      p.set('d', `${c.birthday.y}-${pad2(c.birthday.m)}-${pad2(c.birthday.d)}`);
    }
    const city = c.address && c.address.city;
    if (city) p.set('c', city);
    return `${addBase()}#/add?${p.toString()}`;
  }

  function parseAddHash(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    const start = raw.indexOf('/add');
    if (start < 0) return null;
    const frag = raw.slice(start);
    const q = frag.indexOf('?');
    if (q < 0) return null;
    const p = new URLSearchParams(frag.slice(q + 1));
    const name = (p.get('n') || '').trim().slice(0, 80);
    if (!name) return null;
    const parts = name.split(/\s+/);
    const first = parts.shift();
    const last = parts.join(' ');
    const bd = (p.get('d') || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const blood = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(p.get('b')) ? p.get('b') : '';
    const gender = ['female', 'male', 'other', 'unspecified'].includes(p.get('g')) ? p.get('g') : '';
    return {
      first,
      last,
      phones: p.get('p') ? [{ label: 'mobile', number: p.get('p').slice(0, 40) }] : [],
      emails: p.get('e') ? [p.get('e').slice(0, 80)] : [],
      gender,
      bloodGroup: blood,
      hobbies: (p.get('h') || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12),
      handles: { viber: '', telegram: (p.get('t') || '').slice(0, 40), messenger: '', signal: '', instagram: '' },
      birthday: bd ? { y: +bd[1], m: +bd[2], d: +bd[3] } : null,
      address: p.get('c') ? { city: p.get('c').slice(0, 60) } : {}
    };
  }

  async function contactQR(c) {
    if (!c) return;
    const canvas = Kin.QR.toCanvas(addUrl(c), 8);
    if (!canvas) { UI().toast('Could not create the QR code', { error: true }); return; }
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) { UI().toast('Could not create the QR code', { error: true }); return; }
    const name = Kin.displayName(c).replace(/\s+/g, '-');
    const file = new File([blob], `kin-qr-${name}.png`, { type: 'image/png' });
    const out = await shareFile(file, `${Kin.displayName(c)} — QR code`);
    if (out === 'shared') UI().toast('QR code shared');
    else if (out === 'downloaded') UI().toast('QR code saved — let them scan it');
  }

  /* ------------------------------------------- receiver: /add?… view */

  Kin.views.addContact = function (root) {
    const data = parseAddHash(global.location.hash);
    Kin.setHeader({ title: 'Add contact', subtitle: 'From a Kin QR code', back: true });

    if (!data) {
      root.innerHTML = `<div class="empty">
        ${UI().icon('info', 34)}
        <h3>This link is incomplete</h3>
        <p>The QR code did not contain a contact. Ask them to share it again.</p>
        <a class="btn btn-primary" href="#/people">${UI().icon('people', 18)} Open my people</a>
      </div>`;
      return;
    }

    const phone = data.phones[0] ? data.phones[0].number : '';
    const existing = phone
      ? Kin.contacts().find((c) => (c.phones || []).some((x) => x && x.number === phone))
      : null;

    const chips = [
      data.gender ? `<span class="chip chip-sm">${UI().esc(Kin.genderLabel(data.gender))}</span>` : '',
      data.bloodGroup ? `<span class="chip chip-warm chip-sm">${UI().esc(data.bloodGroup)}</span>` : '',
      ...data.hobbies.map((h) => `<span class="chip chip-hobby chip-sm">${UI().esc(h)}</span>`)
    ].filter(Boolean).join('');

    root.innerHTML = `
      <div class="hero">
        <div class="hero-text">
          <h2>${UI().esc(Kin.displayName(data))}</h2>
          <p class="muted small">${UI().esc([phone, data.emails[0], data.address.city].filter(Boolean).join(' · ') || 'Shared via a Kin QR code')}</p>
          ${chips ? `<div class="chips">${chips}</div>` : ''}
        </div>
      </div>

      ${existing ? `<section class="card card-soft">
        <h3 class="card-title">Already in your people</h3>
        <p class="muted small pad">${UI().esc(Kin.displayName(existing))} is already saved with this number.</p>
        <div class="btn-row">
          <a class="btn btn-primary sm" href="#/person/${encodeURIComponent(existing.id)}">${UI().icon('people', 16)} Open ${UI().esc(existing.first || 'them')}</a>
          <button class="btn btn-ghost sm" type="button" data-add-anyway>Add as a new person</button>
        </div>
      </section>` : `<section class="card">
        <h3 class="card-title">Add to my people?</h3>
        <p class="muted small pad">Everything stays on this device. You can edit or delete it any time.</p>
        <button class="btn btn-primary" type="button" data-add>${UI().icon('plus', 18)} Add ${UI().esc(data.first || 'this person')}</button>
      </section>`}

      <div class="danger-zone">
        <a class="btn btn-ghost btn-danger-text" href="#/people">${UI().icon('x', 18)} Not now</a>
      </div>
    `;

    const add = () => {
      const created = Kin.addContact(data);
      UI().toast(`${Kin.displayName(created)} added`);
      global.location.hash = `#/person/${created.id}`;
    };
    const addBtn = root.querySelector('[data-add]');
    if (addBtn) addBtn.addEventListener('click', add);
    const anyway = root.querySelector('[data-add-anyway]');
    if (anyway) anyway.addEventListener('click', add);
  };

  /* ------------------------------------------- QR data sharing (v7) */

  /* Compact JSON codec: deflate when the browser can, then base64url.
     The first character flags the packing: 'z' = deflated, 'r' = raw. */
  function b64urlEncode(bytes) {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(str) {
    let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function packJson(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (global.CompressionStream) {
      try {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
        const buf = await new Response(stream).arrayBuffer();
        return 'z' + b64urlEncode(new Uint8Array(buf));
      } catch (e) { /* fall through to raw */ }
    }
    return 'r' + b64urlEncode(bytes);
  }

  async function unpackJson(str) {
    const flag = String(str).charAt(0);
    const bytes = b64urlDecode(String(str).slice(1));
    if (flag === 'z') {
      if (!global.DecompressionStream) throw new Error('This browser cannot unpack that code — open it in a newer browser');
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      const buf = await new Response(stream).arrayBuffer();
      return JSON.parse(new TextDecoder().decode(buf));
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function shareUrl(url, title, okMsg) {
    return (async () => {
      const canvas = Kin.QR.toCanvas(url, 8, { level: 'L' });
      if (!canvas) { UI().toast('Could not create the QR code', { error: true }); return; }
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) { UI().toast('Could not create the QR code', { error: true }); return; }
      const file = new File([blob], `kin-qr-${stamp()}.png`, { type: 'image/png' });
      const out = await shareFile(file, title);
      if (out === 'shared') UI().toast('QR code shared');
      else if (out === 'downloaded') UI().toast(okMsg || 'QR code saved — let them scan it');
    })();
  }

  function treeFocusId() {
    const s = Kin.state();
    let focusId = Kin.treeFocus;
    if (!focusId || !Kin.getContact(focusId)) {
      focusId = (s.settings.meId && Kin.getContact(s.settings.meId)) ? s.settings.meId : s.contacts[0].id;
    }
    return focusId;
  }

  /* QR that carries the current family chart: people + family links only,
     so another person can add the same tree to their own Kin. */
  async function treeQR() {
    const s = Kin.state();
    const chart = Kin.treeChart(treeFocusId(), Kin.treeState ? Kin.treeState.extended : true);
    if (!chart || chart.nodes.length < 2) { UI().toast('Add family links first', { error: true }); return; }
    const idx = new Map(chart.nodes.map((n, i) => [n.p.id, i]));
    const people = chart.nodes.map((n) => {
      const b = n.p.birthday;
      const bd = b && b.y ? `${b.y}-${pad2(b.m)}-${pad2(b.d)}` : '';
      return [n.p.id, String(n.p.first || '').slice(0, 60), String(n.p.last || '').slice(0, 60), n.p.gender || '', bd];
    });
    const rels = [];
    s.relationships.forEach((r) => {
      if (!idx.has(r.a) || !idx.has(r.b)) return;
      const t = r.type === 'parent' ? 0 : r.type === 'partner' ? 1 : r.type === 'sibling' ? 2 : -1;
      if (t >= 0) rels.push([t, idx.get(r.a), idx.get(r.b)]);
    });
    let packed;
    try { packed = await packJson({ a: 'kin-tree', v: 1, p: people, r: rels }); }
    catch (e) { UI().toast('Could not pack the tree', { error: true }); return; }
    const url = `${addBase()}#/join?d=${packed}`;
    try { await shareUrl(url, 'Kin family tree — scan to add', 'Tree QR saved — let them scan it'); }
    catch (e) { UI().toast('Too much family for one QR code — export an image or PDF instead', { error: true }); }
  }

  /* QR that carries the whole Kin backup (photos excluded) in one code. */
  async function dataQR() {
    const payload = Kin.exportData();
    (payload.data.contacts || []).forEach((c) => { delete c.photo; });
    let packed;
    try { packed = await packJson(payload); }
    catch (e) { UI().toast('Could not pack the backup', { error: true }); return; }
    const url = `${addBase()}#/restore?d=${packed}`;
    try { await shareUrl(url, 'Kin backup — scan to restore', 'Backup QR saved — let them scan it'); }
    catch (e) { UI().toast('Too much data for one QR code — use Share / Save backup instead', { error: true }); }
  }

  /* ------------------------------------ receiver: /join and /restore */

  function parseDataHash(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    const q = raw.indexOf('?');
    if (q < 0) return null;
    const d = new URLSearchParams(raw.slice(q + 1)).get('d');
    return d ? d.slice(0, 12000) : null;
  }

  function dataEmpty(root, title, text) {
    root.innerHTML = `<div class="empty">
      ${UI().icon('qr', 34)}
      <h3>${UI().esc(title)}</h3>
      <p>${UI().esc(text)}</p>
      <a class="btn btn-primary" href="#/people">${UI().icon('people', 18)} Open my people</a>
    </div>`;
  }

  Kin.views.join = async function (root) {
    Kin.setHeader({ title: 'Shared family tree', subtitle: 'From a Kin QR code', back: true });
    const d = parseDataHash(global.location.hash);
    if (!d) { dataEmpty(root, 'This code is incomplete', 'The QR code did not contain a family tree. Ask them to share it again.'); return; }
    let payload;
    try { payload = await unpackJson(d); }
    catch (e) { dataEmpty(root, 'Could not read that code', e.message || 'The code is damaged.'); return; }
    if (!payload || payload.a !== 'kin-tree' || !Array.isArray(payload.p)) {
      dataEmpty(root, 'Not a Kin tree', 'This QR code does not carry a Kin family tree.');
      return;
    }
    const people = payload.p.slice(0, 200).map((row) => {
      if (!Array.isArray(row)) return null;
      const bd = String(row[4] || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const gender = ['female', 'male', 'other', 'unspecified'].includes(row[3]) ? row[3] : '';
      return {
        id: String(row[0] || '').slice(0, 40),
        first: String(row[1] || '').slice(0, 60),
        last: String(row[2] || '').slice(0, 60),
        gender,
        birthday: bd ? { y: +bd[1], m: +bd[2], d: +bd[3] } : null
      };
    }).filter((c) => c && c.id && (c.first || c.last));
    const ids = new Set(people.map((c) => c.id));
    const rels = (Array.isArray(payload.r) ? payload.r : []).slice(0, 600).map((row) => {
      if (!Array.isArray(row) || !ids.has(people[row[1]] && people[row[1]].id) || !ids.has(people[row[2]] && people[row[2]].id)) return null;
      const type = ['parent', 'partner', 'sibling'][row[0]];
      if (!type) return null;
      return { id: Kin.uid('r'), type, a: people[row[1]].id, b: people[row[2]].id, note: '', createdAt: Date.now() };
    }).filter(Boolean);

    const existing = people.filter((c) => Kin.contacts().some((x) => x.id === c.id)).length;
    root.innerHTML = `
      <div class="hero">
        <div class="hero-text">
          <h2>${people.length} ${people.length === 1 ? 'person' : 'people'}</h2>
          <p class="muted small">${rels.length} family ${rels.length === 1 ? 'link' : 'links'} · shared via a Kin QR code</p>
        </div>
      </div>
      <section class="card">
        <h3 class="card-title">Add this family tree?</h3>
        <p class="muted small pad">The people and their family links will be merged into your Kin. Nothing is uploaded anywhere.${existing ? ` ${existing} ${existing === 1 ? 'is' : 'are'} already on this device and will be kept as they are.` : ''}</p>
        <button class="btn btn-primary" type="button" data-add>${UI().icon('plus', 18)} Add to my people</button>
      </section>
      <div class="danger-zone">
        <a class="btn btn-ghost btn-danger-text" href="#/people">${UI().icon('x', 18)} Not now</a>
      </div>`;
    root.querySelector('[data-add]').addEventListener('click', () => {
      Kin.importData({ contacts: people, relationships: rels }, 'merge');
      UI().toast(`${people.length} ${people.length === 1 ? 'person' : 'people'} added`);
      global.location.hash = '#/tree';
    });
  };

  Kin.views.restore = async function (root) {
    Kin.setHeader({ title: 'Restore from QR', subtitle: 'A Kin backup in one code', back: true });
    const d = parseDataHash(global.location.hash);
    if (!d) { dataEmpty(root, 'This code is incomplete', 'The QR code did not contain a backup. Ask them to share it again.'); return; }
    let payload;
    try { payload = await unpackJson(d); }
    catch (e) { dataEmpty(root, 'Could not read that code', e.message || 'The code is damaged.'); return; }
    const incoming = payload && payload.data ? payload.data : payload;
    if (!incoming || !Array.isArray(incoming.contacts)) {
      dataEmpty(root, 'Not a Kin backup', 'This QR code does not carry a Kin backup.');
      return;
    }
    const count = incoming.contacts.length;
    const relCount = (incoming.relationships || []).length;
    const evCount = (incoming.events || []).length;
    root.innerHTML = `
      <div class="hero">
        <div class="hero-text">
          <h2>${count} ${count === 1 ? 'person' : 'people'}</h2>
          <p class="muted small">${relCount} links · ${evCount} moments · photos stay with the sender</p>
        </div>
      </div>
      <section class="card">
        <h3 class="card-title">Merge this backup?</h3>
        <p class="muted small pad">People, links, moments and money entries will be merged into this device. What is already here is kept.</p>
        <button class="btn btn-primary" type="button" data-add>${UI().icon('plus', 18)} Merge into my Kin</button>
      </section>
      <div class="danger-zone">
        <a class="btn btn-ghost btn-danger-text" href="#/settings">${UI().icon('x', 18)} Not now</a>
      </div>`;
    root.querySelector('[data-add]').addEventListener('click', () => {
      const res = Kin.importData(payload, 'merge');
      UI().toast(`Merged ${res.count} people`);
      global.location.hash = '#/home';
    });
  };

  Kin.share = {
    contact,
    contacts,
    contactQR,
    treeImage,
    treePDF,
    treeQR,
    dataQR,
    packJson,
    unpackJson,
    vcardText,
    buildPDF,
    addUrl,
    parseAddHash
  };
})(window);