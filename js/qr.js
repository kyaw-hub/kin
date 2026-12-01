/* Kin — compact QR code generator (byte mode, versions 1-40, ECC level L or M).
   Dependency-free: GF(256) Reed-Solomon, matrix placement, masking.
   Tables follow the ISO/IEC 18004 standard (same values as the well-known
   Project Nayuki QR-Code-generator, MIT).
   Exposes Kin.QR.encode(text, {level}) -> { size, modules, version, level },
   Kin.QR.toCanvas(text, scale, opts) and Kin.QR.capacity(level). */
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

  /* ------------------------------------- version tables (ISO/IEC 18004) */

  /* [ecCodewordsPerBlock, group1Blocks, group1Data, group2Blocks, group2Data] */
  const ECC_CW = {
    L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28]
  };
  const NUM_BLOCKS = {
    L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]
  };
  const LEVEL_BITS = { L: 1, M: 0 };

  /* number of raw (data+ec+remainder) modules, before splitting into blocks */
  function rawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function alignPositions(ver) {
    if (ver === 1) return [];
    const numAlign = Math.floor(ver / 7) + 2;
    const step = Math.floor((ver * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
    const result = [6];
    for (let pos = ver * 4 + 10; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  function versionInfoBits(ver) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    return (ver << 12) | rem;
  }

  function tableFor(level, ver) {
    const ec = ECC_CW[level][ver];
    const numBlocks = NUM_BLOCKS[level][ver];
    const raw = Math.floor(rawDataModules(ver) / 8);
    const numShort = numBlocks - raw % numBlocks;
    const shortLen = Math.floor(raw / numBlocks);
    const d1 = shortLen - ec;
    return [ec, numShort, d1, numBlocks - numShort, d1 + 1];
  }

  /* ------------------------------------------------------ data encoding */

  function dataCodewords(bytes, level, version) {
    const [, g1, d1, g2, d2] = tableFor(level, version);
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

  function interleave(data, level, version) {
    const [ec, g1, d1, g2, d2] = tableFor(level, version);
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

  function formatBits(level, mask) {
    const data = (LEVEL_BITS[level] << 3) | mask;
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
    const centers = alignPositions(version);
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
      const bits = versionInfoBits(version);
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

  function drawFormat(m, size, level, mask) {
    const bits = formatBits(level, mask);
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

  function encode(text, opts) {
    const level = (opts && (opts.level || opts.ecl)) || 'M';
    if (LEVEL_BITS[level] === undefined) throw new Error('Bad ECC level');
    const bytes = utf8Bytes(String(text));
    let version = 0;
    for (let v = 1; v <= 40; v++) {
      const [, g1, d1, g2, d2] = tableFor(level, v);
      const cap = g1 * d1 + g2 * d2;
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) { version = v; break; }
    }
    if (!version) throw new Error('Too much data for a Kin QR code');

    const codewords = interleave(dataCodewords(bytes, level, version), level, version);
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
      drawFormat(copy, size, level, mask);
      const pen = penalty(copy, size);
      if (pen < bestPenalty) { bestPenalty = pen; best = copy; }
    }
    return { size, modules: best, version, level };
  }

  /* largest byte payload that fits in a version-40 symbol at this level */
  function capacity(level) {
    const [, g1, d1, g2, d2] = tableFor(level || 'M', 40);
    return Math.floor((g1 * d1 + g2 * d2) * 8 - 4 - 16) / 8 | 0;
  }

  function toCanvas(text, scale, opts) {
    const { size, modules } = encode(text, opts);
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
  global.Kin.QR = { encode, toCanvas, capacity };
})(window);