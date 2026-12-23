/* QR encoder for FERRY - byte mode, error correction L, versions 1 to 6.
 *
 * Written here instead of fetched because the page is the product and the product has no
 * internet: a CDN script would be a blank square on the one machine that needs it. Capped at
 * version 6 (136 bytes at ECC L) because the only thing FERRY encodes is a local address such as
 * http://192.168.43.1:8080/ - 25 bytes. Anything longer than the cap returns null and the page
 * shows the address as text, which is the honest fallback.
 *
 * No dependencies, ES5, no DOM: qr.js returns a boolean matrix that the caller draws.
 */
(function (root) {
  'use strict';

  var EC_L = 1;
  /* version: [totalCodewords, ecPerBlock, blocks, dataPerBlock...] for ECC L only */
  var VERSIONS = {
    1: { total: 26, ec: 7, blocks: 1, data: [19] },
    2: { total: 44, ec: 10, blocks: 1, data: [34] },
    3: { total: 70, ec: 15, blocks: 1, data: [55] },
    4: { total: 100, ec: 20, blocks: 1, data: [80] },
    5: { total: 134, ec: 26, blocks: 1, data: [108] },
    6: { total: 172, ec: 18, blocks: 2, data: [68, 68] }
  };
  var ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };

  /* ---- GF(256) ---- */
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(n) {
    var poly = [1];
    for (var i = 0; i < n; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    var gen = rsGenerator(ecLen);
    var res = new Array(ecLen);
    for (var i = 0; i < ecLen; i++) res[i] = 0;
    for (var d = 0; d < data.length; d++) {
      var factor = data[d] ^ res[0];
      for (var s = 0; s < ecLen - 1; s++) res[s] = res[s + 1] ^ gfMul(gen[s + 1], factor);
      res[ecLen - 1] = gfMul(gen[ecLen], factor);
    }
    return res;
  }

  /* ---- bit buffer ---- */
  function BitBuf() { this.bits = []; }
  BitBuf.prototype.put = function (value, len) {
    for (var i = len - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  };

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else { out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (var v = 1; v <= 6; v++) {
      var spec = VERSIONS[v];
      var dataCodewords = 0;
      for (var i = 0; i < spec.data.length; i++) dataCodewords += spec.data[i];
      var need = 4 + (v < 10 ? 8 : 16) + byteLen * 8;
      if (need <= dataCodewords * 8) return v;
    }
    return 0;
  }

  /* ---- matrix ---- */
  function Matrix(size) {
    this.size = size;
    this.m = [];
    this.reserved = [];
    for (var y = 0; y < size; y++) {
      this.m.push(new Array(size));
      this.reserved.push(new Array(size));
      for (var x = 0; x < size; x++) { this.m[y][x] = 0; this.reserved[y][x] = false; }
    }
  }
  Matrix.prototype.set = function (x, y, v) { this.m[y][x] = v ? 1 : 0; this.reserved[y][x] = true; };
  Matrix.prototype.isFree = function (x, y) { return !this.reserved[y][x]; };

  function placeFinder(mx, cx, cy) {
    for (var dy = -1; dy <= 7; dy++) {
      for (var dx = -1; dx <= 7; dx++) {
        var x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= mx.size || y >= mx.size) continue;
        var on = (dx >= 0 && dx <= 6 && (dy === 0 || dy === 6)) ||
                 (dy >= 0 && dy <= 6 && (dx === 0 || dx === 6)) ||
                 (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
        mx.set(x, y, on ? 1 : 0);
      }
    }
  }

  function placeAlignment(mx, cx, cy) {
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        var on = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
        mx.set(cx + dx, cy + dy, on ? 1 : 0);
      }
    }
  }

  function placeFunctionPatterns(mx, version) {
    var size = mx.size;
    placeFinder(mx, 0, 0);
    placeFinder(mx, size - 7, 0);
    placeFinder(mx, 0, size - 7);
    for (var i = 8; i < size - 8; i++) {
      mx.set(i, 6, i % 2 === 0 ? 1 : 0);
      mx.set(6, i, i % 2 === 0 ? 1 : 0);
    }
    mx.set(8, size - 8, 1); // dark module
    var pos = ALIGN[version] || [];
    for (var a = 0; a < pos.length; a++) {
      for (var b = 0; b < pos.length; b++) {
        var cx = pos[a], cy = pos[b];
        // skip the three corners the finder patterns own
        if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue;
        placeAlignment(mx, cx, cy);
      }
    }
    // reserve format areas
    for (var k = 0; k <= 8; k++) {
      if (k !== 6) { mx.reserved[8][k] = true; mx.reserved[k][8] = true; }
    }
    for (var q = 0; q < 8; q++) {
      mx.reserved[8][size - 1 - q] = true;
      mx.reserved[size - 1 - q][8] = true;
    }
    mx.reserved[6][8] = true;
    mx.reserved[8][6] = true;
  }

  function placeFormat(mx, mask) {
    var size = mx.size;
    var data = (EC_L << 3) | mask; // ECC L is 01 in the format bits
    var v = data << 10;
    var g = 0x537;
    for (var i = 14; i >= 10; i--) {
      if ((v >>> i) & 1) v ^= g << (i - 10);
    }
    var bits = ((data << 10) | v) ^ 0x5412;
    for (var b = 0; b <= 14; b++) {
      var bit = (bits >>> b) & 1;
      // vertical strip beside the top-left finder
      if (b < 6) mx.set(8, b, bit);
      else if (b < 8) mx.set(8, b + 1, bit);
      else if (b === 8) mx.set(7, 8, bit);
      else mx.set(14 - b, 8, bit);
      // horizontal strip and the bottom-left / top-right copies
      if (b < 8) mx.set(size - 1 - b, 8, bit);
      else mx.set(8, size - 15 + b, bit);
    }
    mx.set(8, size - 8, 1);
  }

  function placeData(mx, codewords) {
    var size = mx.size;
    var bitIndex = 0;
    var total = codewords.length * 8;
    var up = true;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // skip the vertical timing column
      for (var vert = 0; vert < size; vert++) {
        var y = up ? size - 1 - vert : vert;
        for (var c = 0; c < 2; c++) {
          var x = right - c;
          if (!mx.isFree(x, y)) continue;
          var bit = 0;
          if (bitIndex < total) {
            bit = (codewords[bitIndex >> 3] >>> (7 - (bitIndex & 7))) & 1;
            bitIndex++;
          }
          mx.m[y][x] = bit;
        }
      }
      up = !up;
    }
  }

  function maskFn(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
    return false;
  }

  function applyMask(mx, mask) {
    for (var y = 0; y < mx.size; y++) {
      for (var x = 0; x < mx.size; x++) {
        if (mx.reserved[y][x]) continue;
        if (maskFn(mask, x, y)) mx.m[y][x] ^= 1;
      }
    }
  }

  function penalty(mx) {
    var size = mx.size, score = 0, x, y, run, i;
    // rule 1: runs of five or more
    for (y = 0; y < size; y++) {
      run = 1;
      for (x = 1; x < size; x++) {
        if (mx.m[y][x] === mx.m[y][x - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (x = 0; x < size; x++) {
      run = 1;
      for (y = 1; y < size; y++) {
        if (mx.m[y][x] === mx.m[y - 1][x]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // rule 2: 2x2 blocks
    for (y = 0; y < size - 1; y++) {
      for (x = 0; x < size - 1; x++) {
        var v = mx.m[y][x];
        if (v === mx.m[y][x + 1] && v === mx.m[y + 1][x] && v === mx.m[y + 1][x + 1]) score += 3;
      }
    }
    // rule 3: finder-like patterns
    var pat = [1, 0, 1, 1, 1, 0, 1];
    function matches(get, start) {
      for (i = 0; i < 7; i++) if (get(start + i) !== pat[i]) return false;
      return true;
    }
    function zeroes(get, start, len) {
      for (var k = 0; k < len; k++) if (get(start + k) !== 0) return false;
      return true;
    }
    for (y = 0; y < size; y++) {
      (function (row) {
        var get = function (idx) { return row >= 0 && idx >= 0 && idx < size ? mx.m[row][idx] : -1; };
        for (var s = 0; s + 6 < size; s++) {
          if (!matches(get, s)) continue;
          if (zeroes(get, s - 4, 4) || zeroes(get, s + 7, 4)) score += 40;
        }
      })(y);
    }
    for (x = 0; x < size; x++) {
      (function (col) {
        var get = function (idx) { return idx >= 0 && idx < size ? mx.m[idx][col] : -1; };
        for (var s = 0; s + 6 < size; s++) {
          if (!matches(get, s)) continue;
          if (zeroes(get, s - 4, 4) || zeroes(get, s + 7, 4)) score += 40;
        }
      })(x);
    }
    // rule 4: dark/light balance
    var dark = 0;
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) dark += mx.m[y][x];
    var ratio = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(ratio - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    var bytes = utf8Bytes(String(text));
    var version = pickVersion(bytes.length);
    if (!version) return null;
    var spec = VERSIONS[version];
    var totalData = 0;
    for (var i = 0; i < spec.data.length; i++) totalData += spec.data[i];

    var buf = new BitBuf();
    buf.put(4, 4); // byte mode
    buf.put(bytes.length, 8);
    for (var b = 0; b < bytes.length; b++) buf.put(bytes[b], 8);
    var capacity = totalData * 8;
    var term = Math.min(4, capacity - buf.bits.length);
    buf.put(0, term);
    while (buf.bits.length % 8 !== 0) buf.bits.push(0);
    var codewords = [];
    for (var k = 0; k < buf.bits.length; k += 8) {
      var byteVal = 0;
      for (var m = 0; m < 8; m++) byteVal = (byteVal << 1) | buf.bits[k + m];
      codewords.push(byteVal);
    }
    var pad = [0xec, 0x11];
    var p = 0;
    while (codewords.length < totalData) { codewords.push(pad[p % 2]); p++; }

    // split into blocks, add ECC, then interleave
    var blocks = [];
    var offset = 0;
    for (var bi = 0; bi < spec.blocks; bi++) {
      var dlen = spec.data[bi];
      var chunk = codewords.slice(offset, offset + dlen);
      offset += dlen;
      blocks.push({ data: chunk, ec: rsEncode(chunk, spec.ec) });
    }
    var out = [];
    var maxData = 0;
    for (var z = 0; z < blocks.length; z++) maxData = Math.max(maxData, blocks[z].data.length);
    for (var di = 0; di < maxData; di++) {
      for (var bj = 0; bj < blocks.length; bj++) {
        if (di < blocks[bj].data.length) out.push(blocks[bj].data[di]);
      }
    }
    for (var ei = 0; ei < spec.ec; ei++) {
      for (var bk = 0; bk < blocks.length; bk++) out.push(blocks[bk].ec[ei]);
    }

    var size = 17 + version * 4;
    var best = null;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var mx = new Matrix(size);
      placeFunctionPatterns(mx, version);
      placeFormat(mx, mask);
      placeData(mx, out);
      applyMask(mx, mask);
      var sc = penalty(mx);
      if (sc < bestScore) { bestScore = sc; best = mx; }
    }
    return best ? best.m : null;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { encode: encode };
  else root.FerryQR = { encode: encode };
})(typeof window !== 'undefined' ? window : this);
