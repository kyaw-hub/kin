/* Kin — compact QR code generator (byte mode, ECC level M, versions 1-10).
   Dependency-free: GF(256) Reed-Solomon, matrix placement, masking.
   Exposes Kin.QR.encode(text) -> { size, modules } and Kin.QR.toCanvas. */
(function (global) {
  'use strict';

  /* ------------------------------------------------ GF(256) arithmetic */

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function () {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function mul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= mul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Uint8Array(data.length + ecLen);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const factor = res[i];
      if (!factor) continue;
      for (let j = 0; j < gen.length; j++) res[i + j] ^= mul(gen[j], factor);
    }
    return res.slice(data.length);
  }

  /* ------------------------------------- version tables (ECC level M) */

  /* [ecCodewordsPerBlock, group1Blocks, group1Data, group2Blocks, group2Data] */
  const TABLE = {
    1: [10, 1, 16, 0, 0],
    2: [16, 1, 28, 0, 0],
    3: [26, 1, 44, 0, 0],
    4: [18, 2, 32, 0, 0],
    5: [24, 2, 43, 0, 0],
    6: [16, 4, 27, 0, 0],
    7: [18, 4, 31, 0, 0],
    8: [22, 2, 38, 2, 39],
    9: [22, 3, 36, 2, 37],
    10: [26, 4, 43, 1, 44]
  };

  const ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  const VERSION_INFO = { 7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3 };
  const LEVEL_BITS = 0; /* M */

  /* ------------------------------------------------------ data encoding */

  function dataCodewords(bytes, version) {
    const [, g1, d1, g2, d2] = TABLE[version];
    const total = g1 * d1 + g2 * d2;
    const bits = [];
    const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };

    push(4, 4); /* byte mode */
    push(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach((b) => push(b, 8));

    const cap = total * 8;
    push(0, Math.min(4, cap - bits.length)); /* terminator */
    while (bits.length % 8) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    let pad = 0;
    while (data.length < total) data.push((pad++ % 2 === 0) ? 0xec : 0x11);
    return data;
  }

  function interleave(data, version) {
    const [ec, g1, d1, g2, d2] = TABLE[version];
    const blocks = [];
    let off = 0;
    for (let i = 0; i < g1; i++) { blocks.push(data.slice(off, off + d1)); off += d1; }
    for (let i = 0; i < g2; i++) { blocks.push(data.slice(off, off + d2)); off += d2; }
    const ecBlocks = blocks.map((b) => rsRemainder(b, ec));
    const out = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) blocks.forEach((b) => { if (i < b.length) out.push(b[i]); });
    for (let i = 0; i < ec; i++) ecBlocks.forEach((b) => out.push(b[i]));
    return out;
  }

  /* ------------------------------------------------------ matrix drawing */

  function formatBits(mask) {
    const data = (LEVEL_BITS << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function buildBase(version) {
    const size = version * 4 + 17;
    const m = new Uint8Array(size * size);
    const reserved = new Uint8Array(size * size);
    const set = (r, c, v) => { m[r * size + c] = v; reserved[r * size + c] = 1; };

    /* finder patterns + separators */
    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          const dark = (r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)));
          set(rr, cc, dark ? 1 : 0);
        }
      }
    };
    finder(0, 0);
    finder(0, size - 7);
    finder(size - 7, 0);

    /* timing patterns */
    for (let i = 8; i < size - 8; i++) {
      set(6, i, (i % 2 === 0) ? 1 : 0);
      set(i, 6, (i % 2 === 0) ? 1 : 0);
    }

    /* alignment patterns */
    const centers = ALIGN[version];
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        const r0 = centers[i];
        const c0 = centers[j];
        /* skip the three finder corners */
        if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
            set(r0 + r, c0 + c, dark ? 1 : 0);
          }
        }
      }
    }

    /* reserve format areas (drawn per mask later) */
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) reserved[8 * size + i] = 1;
      reserved[i * size + 8] = 1;
    }
    for (let i = 0; i < 8; i++) reserved[(size - 1 - i) * size + 8] = 1;
    for (let i = 0; i < 9; i++) reserved[8 * size + (size - 1 - i)] = 1;

    /* dark module */
    set(size - 8, 8, 1);

    /* version info (v >= 7) */
    if (version >= 7) {
      const bits = VERSION_INFO[version];
      for (let i = 0; i < 18; i++) {
        const bit = (bits >> i) & 1;
        const row = size - 11 + (i % 3);
        const col = Math.floor(i / 3);
        set(row, col, bit);
        set(col, row, bit);
      }
    }

    return { m, reserved, size };
  }

  function placeData(m, reserved, size, codewords) {
    const totalBits = codewords.length * 8;
    let bit = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const col = right - j;
          const row = upward ? size - 1 - vert : vert;
          if (reserved[row * size + col]) continue;
          let v = 0;
          if (bit < totalBits) v = (codewords[bit >> 3] >> (7 - (bit & 7))) & 1;
          m[row * size + col] = v;
          bit++;
        }
      }
    }
  }

  function drawFormat(m, size, mask) {
    const bits = formatBits(mask);
    const bit = (i) => (bits >> i) & 1;
    for (let i = 0; i <= 5; i++) m[8 * size + i] = bit(i);
    m[8 * size + 7] = bit(6);
    m[8 * size + 8] = bit(7);
    m[7 * size + 8] = bit(8);
    for (let i = 9; i <= 14; i++) m[(14 - i) * size + 8] = bit(i);
    for (let i = 0; i <= 7; i++) m[(size - 1 - i) * size + 8] = bit(i);
    for (let i = 8; i <= 14; i++) m[8 * size + (size - 15 + i)] = bit(i);
    m[(size - 8) * size + 8] = 1; /* dark module is always dark */
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function penalty(m, size) {
    let p = 0;
    /* rule 1: runs of 5+ */
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (m[r * size + c] === m[r * size + c - 1]) run++;
        else { if (run >= 5) p += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) p += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (m[r * size + c] === m[(r - 1) * size + c]) run++;
        else { if (run >= 5) p += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) p += 3 + (run - 5);
    }
    /* rule 2: 2x2 blocks */
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = m[r * size + c];
        if (v === m[r * size + c + 1] && v === m[(r + 1) * size + c] && v === m[(r + 1) * size + c + 1]) p += 3;
      }
    }
    /* rule 3: finder-like patterns */
    const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    const matches = (get) => {
      let a = true;
      let b = true;
      for (let k = 0; k < 11; k++) {
        if (get(k) !== patA[k]) a = false;
        if (get(k) !== patB[k]) b = false;
      }
      return a || b;
    };
    for (let r = 0; r < size; r++) {
      for (let c = 0; c + 11 <= size; c++) {
        if (matches((k) => m[r * size + c + k])) p += 40;
      }
    }
    for (let c = 0; c < size; c++) {
      for (let r = 0; r + 11 <= size; r++) {
        if (matches((k) => m[(r + k) * size + c])) p += 40;
      }
    }
    /* rule 4: dark ratio */
    let dark = 0;
    for (let i = 0; i < m.length; i++) dark += m[i];
    const pct = (dark * 100) / (size * size);
    p += 10 * Math.floor(Math.abs(pct - 50) / 5);
    return p;
  }

  /* -------------------------------------------------------------- public */

  function utf8Bytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let code = str.codePointAt(i);
      if (code > 0xffff) i++;
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
    return out;
  }

  function encode(text) {
    const bytes = utf8Bytes(String(text));
    let version = 0;
    for (let v = 1; v <= 10; v++) {
      const [, g1, d1, g2, d2] = TABLE[v];
      const cap = g1 * d1 + g2 * d2;
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) { version = v; break; }
    }
    if (!version) throw new Error('Too much data for a Kin QR code');

    const codewords = interleave(dataCodewords(bytes, version), version);
    const { m, reserved, size } = buildBase(version);
    placeData(m, reserved, size, codewords);

    let best = null;
    let bestPenalty = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const copy = m.slice();
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!reserved[r * size + c] && maskFn(mask, r, c)) copy[r * size + c] ^= 1;
        }
      }
      drawFormat(copy, size, mask);
      const pen = penalty(copy, size);
      if (pen < bestPenalty) { bestPenalty = pen; best = copy; }
    }
    return { size, modules: best };
  }

  function toCanvas(text, scale) {
    const { size, modules } = encode(text);
    const quiet = 4;
    const s = scale || 8;
    const px = (size + quiet * 2) * s;
    const canvas = document.createElement('canvas');
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (modules[r * size + c]) ctx.fillRect((c + quiet) * s, (r + quiet) * s, s, s);
      }
    }
    return canvas;
  }

  global.Kin = global.Kin || {};
  global.Kin.QR = { encode, toCanvas };
})(window);