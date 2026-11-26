/* Tiny self-contained QR code generator (byte mode, versions 1-40).
   No external libraries, so the QR page loads instantly and works offline.
   Usage: QRGen.svg("https://example.com", { ecl: "H", logo: "DA" }) */
(function (root) {
  "use strict";
  var ECL = { L: [0, 1], M: [1, 0], Q: [2, 3], H: [3, 2] }; // [table row, format bits]
  var ECC_CW = [
    [-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
    [-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
    [-1,13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
    [-1,17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30]
  ];
  var NB = [
    [-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
    [-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
    [-1,1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
    [-1,1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81]
  ];

  function rawModules(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function dataCodewords(v, e) { return Math.floor(rawModules(v) / 8) - ECC_CW[e][v] * NB[e][v]; }
  function gmul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rsDivisor(d) {
    var r = []; for (var i = 0; i < d; i++) r.push(0); r[d - 1] = 1; var root = 1;
    for (i = 0; i < d; i++) { for (var j = 0; j < d; j++) { r[j] = gmul(r[j], root); if (j + 1 < d) r[j] ^= r[j + 1]; } root = gmul(root, 2); }
    return r;
  }
  function rsRemainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= gmul(c, f); }); });
    return r;
  }
  function utf8(s) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(s));
    return Array.from(Buffer.from(s, "utf8"));
  }

  function matrix(text, eclName) {
    var e = ECL[eclName || "M"], ei = e[0], bytes = utf8(text), v, bits = [];
    for (v = 1; v <= 40; v++) {
      var need = 4 + (v < 10 ? 8 : 16) + 8 * bytes.length;
      if (need <= dataCodewords(v, ei) * 8) break;
    }
    if (v > 40) throw new Error("Text too long for a QR code");
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCodewords(v, ei) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }

    // error correction + interleave
    var nb = NB[ei][v], eccLen = ECC_CW[ei][v], raw = Math.floor(rawModules(v) / 8);
    var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen), blocks = [], off = 0;
    for (i = 0; i < nb; i++) {
      var dat = data.slice(off, off + shortLen - eccLen + (i < nShort ? 0 : 1)); off += dat.length;
      var ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc));
    }
    var cw = [];
    for (i = 0; i < blocks[0].length; i++) for (var j = 0; j < blocks.length; j++)
      if (i !== shortLen - eccLen || j >= nShort) cw.push(blocks[j][i]);

    // layout
    var size = v * 4 + 17, m = [], fn = [];
    for (i = 0; i < size; i++) { m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function set(x, y, d) { m[y][x] = d; fn[y][x] = true; }
    for (i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (p) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = p[0] + dx, yy = p[1] + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, d !== 2 && d !== 4);
      }
    });
    var al = [];
    if (v > 1) {
      var na = Math.floor(v / 7) + 2, step = Math.floor((v * 8 + na * 3 + 5) / (na * 4 - 4)) * 2;
      al = [6]; for (var pos = size - 7; al.length < na; pos -= step) al.splice(1, 0, pos);
    }
    al.forEach(function (ay, ii) { al.forEach(function (ax, jj) {
      var last = al.length - 1;
      if ((ii === 0 && jj === 0) || (ii === 0 && jj === last) || (ii === last && jj === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    function format(mask) {
      var d = (e[1] << 3) | mask, r = d; for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var f = ((d << 10) | r) ^ 0x5412, g = function (n) { return ((f >>> n) & 1) === 1; };
      for (var q2 = 0; q2 <= 5; q2++) set(8, q2, g(q2));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (q2 = 9; q2 < 15; q2++) set(14 - q2, 8, g(q2));
      for (q2 = 0; q2 < 8; q2++) set(size - 1 - q2, 8, g(q2));
      for (q2 = 8; q2 < 15; q2++) set(8, size - 15 + q2, g(q2));
      set(8, size - 8, true);
    }
    format(0);
    if (v >= 7) {
      var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (v << 12) | r;
      for (i = 0; i < 18; i++) { var bit = ((vb >>> i) & 1) === 1, a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); }
    }
    var bi = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && bi < cw.length * 8) { m[y][x] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; }
      }
    }
    var masks = [
      function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; },
      function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
      function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; },
      function (x, y) { return x * y % 2 + x * y % 3 === 0; },
      function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; },
      function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }
    ];
    function applyMask(k) { for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) if (!fn[y][x] && masks[k](x, y)) m[y][x] = !m[y][x]; }
    function penalty() {
      var p = 0, dark = 0, lines = [];
      for (var y = 0; y < size; y++) { var row = "", col = ""; for (var x = 0; x < size; x++) { row += m[y][x] ? 1 : 0; col += m[x][y] ? 1 : 0; if (m[y][x]) dark++; } lines.push(row, col); }
      lines.forEach(function (l) {
        (l.match(/0{5,}|1{5,}/g) || []).forEach(function (run) { p += run.length - 2; });
        var s = "0000" + l + "0000", idx = -1;
        while ((idx = s.indexOf("1011101", idx + 1)) !== -1) {
          if (s.substr(idx - 4, 4) === "0000" || s.substr(idx + 7, 4) === "0000") p += 40;
        }
      });
      for (y = 0; y < size - 1; y++) for (var x2 = 0; x2 < size - 1; x2++) {
        var c = m[y][x2]; if (c === m[y][x2 + 1] && c === m[y + 1][x2] && c === m[y + 1][x2 + 1]) p += 3;
      }
      var total = size * size; p += Math.ceil(Math.abs(dark * 20 - total * 10) / total - 1) * 10;
      return p;
    }
    var best = 0, bestP = Infinity;
    for (var k2 = 0; k2 < 8; k2++) { applyMask(k2); format(k2); var pp = penalty(); if (pp < bestP) { bestP = pp; best = k2; } applyMask(k2); }
    applyMask(best); format(best);
    return { size: size, version: v, modules: m };
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }

  /* Styled SVG: soft rounded dots, rounded finder "eyes", optional centre badge. */
  function svg(text, o) {
    o = o || {};
    var q = matrix(text, o.ecl || "H"), n = q.size, quiet = o.quiet == null ? 4 : o.quiet, full = n + quiet * 2;
    var dark = o.dark || "#111", light = o.light || "#fff", accent = o.accent || dark;
    var hole = (o.logo || o.image) ? Math.ceil(n * 0.24) | 1 : 0, h0 = (n - hole) / 2, h1 = h0 + hole;
    function inFinder(x, y) { return (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8); }
    var dots = "";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      if (!q.modules[y][x] || inFinder(x, y)) continue;
      if (hole && x >= h0 - 0.5 && x < h1 + 0.5 && y >= h0 - 0.5 && y < h1 + 0.5) continue;
      dots += '<rect x="' + (x + quiet + 0.06) + '" y="' + (y + quiet + 0.06) + '" width=".88" height=".88" rx=".34"/>';
    }
    var eyes = "", R = o.eyeRadius == null ? 0.4 : o.eyeRadius;
    function rr(x, y, w, h, r) {
      r = Math.min(r, w / 2); if (r <= 0) return "M" + x + " " + y + "h" + w + "v" + h + "h" + (-w) + "z";
      return "M" + (x + r) + " " + y + "h" + (w - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " " + r + "v" + (h - 2 * r) +
        "a" + r + " " + r + " 0 0 1 " + (-r) + " " + r + "h" + (2 * r - w) + "a" + r + " " + r + " 0 0 1 " + (-r) + " " + (-r) +
        "v" + (2 * r - h) + "a" + r + " " + r + " 0 0 1 " + r + " " + (-r) + "z";
    }
    [[0, 0], [n - 7, 0], [0, n - 7]].forEach(function (p) {
      var ex = p[0] + quiet, ey = p[1] + quiet;
      eyes += '<path fill="' + dark + '" fill-rule="evenodd" d="' + rr(ex, ey, 7, 7, R) + rr(ex + 1, ey + 1, 5, 5, Math.max(R - 0.9, 0)) + '"/>';
      eyes += '<path fill="' + accent + '" d="' + rr(ex + 2, ey + 2, 3, 3, R * 0.55) + '"/>';
    });
    var badge = "";
    if (hole && o.image) {
      var c2 = h0 + quiet + hole / 2, rad = hole / 2 + 0.2;
      badge = '<defs><clipPath id="qrface"><circle cx="' + c2 + '" cy="' + c2 + '" r="' + (rad - 0.55) + '"/></clipPath></defs>' +
        '<circle cx="' + c2 + '" cy="' + c2 + '" r="' + rad + '" fill="' + accent + '"/>' +
        '<image href="' + esc(o.image) + '" x="' + (c2 - rad) + '" y="' + (c2 - rad) + '" width="' + (rad * 2) + '" height="' + (rad * 2) + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#qrface)"/>';
    } else if (hole) {
      var bx = h0 + quiet, bw = hole, cx = bx + bw / 2;
      badge = '<rect x="' + (bx + 0.35) + '" y="' + (bx + 0.35) + '" width="' + (bw - 0.7) + '" height="' + (bw - 0.7) + '" rx="' + (bw * 0.26) + '" fill="' + accent + '"/>' +
        '<text x="' + cx + '" y="' + (cx + bw * 0.13) + '" text-anchor="middle" font-family="' + esc(o.font || "Arial, sans-serif") + '" font-weight="700" font-size="' + (bw * 0.38) + '" fill="' + light + '">' + esc(o.logo) + '</text>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + full + ' ' + full + '" shape-rendering="geometricPrecision" role="img" aria-label="QR code for ' + esc(text) + '">' +
      '<rect width="' + full + '" height="' + full + '" fill="' + light + '"/><g fill="' + dark + '">' + dots + '</g>' + eyes + badge + '</svg>';
  }

  var api = { matrix: matrix, svg: svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.QRGen = api;
})(this);
