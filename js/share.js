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

  /* Draw the current tree (same model as the Family tree view) to a canvas. */
  function drawTree() {
    const s = Kin.state();
    if (!s.contacts.length) return null;
    let focusId = Kin.treeFocus;
    if (!focusId || !Kin.getContact(focusId)) {
      focusId = (s.settings.meId && Kin.getContact(s.settings.meId)) ? s.settings.meId : s.contacts[0].id;
    }
    const extended = Kin.treeState ? Kin.treeState.extended : true;
    const model = Kin.treeModel(focusId, extended);
    const col = themeColors();

    const PAD = 30;
    const CARD_W = 236;
    const CARD_H = 66;
    const GAP = 14;
    const LABEL_H = 30;
    const ROW_GAP = 26;
    const TITLE_H = 96;
    const FOOT_H = 40;
    const CSS_W = 1200;
    const perLine = Math.max(1, Math.floor((CSS_W - PAD * 2 + GAP) / (CARD_W + GAP)));

    /* pre-compute wrapped lines per row */
    const rows = model.rows.map((r) => {
      const lines = [];
      for (let i = 0; i < r.people.length; i += perLine) lines.push(r.people.slice(i, i + perLine));
      return { label: r.label, lines };
    });

    let height = TITLE_H + FOOT_H + PAD;
    rows.forEach((r) => { height += LABEL_H + r.lines.length * (CARD_H + GAP) + ROW_GAP; });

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
    ctx.fillText(fitText(ctx, Kin.displayName(model.focus), CSS_W - PAD * 2), PAD, PAD + 34);
    ctx.fillStyle = col.muted;
    ctx.font = '400 15px -apple-system, system-ui, sans-serif';
    ctx.fillText(`Family tree · ${extended ? 'extended family' : 'immediate family'} · made with Kin`, PAD, PAD + 60);
    const grad = ctx.createLinearGradient(PAD, 0, PAD + 220, 0);
    grad.addColorStop(0, '#f3d98b');
    grad.addColorStop(1, col.accent);
    ctx.fillStyle = grad;
    roundRect(ctx, PAD, PAD + 74, 220, 3, 2);
    ctx.fill();

    /* rows */
    let y = TITLE_H;
    rows.forEach((r) => {
      if (!r.lines.length || !r.lines[0].length) return;
      ctx.fillStyle = col.accent;
      ctx.font = '600 14px -apple-system, system-ui, sans-serif';
      ctx.fillText(r.label.toUpperCase(), PAD, y + 16);
      y += LABEL_H;
      r.lines.forEach((line) => {
        line.forEach((item, i) => {
          const x = PAD + i * (CARD_W + GAP);
          ctx.fillStyle = col.surface;
          roundRect(ctx, x, y, CARD_W, CARD_H, 14);
          ctx.fill();
          ctx.strokeStyle = col.line;
          ctx.lineWidth = 1;
          ctx.stroke();

          /* avatar */
          const cx = x + 33;
          const cy = y + CARD_H / 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 21, 0, Math.PI * 2);
          ctx.fillStyle = Kin.UI.colorFor(item.p.id);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 15px -apple-system, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(Kin.UI.initials(Kin.displayName(item.p)), cx, cy + 1);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';

          /* texts */
          const tx = x + 64;
          const maxW = CARD_W - 76;
          ctx.fillStyle = col.text;
          ctx.font = '600 16px -apple-system, system-ui, sans-serif';
          ctx.fillText(fitText(ctx, Kin.displayName(item.p), maxW), tx, y + 27);
          const bits = [item.relation];
          if (item.p.gender) bits.push(Kin.genderLabel(item.p.gender));
          if (item.p.bloodGroup) bits.push(item.p.bloodGroup);
          ctx.fillStyle = col.muted;
          ctx.font = '400 13px -apple-system, system-ui, sans-serif';
          ctx.fillText(fitText(ctx, bits.join(' · '), maxW), tx, y + 47);
        });
        y += CARD_H + GAP;
      });
      y += ROW_GAP - GAP;
    });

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

  Kin.share = {
    contact,
    contacts,
    treeImage,
    treePDF,
    vcardText,
    buildPDF
  };
})(window);