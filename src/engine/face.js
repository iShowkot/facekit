// Face engine. Draws a face from measured contours (see scripts/collect) and lights one
// relief model three ways: pencil sketch, tonal and colour.
const FaceEngine = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const DEF = { shape: null, cheek: .5, lid: .3, browDark: .68, bridge: .68, group: 'sa_m', tex: null, age: .3, hair: 2, beard: 0, mole: false, scar: false, glasses: false, stage: 'sketch', seed: 7 };
  // The half-face lines a shape holds, in order, with their point counts. Must match build_model.py.
  const LAYOUT = [['oval', 19], ['eyeU', 9], ['eyeL', 9], ['browU', 5], ['browL', 5], ['noseM', 10], ['noseS', 7], ['lipOU', 6], ['lipOL', 6], ['lipIU', 6], ['lipIL', 6]];
  const UNIT = 57, EYE_Y = 114;   // drawing units per eye-to-eye distance, and the eye line

  // stroke-direction noise, shared by every face
  const N = 512; let hatchA, hatchB, grain;
  const wrap = (v) => v & (N - 1);
  function initNoise() {
    if (grain) return;
    const r = rng(11), w = new Float32Array(N * N), w2 = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { w[i] = r(); w2[i] = r(); }
    const streak = (src, dx, dy, len) => {
      const o = new Float32Array(N * N); let m = 0, s = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let a = 0; for (let k = -len; k <= len; k++) a += src[wrap(Math.round(y + dy * k)) * N + wrap(Math.round(x + dx * k))];
        o[y * N + x] = a;
      }
      for (let i = 0; i < N * N; i++) m += o[i]; m /= N * N;
      for (let i = 0; i < N * N; i++) s += (o[i] - m) ** 2; s = Math.sqrt(s / (N * N));
      for (let i = 0; i < N * N; i++) o[i] = clamp(.5 + (o[i] - m) / s * .23, 0, 1);
      return o;
    };
    hatchA = streak(w, .64, -.77, 13); hatchB = streak(w2, .93, -.36, 9);
    grain = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) grain[y * N + x] = (w[y * N + x] * 2 + w[y * N + wrap(x + 1)] + w[wrap(y + 1) * N + x] + w[wrap(y + 1) * N + wrap(x + 1)]) / 5;
  }

  // monotone-ish curve through [y, halfWidth]
  function curve(pts) {
    return (y) => {
      if (y <= pts[0][0]) return pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) if (y <= pts[i + 1][0]) {
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        const t = (y - p1[0]) / (p2[0] - p1[0]), h = p2[0] - p1[0];
        const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0] || 1) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0] || 1) * h;
        const t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
      }
      return pts[pts.length - 1][1];
    };
  }
  function spline(pts, n) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((d) => .5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    out.push(pts[pts.length - 1].slice()); return out;
  }

  // Real face appearance learned from the data (scripts/collect/appearance.py), set once loaded.
  let LOOKS = null;
  function setAppearance(a) { LOOKS = a; }
  // The grey face for this sketch: its group's average plus its own mix of the main variations.
  function textureCanvas(p) {
    const A = LOOKS, mean = A.means[p.group] || A.means.sa_m, tex = p.tex || [], n = A.half.length, v = new Float32Array(n);
    for (let i = 0; i < n; i++) v[i] = mean[i] / 127 * A.meanRange;
    for (let k = 0; k < tex.length && k < A.modes; k++) { const c = tex[k] * A.scale[k] / 127, off = k * n; if (c) for (let i = 0; i < n; i++) v[i] += c * A.comps[off + i]; }
    const cv = document.createElement('canvas'); cv.width = A.w; cv.height = A.h;
    const cx = cv.getContext('2d'), img = cx.createImageData(A.w, A.h), hw = A.w / 2;
    for (let i = 0; i < n; i++) {
      const q = A.half[i], y = (q / hw) | 0, x = q % hw, dark = clamp((.95 - v[i]) * .3, 0, 1) * 255;
      for (const xx of [x, A.w - 1 - x]) { const o = (y * A.w + xx) * 4; img.data[o] = dark; img.data[o + 3] = 255; }
    }
    cx.putImageData(img, 0, 0); return cv;
  }
  // Stretch that grey face onto this sketch's own feature positions, triangle by triangle.
  function warpTexture(g, W, H, S, ox, oy, p) {
    const A = LOOKS, tex = textureCanvas(p), out = document.createElement('canvas'); out.width = W; out.height = H;
    const c = out.getContext('2d', { willReadFrequently: true }), dst = [];
    for (const [name] of LAYOUT) for (const q of g.L[name]) dst.push([q[0] * S + ox, q[1] * S + oy]);
    for (const i of A.mirror) dst.push([2 * ox - dst[i][0], dst[i][1]]);
    for (let t = 0; t < A.tris.length; t += 3) {
      const i0 = A.tris[t], i1 = A.tris[t + 1], i2 = A.tris[t + 2];
      const x0 = A.tex[i0 * 2], y0 = A.tex[i0 * 2 + 1], x1 = A.tex[i1 * 2] - x0, y1 = A.tex[i1 * 2 + 1] - y0, x2 = A.tex[i2 * 2] - x0, y2 = A.tex[i2 * 2 + 1] - y0;
      const [u0, v0] = dst[i0], u1 = dst[i1][0] - u0, v1 = dst[i1][1] - v0, u2 = dst[i2][0] - u0, v2 = dst[i2][1] - v0;
      const den = x1 * y2 - x2 * y1; if (Math.abs(den) < 1e-6) continue;
      const a = (u1 * y2 - u2 * y1) / den, b = (u2 * x1 - u1 * x2) / den, d = (v1 * y2 - v2 * y1) / den, e = (v2 * x1 - v1 * x2) / den;
      const mx = u0 + (u1 + u2) / 3, my = v0 + (v1 + v2) / 3;
      c.save(); c.beginPath();
      [[u0, v0], [u0 + u1, v0 + v1], [u0 + u2, v0 + v2]].forEach((q, k) => { const dx = q[0] - mx, dy = q[1] - my, l = Math.hypot(dx, dy) || 1, x = q[0] + dx / l * .9, y = q[1] + dy / l * .9; k ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.closePath(); c.clip(); c.setTransform(a, d, b, e, u0 - a * x0 - b * y0, v0 - d * x0 - e * y0); c.drawImage(tex, -.5, -.5); c.restore();
    }
    return c.getImageData(0, 0, W, H).data;
  }

  function geometry(p) {
    // Shapes are stored for the left half of the face in eye units; x = 0 is the midline.
    const L = {}; let i = 0;
    for (const [name, n] of LAYOUT) { L[name] = []; for (let k = 0; k < n; k++, i++) L[name].push([p.shape[i * 2] * UNIT, EYE_Y + p.shape[i * 2 + 1] * UNIT]); }
    // The landmark finder's face edge wraps round towards the ears, which draws the jaw too wide
    // and the face too short. Taper the lower face and lengthen it a little to match a front view.
    L.oval.forEach((q) => { const d = (q[1] - EYE_Y) / UNIT; if (d > 0) { q[0] *= 1 - .15 * smooth(.25, 1.25, d); q[1] = EYE_Y + d * 1.05 * UNIT; } });
    for (const name of ['lipOU', 'lipOL', 'lipIU', 'lipIL']) L[name].forEach((q) => { q[1] += .03 * UNIT; });
    const mirror = (pts) => pts.concat(pts.slice(0, -1).reverse().map((a) => [-a[0], a[1]]));
    // Head outline: the measured face edge from the temple down, a skull dome above it.
    const ov = L.oval, side = spline(ov.slice(6).map((a) => [Math.abs(a[0]), a[1]]), 6);
    const yJoin = ov[6][1], wJoin = Math.abs(ov[6][0]), yTop = ov[0][1] - 47, cy = ov[18][1];
    const half = (y) => {
      if (y <= yTop || y > cy + .4) return 0;
      if (y < yJoin) { const t = (y - yTop) / (yJoin - yTop); return wJoin * Math.pow(1 - Math.pow(1 - t, 2.3), 1 / 2.3); }
      for (let k = 0; k < side.length - 1; k++) if (y <= side[k + 1][1]) return Math.max(0, lerp(side[k][0], side[k + 1][0], clamp((y - side[k][1]) / (side[k + 1][1] - side[k][1] || 1), 0, 1)));
      return 0;
    };
    const eu = L.eyeU, el = L.eyeL, inn = eu[8], out = eu[0];
    for (const lid of [eu, el]) lid.forEach((a, k) => { const axis = lerp(out[1], inn[1], k / 8); a[1] = axis + (a[1] - axis) * 1.34; });
    L.browU.forEach((a, k) => { const b = L.browL[k], m = (a[1] + b[1]) / 2; a[1] = m + (a[1] - m) * .95; b[1] = m + (b[1] - m) * .95; });
    const ex = Math.abs(inn[0] + out[0]) / 2, ey = (inn[1] + out[1]) / 2, ew = Math.abs(inn[0] - out[0]) / 2;
    const brow = L.browU.concat(L.browL), by = brow.reduce((a, b) => a + b[1], 0) / brow.length - 2;
    const nb = L.noseM[9][1] - 2, nw = Math.max(5, Math.abs(L.noseS[4][0]) - 2.5), nwn = clamp((nw - 9.5) / 6, 0, 1);
    const upL = spline(mirror(L.lipOU), 3), loL = spline(mirror(L.lipOL), 3);
    const mid = spline(mirror([L.lipOU[0]].concat(L.lipIU.map((a, k) => [(a[0] + L.lipIL[k][0]) / 2, (a[1] + L.lipIL[k][1]) / 2]))), 3);
    const mw = Math.abs(L.lipOU[0][0]), my = (L.lipIU[5][1] + L.lipIL[5][1]) / 2, lf = Math.max(1.4, (L.lipOL[5][1] - L.lipOU[5][1]) / 3.4);
    return { L, half, yTop, cy, hy: clamp(ov[0][1] - 66, -10, 12), jw: half(cy - 30), nk: half(cy - 24) * .8, ex, ey, ew, by, nb, nw, nwn, mw, my, lf, upL, loL, mid,
      wing: L.noseS.slice(2, 6).map((a) => [Math.abs(a[0]), a[1]]) };
  }

  function heightField(p, g) {
    const G = [];
    const add = (x, y, sx, sy, a) => G.push([x, y, 1 / (2 * sx * sx), 1 / (2 * sy * sy), a]);
    const both = (x, y, sx, sy, a) => { add(x, y, sx, sy, a); add(-x, y, sx, sy, a); };
    both(g.ex - 1, g.by + 1, 13, 4.5, 4.4);
    both(g.ex - 2, g.ey - 4, 12, 7.5, -9); both(g.ex - 15, g.ey - 2, 5, 7, -4);
    both(g.ex, g.ey, 8.5, 5.6, 5.2);
    both(g.ex + 14, 134, 13, 9, 2 + p.cheek * 5); both(g.ex + 8, 160, 11, 12, -1.5 - p.cheek * 3.4);
    both(54, 86, 9, 14, -4); add(0, 74, 30, 15, 2.4);
    both(g.nw - .5, g.nb - 1.5, 3.8, 4, 5.2); add(0, g.nb - 5, 6 + g.nwn * 2, 5.6, 7);
    add(0, g.my - 4.2, g.mw * .62, g.lf * .75, 2.8); add(0, g.my + 4.6, g.mw * .5, g.lf * .85, 3.8);
    add(0, g.my + 13.5, 13, 3.6, -3.6); add(0, g.cy - 11, 11, 7.5, 5);
    both(g.mw + 3.5, g.my + 1, 3.6, 4.5, -2.4); add(0, g.my - 11.5, 1.9, 4, -1.5); both(3.8, g.my - 11, 1.8, 4, .8);
    if (p.age > .25) both(g.ex, g.ey + 10, 9, 2.6, 1.8 * p.age);
    const bw = 4 + (1 - p.bridge) * 2.6, bh = 5.5 + p.bridge * 8, foldA = .8 + p.age * 3;
    return (x, y) => {
      const w = g.half(y); if (w <= .5) return -1e3;
      const r = Math.abs(x) / w; if (r >= 1) return -1e3;
      let z = 46 * Math.pow(1 - Math.pow(r, 2.5), .5) - Math.pow(Math.abs(y - 125) / 100, 2.6) * 26;
      for (let i = 0; i < G.length; i++) { const q = G[i], dx = x - q[0], dy = y - q[1], e = dx * dx * q[2] + dy * dy * q[3]; if (e < 7) z += q[4] * Math.exp(-e); }
      const t = (y - 100) / (g.nb - 4 - 100);
      if (t > -.25 && t < 1.25) { const h = lerp(bh * .45, bh + 5, clamp(t, 0, 1)) * smooth(-.25, .15, t) * (1 - smooth(1, 1.22, t)); const s = lerp(bw, bw + 1.8 + g.nwn * 1.4, clamp(t, 0, 1)); z += h * Math.exp(-(x * x) / (2 * s * s)); }
      const ax = Math.abs(x), x1 = g.nw + 3, y1 = g.nb - 5, x2 = g.mw + 6.5, y2 = g.my + 1, vx = x2 - x1, vy = y2 - y1;
      const u = clamp(((ax - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy), 0, 1), ddx = ax - x1 - vx * u - Math.sin(u * Math.PI) * 1.6, ddy = y - y1 - vy * u;
      z -= foldA * Math.exp(-(ddx * ddx + ddy * ddy) / 7) * Math.sin(clamp(u * .85 + .15, 0, 1) * Math.PI);
      return z;
    };
  }

  function eyeShape(g, p, s) {
    const m = (a) => [s < 0 ? a[0] : -a[0], a[1]];
    const up = spline(g.L.eyeU.map(m).reverse(), 3), lo = spline(g.L.eyeL.map(m), 3);
    const inn = up[0], out = up[up.length - 1];
    return { up, lo, inn, out, top: Math.min(...up.map((a) => a[1])), bot: Math.max(...lo.map((a) => a[1])), cx: (inn[0] + out[0]) / 2 };
  }

  const HAIR = ['Bald', 'Crop', 'Side part', 'Swept back', 'Curly', 'Receding', 'Fringe', 'Long', 'Cap', 'Bald on top', 'Buzz cut', 'Thick side part', 'Slicked back', 'Tight curls', 'Big curls', 'Heavy fringe', 'Deep receding', 'Middle part', 'Thinning', 'Full swept back', 'Headscarf'];
  const BEARD = ['None', 'Stubble', 'Moustache', 'Short beard', 'Full beard', 'Goatee', 'Long beard', 'Chin strap', 'Sideburns', 'Chin beard', 'Soul patch', 'Heavy stubble', 'Very long beard', 'Mutton chops'];

  function render(canvas, props, W, H) {
    initNoise();
    const p = Object.assign({}, DEF); for (const k in props) if (props[k] !== undefined && props[k] !== null) p[k] = props[k];
    W = Math.max(24, Math.round(W)); H = Math.max(30, Math.round(H)); canvas.width = W; canvas.height = H;
    const vw = p.view, S = vw ? W / vw[2] : Math.min(W / 200, H / 250), ox = vw ? W / 2 - vw[0] * S : W / 2, oy = vw ? H / 2 - vw[1] * S : (H - 250 * S) / 2, g = geometry(p), hf = heightField(p, g), R = rng(p.seed * 97 + 5);
    const sketch = p.stage === 'sketch', colour = p.stage === 'colour';

    // --- tone from lit relief
    const q = Math.max(1, Math.round(S / 1.25)), gw = Math.ceil(W / q) + 2, gh = Math.ceil(H / q) + 2, Z = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) Z[j * gw + i] = hf((i * q - ox) / S, (j * q - oy) / S);
    const T = new Float32Array(gw * gh), M = new Float32Array(gw * gh), d = q / S;
    const L = [-.36, -.42, .833];
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
      const k = j * gw + i, z = Z[k], x = (i * q - ox) / S, y = (j * q - oy) / S;
      if (z < -500) {
        // neck and shoulders behind the head
        const nwid = g.nk + 2 + Math.max(0, y - 228) * 1.5;
        if (y > 150 && Math.abs(x) < nwid && y < 246) { const nr = x / nwid; T[k] = (.3 + .3 * smooth(-.3, 1, nr) + .38 * (1 - smooth(g.cy - 8, g.cy + 20, y + Math.abs(x) * .55))) * (1 - smooth(226, 246, y)); M[k] = 1 - smooth(222, 245, y); }
        continue;
      }
      const zl = Z[k - 1] < -500 ? z - 5 * d : Z[k - 1], zr = Z[k + 1] < -500 ? z - 5 * d : Z[k + 1], zu = Z[k - gw] < -500 ? z - 4 * d : Z[k - gw], zd = Z[k + gw] < -500 ? z - 4 * d : Z[k + gw];
      let nx = -(zr - zl) / (2 * d) * .62, ny = -(zd - zu) / (2 * d) * .55; const nn = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const lam = Math.max(0, (nx * L[0] + ny * L[1] + L[2]) * nn);
      let t = .9 * (1 - Math.exp(-1.15 * Math.pow(1 - lam, 1.05))) / .69 * .8 + (1 - nn) * .14;
      const ax = Math.abs(x), ds = Math.hypot((ax - g.ex + 7) / 10, (y - g.ey + 5) / 5.5); t += .3 * Math.exp(-ds * ds);
      const un = Math.hypot(x / (g.nw + 2), (y - g.nb - 4.5) / 3.6); t += .13 * Math.exp(-un * un);
      const ul = Math.hypot(x / (g.mw * .5), (y - g.my - 10) / 2.8); t += .16 * Math.exp(-ul * ul);
      T[k] = t; M[k] = 1;
    }
    const ears = [];
    const lay = document.createElement('canvas'); lay.width = W; lay.height = H; const c = lay.getContext('2d', { willReadFrequently: true });
    c.setTransform(S, 0, 0, S, ox, oy); c.lineCap = 'round'; c.lineJoin = 'round';
    const lw = Math.max(1, .95 / S);
    const poly = (pts) => { c.beginPath(); pts.forEach((a, i) => i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1])); };
    const line = (pts, w, a, taper = 1, jit = .25) => {
      const n = pts.length - 1; const o1 = R() * 9;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
        const t = i / n, pr = (taper ? Math.pow(Math.sin(Math.PI * clamp(t * .92 + .04, 0, 1)), .55) : 1) * (.75 + .25 * Math.sin(i * .7 + o1 + pass * 2));
        const j1 = pass ? jit : 0; c.strokeStyle = `rgba(0,0,0,${clamp(a * (.6 + .4 * pr), 0, 1) * (pass ? .5 : .85)})`; c.lineWidth = Math.max(lw * .55, w * pr);
        c.beginPath(); c.moveTo(pts[i][0] + j1, pts[i][1] - j1); c.lineTo(pts[i + 1][0] + j1, pts[i + 1][1] - j1); c.stroke();
      }
    };
    const hairStroke = (x, y, ang, len, bend, w, a) => {
      c.strokeStyle = `rgba(0,0,0,${a})`; c.lineWidth = w; c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(ang) * len * .5, y + Math.sin(ang) * len * .5, x + Math.cos(ang + bend) * len, y + Math.sin(ang + bend) * len); c.stroke();
    };
    const soft = (x, y, rx, ry, a) => { c.save(); c.translate(x, y); c.scale(rx, ry); const f = c.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(0,0,0,${a})`); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };

    // --- neck, collar, ears, contour
    const nk = g.nk;
    [-1, 1].forEach((s) => {
      line(spline([[s * (nk + 1), g.cy - 24], [s * nk, g.cy + 6], [s * (nk + 3), 236], [s * (nk + 14), 247]], 8), .8, .6);
      line(spline([[s * 9, 249], [s * 7, 240], [s * 14, 226]], 6), .6, .22);
      const w1 = g.half(108), w2 = g.half(143);
      const ear = spline([[s * (w1 - .5), 110], [s * (w1 + 5), 103], [s * (w1 + 10.5), 108], [s * (w1 + 10), 122], [s * (w1 + 6.5), 134], [s * (w2 + 5), 146], [s * (w2 + .5), 143]], 7);
      ears.push(ear); poly(ear); c.fillStyle = s > 0 ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.06)'; c.fill(); line(ear, .9, .8);
      line(spline([[s * (w1 + 2), 112], [s * (w1 + 7), 109], [s * (w1 + 7), 121], [s * (w1 + 3.5), 131]], 6), .6, .5);
      soft(s * (w1 + 3), 126, 3, 6, .4);
      const side = []; for (let y = 92; y <= g.cy + 1.4; y += 1.6) side.push([s * g.half(y), y]);
      side.push([0, g.cy + 1.5]); line(side, s > 0 ? 1.15 : .8, s > 0 ? .85 : .65, 0);
    });

    // --- eyes
    const eyes = [-1, 1].map((s) => eyeShape(g, p, s));
    eyes.forEach((e, i) => {
      const s = i ? 1 : -1, sh = e.up.concat(e.lo);
      c.save(); poly(sh); c.closePath(); c.clip(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fillRect(e.cx - 25, g.ey - 20, 50, 40); c.globalCompositeOperation = 'source-over';
      const ir = 5.3, iy = lerp(e.top, e.bot, .42);
      const f = c.createRadialGradient(e.cx, iy, ir * .25, e.cx, iy, ir); f.addColorStop(0, 'rgba(0,0,0,.95)'); f.addColorStop(.45, 'rgba(0,0,0,.72)'); f.addColorStop(.8, 'rgba(0,0,0,.62)'); f.addColorStop(1, 'rgba(0,0,0,.95)');
      c.fillStyle = f; c.beginPath(); c.arc(e.cx, iy, ir, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.95)'; c.beginPath(); c.arc(e.cx, iy, ir * .43, 0, 7); c.fill();
      soft(e.inn[0], e.inn[1], 5, 4, .3); soft(e.out[0], e.out[1], 6, 4, .3);
      const up2 = e.up.map((a) => [a[0], a[1] + 1]); c.strokeStyle = 'rgba(0,0,0,.34)'; c.lineWidth = 2.6; poly(up2); c.stroke();
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); c.arc(e.cx - 1.8, iy - 1.9, 1.15, 0, 7); c.fill(); c.globalAlpha = .4; c.beginPath(); c.arc(e.cx + 1.9, iy + 2.2, 1.3, 0, 7); c.fill();
      c.restore();
      line(e.up, 1.75, .98, 1, .15); line(e.lo, .65, .55); line(e.lo.map((a) => [a[0], a[1] + 1.4]), .4, .22);
      const cr = (2.7 + (1 - p.lid) * 4.4); line(e.up.map((a, k) => [a[0] + s * .6, a[1] - cr * Math.pow(Math.sin(Math.PI * (k / e.up.length * .8 + .16)), .6)]), .85, .72 + p.lid * .15);
      for (let k = 10; k < e.up.length; k += 2) { const a = e.up[k]; hairStroke(a[0], a[1], s > 0 ? -.7 : Math.PI + .7, 2.4, s * .5, .45, .7); }
      if (p.age > .2) { line(spline([[e.inn[0] + s * 1, e.bot + 3], [e.cx, e.bot + 6.4], [e.out[0] - s * 1, e.bot + 4.4]], 7), .6, p.age * .75); }
      if (p.age > .5) for (let k = 0; k < 3; k++) line(spline([[e.out[0] + s * 4, g.ey - 3 + k * 3.4], [e.out[0] + s * 8, g.ey - 4 + k * 4.4], [e.out[0] + s * 11.5, g.ey - 5 + k * 6]], 5), .5, (p.age - .4) * .95);
      // brow: short hairs filling the space between its measured upper and lower edges
      const bU = g.L.browU.map((a) => [s < 0 ? a[0] : -a[0], a[1]]), bL = g.L.browL.map((a) => [s < 0 ? a[0] : -a[0], a[1]]);
      const n = Math.round(80 + p.browDark * 170);
      for (let k = 0; k < n; k++) {
        const t = R(), u = R(), f = t * 4, j = Math.min(3, f | 0), ft = f - j, w = .12 + .62 * t * t;
        const x = lerp(lerp(bU[j][0], bU[j + 1][0], ft), lerp(bL[j][0], bL[j + 1][0], ft), u), y = lerp(lerp(bU[j][1], bU[j + 1][1], ft), lerp(bL[j][1], bL[j + 1][1], ft), u);
        let dx = bU[j][0] - bU[j + 1][0], dy = bU[j][1] - bU[j + 1][1]; const dl = Math.hypot(dx, dy) || 1; dx = dx / dl * (1 - w); dy = dy / dl * (1 - w) - w;
        hairStroke(x, y, Math.atan2(dy, dx) + (R() - .5) * .4, 2.6 + R() * 2.6, -s * .2, .5 + R() * .35, (.32 + R() * .36) * (.7 + p.browDark * .45));
      }
    });

    // --- nose
    [-1, 1].forEach((s) => {
      c.save(); c.translate(s * g.nw * .5, g.nb + .9); c.rotate(s * -.32); c.fillStyle = 'rgba(0,0,0,.82)'; c.beginPath(); c.ellipse(0, 0, 2.2 + g.nwn * 1.4, 1.25, 0, 0, 7); c.fill(); c.restore();
      line(spline(g.wing.map((a) => [s * a[0], a[1]]), 5), .85, s > 0 ? .8 : .62);
    });
    line(spline([[-g.nw * .45, g.nb + 2], [-2, g.nb + 3.8], [0, g.nb + 4.1], [2, g.nb + 3.8], [g.nw * .45, g.nb + 2]], 6), .75, .6);
    line(spline([[6, 104], [4.6, 117], [5.2, 131], [7.4, g.nb - 9]], 8), .7, .26 + p.bridge * .3);

    // --- mouth
    const mw = g.mw, my = g.my, lf = g.lf, sm = .8;
    const mid = g.mid, upL = g.upL, loL = g.loL;
    c.fillStyle = 'rgba(0,0,0,.24)'; poly(upL.concat(mid.slice().reverse())); c.fill(); c.fillStyle = 'rgba(0,0,0,.1)'; poly(loL.concat(mid.slice().reverse())); c.fill();
    line(mid, 1.3, .95); line(upL, .45, .2); line(loL, .6, .24); soft(-mw, my, 3, 2.4, .5); soft(mw, my, 3, 2.4, .55);
    for (let k = 0; k < 46; k++) { const x = (R() - .5) * mw * 1.7, q0 = 1 - Math.pow(Math.abs(x) / mw, 2); hairStroke(x, my + .8, Math.PI / 2 - x * .02, lf * (.5 + R() * 1.1) * q0, x * .01, .4, .22); hairStroke(x, my, -Math.PI / 2, lf * (.5 + R() * .6) * q0, 0, .45, .28); }

    // --- age lines
    if (p.age > .35) for (let k = 0; k < 3; k++) { const y = 74 + k * 7, a = (p.age - .25) * .75; line(spline([[-27 + k * 3, y + 1.5], [-12, y - .7], [0, y + .6], [13, y - .8], [27 - k * 2, y + 1.6]], 8), .55, a, 1, .5); }
    if (p.age > .4) [-1, 1].forEach((s) => line(spline([[s * 3.6, g.by + 7], [s * 4.4, g.by + 2], [s * 3.4, g.by - 3]], 5), .6, (p.age - .3) * .9));
    if (p.age > .15) [-1, 1].forEach((s) => line(spline([[s * (g.nw + 4), g.nb - 4], [s * (g.nw + 9), g.nb + 7], [s * (mw + 6.6), my + 1]], 8), .7, p.age * .72));

    // --- beard
    const bd = p.beard | 0;
    if (bd) {
      if (bd > 1 && bd < 7) soft(0, (g.nb + 4 + g.my - g.lf) / 2, g.mw + 3, (g.my - g.lf - g.nb - 4) / 2 + 2.5, .42);
      const cnt = [0, 1700, 950, 2900, 3800, 1900, 4400, 1700, 800, 1200, 280, 2800, 4700, 1500][bd], long = bd === 6 || bd === 12, full = bd === 4 || long;
      for (let k = 0; k < cnt; k++) {
        let x, y, ok = false, dens = 1;
        for (let tr = 0; tr < 14 && !ok; tr++) {
          y = lerp(118, g.cy + 1, R()); const w = g.half(y); x = (R() * 2 - 1) * w; const ax = Math.abs(x);
          const stache = y > g.nb + 5.5 && y < my - lf * .9 + ax * .13 && ax < mw + 4.5;
          const lipz = Math.abs(y - my - 2) < lf * 1.9 + 2 && ax < mw + 1.5;
          const edge = lerp(w - 3, g.mw + 5, smooth(120, my + 4, y)) + (R() - .5) * 5;
          const chinz = y > my + lf * 2 + 3 && !(ax < 5 && y < my + lf * 2 + 5);
          const jawz = ax > edge && y > 118;
          if (bd === 13) ok = jawz && y < g.my + 9; else if (bd === 7) ok = !lipz && (jawz || (chinz && y > g.cy - 11)); else if (bd === 8) ok = jawz && y < 154; else if (bd === 9) ok = chinz && ax < 19; else if (bd === 10) ok = ax < 5.5 && y > my + lf * 2 + 1 && y < my + lf * 2 + 10;
          else if (bd === 2) ok = stache; else if (bd === 5) ok = (stache && ax > 1) || (chinz && ax < 17) || (ax > mw + 1 && ax < mw + 5.5 && y > g.nb + 11 && y < my + 13);
          else ok = !lipz && (stache || jawz || chinz);
          if (ok && jawz && y < 146) dens = .55;
        }
        if (!ok || R() > dens) continue;
        const ax = Math.abs(x), s = x < 0 ? -1 : 1, st = y < my - 2 && ax < mw + 4;
        const len = bd === 1 ? .8 + R() * .9 : bd === 11 ? 1.6 + R() * 1.5 : (full ? 5 + R() * 6 : 2.6 + R() * 2.8) * (st ? .75 : long ? 1.7 : 1);
        const ang = st ? Math.PI / 2 - s * (.3 + ax / (g.mw + 5) * .55) + (R() - .5) * .35 : Math.PI / 2 - s * clamp(ax / 60, 0, 1) * -.25 + (R() - .5) * .5;
        hairStroke(x, y, ang, len, -s * .35, bd === 1 ? .6 : .5 + R() * .35, bd === 1 ? .5 : .42 + R() * .38);
      }
      if (full) for (let k = 0; k < (long ? 760 : 420); k++) { const x = (R() * 2 - 1) * (g.jw * .86), y = g.cy - 6 - Math.abs(x) * .38 + R() * 5; hairStroke(x, y, Math.PI / 2 - x * .012, (bd === 12 ? 42 : long ? 22 : 9) + R() * (long ? 18 : 9), -x * .012, .55, .55); }
    }

    // --- moustache, chosen on its own so it can go with any beard
    const ms = p.stache | 0;
    if (ms) {
      const top = g.nb + 5, lipY = my - lf * .9, wide = [0, 2, 4.5, 9, 6, 5, 10, 7][ms], n = [0, 380, 950, 1100, 1500, 1300, 1150, 520][ms];
      soft(0, (top + lipY) / 2, mw + wide, (lipY - top) / 2 + 2, [0, .14, .3, .28, .42, .3, .28, .16][ms]);
      for (let k = 0; k < n; k++) {
        const x = (R() * 2 - 1) * (mw + wide), ax = Math.abs(x), s = x < 0 ? -1 : 1, lo = lipY + ax * .13 + (ms === 4 ? 3.5 : 0) + (ms === 3 ? Math.max(0, ax - mw) * .7 : 0) - (ms === 6 ? Math.max(0, ax - mw + 2) * .9 : 0), hi = ms === 1 || ms === 7 ? lo - 3.2 : top + ax * .06, y = lerp(hi, lo, R());
        if (y >= top) hairStroke(x, y, Math.PI / 2 - s * (.3 + ax / (mw + 5) * (ms === 3 ? .95 : .55)) + (R() - .5) * .35, (2 + R() * 2.2) * (ms === 4 ? 1.4 : 1), -s * .3, .5 + R() * .35, .42 + R() * .38);
      }
      if (ms === 5) for (let k = 0; k < 1000; k++) { const s = R() < .5 ? -1 : 1, y = lerp(my - 2, g.cy - 9, R()); hairStroke(s * (mw + R() * 8 - (y - my) * .12), y, Math.PI / 2 + s * .1, 2.4 + R() * 2.4, 0, .5, .45 + R() * .35); }
    }

    // --- hair
    const hs = p.hair | 0, HS = { 10: [1, .35, .55, 1], 11: [2, 1.5, 1, 1], 12: [3, .55, 1, 1], 13: [4, .55, 1, 1], 14: [4, 1.7, 1, 1], 15: [6, 1.35, 1, 1], 16: [5, 1, 1, 1.9], 17: [2, 1, 1, 1, .5], 18: [1, 1, .4, 1], 19: [3, 1.5, 1, 1] }[hs];
    const h = HS ? HS[0] : hs === 9 || hs === 20 ? 0 : hs, vm = HS ? HS[1] : 1, am = HS ? HS[2] : 1, rm = HS ? HS[3] : 1, partAt = (HS && HS[4]) || .66, wT = g.half(112), hy = g.hy; let hairPoly = null;
    c.save(); if (p.flip) c.scale(-1, 1); c.globalAlpha = (1 - (p.grey || 0) * .6) * am;
    if (h && h < 8) {
      const vol = [0, 4, 8, 11, 13, 4, 9, 11][h] * (.5 + (p.hairVol == null ? .5 : p.hairVol)) * vm, rec = (h === 5 ? 15 * rm : 0) + ((p.hairline == null ? .5 : p.hairline) - .5) * 22, sw = h === 2 ? 5 : 0;
      const line0 = spline([[-wT + .5, h === 7 ? 150 : 124], [-wT + 3, 104], [-wT + 7.5, 90 - rec * .3], [-43 + rec * .5, hy + 73 - rec * .9], [-24, hy + 64 - rec * 1.0], [0, hy + 61 - rec * .35], [24, hy + 63 - rec * 1.0 - sw], [43 - rec * .5, hy + 73 - rec * .9 - sw * .4], [wT - 7.5, 90 - rec * .3], [wT - 3, 104], [wT - .5, h === 7 ? 150 : 124]], 10);
      const sd = vol * .55;
      const top0 = spline([[-wT - .5, h === 7 ? 152 : 125], [-wT - 1.5 - sd * .5, 106], [-wT - 1 - sd, 80], [-51 - sd, hy + 50 - vol * .4], [-31, hy + 26 - vol * .8], [0, hy + 19 - vol], [31, hy + 26 - vol * .8], [51 + sd, hy + 50 - vol * .4], [wT + 1 + sd, 80], [wT + 1.5 + sd * .5, 106], [wT + .5, h === 7 ? 152 : 125]], 10);
      const at = (u, v) => { const f = clamp(u, 0, 1) * (line0.length - 1), i = Math.min(line0.length - 2, f | 0), t = f - i; const a = [lerp(line0[i][0], line0[i + 1][0], t), lerp(line0[i][1], line0[i + 1][1], t)], b = [lerp(top0[i][0], top0[i + 1][0], t), lerp(top0[i][1], top0[i + 1][1], t)]; return [lerp(a[0], b[0], v), lerp(a[1], b[1], v)]; };
      hairPoly = line0.concat(top0.slice().reverse());
      c.save(); poly(hairPoly); c.closePath(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = `rgba(0,0,0,${sketch ? (h === 1 ? .42 : .5) : .66})`; c.fill(); c.restore();
      const strand = (pts, w, a) => { c.strokeStyle = `rgba(0,0,0,${a})`; c.lineWidth = w; poly(pts); c.stroke(); };
      const path = (u, v, du, dv, cv, n = 7) => { const o = []; for (let k = 0; k <= n; k++) { const t = k / n; o.push(at(u + du * t, clamp(v + dv * t + cv * Math.sin(Math.PI * t), -.12, 1.06))); } return o; };
      const count = [0, 2300, 780, 1300, 900, 1500, 1100, 800][h], part = partAt;
      for (let k = 0; k < count; k++) {
        const u = R(), v = R(), sideFade = Math.min(u, 1 - u), a = .3 + R() * .5, w = .45 + R() * .5; let pts;
        const sg = u < .5 ? -1 : 1;
        if (h === 1 || h === 5) { const q0 = at(u, v), ang = (sg > 0 ? .5 : Math.PI - .5) + (R() - .5) * .45 + sg * (.5 - sideFade) * .9; hairStroke(q0[0], q0[1], ang, sideFade < .2 ? 3 + R() * 2 : 4.5 + R() * 3.5, .35 * sg, w, a); continue; }
        if (sideFade < .2 && h !== 7) { const q0 = at(u, v); hairStroke(q0[0], q0[1], Math.PI / 2 + sg * -.12 + (R() - .5) * .3, 5 + R() * 5, sg * .2, w, a); continue; }
        if (h === 2) pts = u > part ? path(part + R() * .02, .15 + v * .85, (u - part) * 1.25 + .05, -.25 * v, .12) : path(part - R() * .02, .05 + v * .95, -(part - u) * .95 - .04, -.18 * v - .04, .16);
        else if (h === 3) pts = path(u, -.02 + v * .8, (u - .5) * -.12, .3 + R() * .6, 0);
        else if (h === 6) { const v0 = 1 - v * .75, uu = .5 + (u - .5) * (1.25 - .55 * v0); pts = path(uu, v0, (uu - .5) * .5 * v0, -v0 - R() * .13, 0); }
        else if (h === 7) pts = path(.5 + (R() - .5) * .02, .02 + v * .96, sg * (.18 + R() * .34), -.05, .06, 12);
        else { const q0 = at(u, v), r0 = 1.8 + R() * 3.4, a0 = R() * 6.3; pts = []; for (let m = 0; m <= 12; m++) { const t = m / 12; pts.push([q0[0] + Math.cos(a0 + t * 5.2) * r0 * (1 - t * .35), q0[1] + Math.sin(a0 + t * 5.2) * r0 * (1 - t * .35)]); } }
        strand(pts, w, a);
      }
      if (h === 2 || h === 3 || h > 5) for (let k = 0; k < 520; k++) { const u = R() * .98, v = .8 + R() * .2; strand(path(u, v, .05 * (u < .5 ? -1 : 1), -.04, 0, 5), .5 + R() * .4, .35 + R() * .4); }
      // light catching the hair, upper left
      c.save(); c.globalCompositeOperation = 'destination-out';
      if (h !== 4) for (let k = 0; k < 130; k++) { const u = .24 + R() * .3, v = .42 + R() * .34; const pts = h === 2 || h === 7 ? path(u, v, -.07, -.03, .02) : path(u, v, -.01, .14, 0); c.strokeStyle = `rgba(0,0,0,${.14 + R() * .26})`; c.lineWidth = .7; poly(pts); c.stroke(); }
      else for (let k = 0; k < 90; k++) { const q0 = at(.2 + R() * .45, .3 + R() * .6), a0 = R() * 6; c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = .8; c.beginPath(); c.arc(q0[0], q0[1], 2 + R() * 2.4, a0, a0 + 2); c.stroke(); }
      c.restore();
      // broken outline and flyaways
      for (let k = 0; k < (h === 4 ? 200 : 40); k++) { const u = .05 + R() * .9, q0 = at(u, .93 + R() * .06), q1 = at(u + .01, 1), ang = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]); hairStroke(q0[0], q0[1], h === 4 ? R() * 6 : (u < .5 ? Math.PI - 1.2 + u * 1.8 : -1.1 + u * 1.9) + (R() - .5) * .5, h === 4 ? 2 + R() * 2.4 : .6 + R() * 1.1, u < .5 ? 1 : -1, .45, .3 + R() * .3); }
      for (let k = 0; k < 230; k++) { const u = .16 + R() * .68, q0 = at(u, .02); hairStroke(q0[0], q0[1], h === 6 ? Math.PI / 2 : -Math.PI / 2 + (u - .5) * 2.2 + (h === 2 ? -.8 : 0), 1.6 + R() * 2, .2, .45, .3 + R() * .25); }
      if (h === 7) [-1, 1].forEach((s) => {
        for (let k = 0; k < 1000; k++) {
          const t = R(), y0 = 66 + R() * 84, x0 = s * (g.half(Math.max(y0, 80)) - 1 + t * (y0 < 104 ? 6.5 : 8 + (y0 - 104) * .08)), y1 = Math.min(249, y0 + 60 + R() * 70), x1 = s * (Math.max(g.half(Math.min(y1, 170)) * .9, 44) + t * 26), xm = s * (wT + 3 + t * 17);
          const pts = spline([[x0, y0], [xm, (y0 + y1) / 2], [x1, y1]], 6).filter((a) => a[1] > g.cy - 4 || Math.abs(a[0]) > g.half(a[1]) - 2 - t * 2); if (pts.length > 2) strand(pts, .5 + R() * .4, .3 + R() * .45);
        }
      });
    } else {
      const sk = []; for (let y = 92; y > g.yTop + 1; y -= 1.5) sk.push([-g.half(y), y]); sk.push([0, g.yTop]); const sk2 = sk.slice(0, -1).reverse().map((a) => [-a[0], a[1]]); line(sk.concat(sk2), .85, .7, 0);
      soft(-14, 40, 1, 1, 0);
    }
    c.restore(); if (p.flip && hairPoly) hairPoly = hairPoly.map((a) => [-a[0], a[1]]);
    if (hs === 9) for (let k = 0; k < 1700; k++) { const s = R() < .5 ? -1 : 1, y = lerp(hy + 70, 136, R()); hairStroke(s * (g.half(y) - R() * 11), y, Math.PI / 2 + s * .2, 3 + R() * 3, 0, .5, .35 + R() * .4); }
    if (hs === 20) {   // a headscarf framing the face
      const outer = [], inner = [], fy = hy + 66;
      for (let y = g.cy + 16; y > g.yTop - 8; y -= 3) outer.push([-(g.half(Math.min(Math.max(y + 8, g.yTop + .5), g.cy - 30)) + 9 + Math.max(0, y - 150) * .12), y]);
      for (let y = g.cy - 2; y > fy; y -= 3) inner.push([-(g.half(y) - 1.5), y]);
      const O = outer.concat([[0, g.yTop - 9.5]]).concat(outer.slice().reverse().map((a) => [-a[0], a[1]]));
      const I = inner.concat(spline([[-g.half(fy) + 2, fy], [0, fy - 6], [g.half(fy) - 2, fy]], 6)).concat(inner.slice().reverse().map((a) => [-a[0], a[1]]));
      hairPoly = O.concat(I.slice().reverse());
      c.save(); poly(hairPoly); c.closePath(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(0,0,0,.12)'; c.fill(); c.restore();
      line(O, 1.1, .85, 0); line(I, 1, .8, 0);
      for (let k = 0; k < 5; k++) [-1, 1].forEach((s) => line(spline([[s * (g.half(120) + 7 - k * 1.5), 100 + k * 9], [s * (g.half(160) + 5), 150 + k * 6], [s * g.half(g.cy - 30) * .7, g.cy + 10]], 6), .5, .28));
    }
    if (h === 8) {   // a round cap (tupi) sitting on the crown
      const yc = hy + 60, w0 = g.half(yc) + 1.5, rim = [], dome = [];
      for (let y = yc; y > g.yTop - 3; y -= 2) dome.push([-(g.half(y) + 1.5), y]);
      const top = dome.concat([[0, g.yTop - 4]]).concat(dome.slice().reverse().map((a) => [-a[0], a[1]]));
      for (let k = 0; k <= 16; k++) { const u = k / 16 * 2 - 1; rim.push([u * w0, yc + 5 * (1 - u * u)]); }
      hairPoly = top.concat(rim.slice().reverse());
      c.save(); poly(hairPoly); c.closePath(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(0,0,0,.07)'; c.fill(); c.restore();
      line(top, 1.1, .85, 0); line(rim, 1, .8, 0); line(rim.map((a) => [a[0] * .98, a[1] - 9]), .6, .4, 0);
      for (let k = -3; k <= 3; k++) line(spline([[k * w0 * .26, yc - 6], [k * w0 * .2, (yc + g.yTop) / 2], [k * 3, g.yTop - 2]], 6), .5, .25);
    }

    // --- marks
    const marks = (p.marks || []).concat(p.mole ? ['moleCheekL'] : [], p.scar ? ['scarCheekR'] : []);
    const MOLES = { moleCheekL: [g.ex + 7, 151], moleCheekR: [-g.ex - 9, 146], moleChin: [6, g.cy - 14], moleNose: [g.nw - 1, g.nb - 9], moleLip: [-g.mw * .55, g.my - g.lf * 2.3], moleBrow: [g.ex + 10, g.by - 9] };
    const SCARS = { scarCheekR: [[-g.ex - 13, 140], [-g.ex - 9.5, 150], [-g.ex - 3, 163]], scarCheekL: [[g.ex + 13, 138], [g.ex + 9, 149], [g.ex + 4, 161]], scarBrow: [[g.ex + 3, g.by - 6], [g.ex + 5, g.by + 1], [g.ex + 6, g.by + 8]],
      scarForehead: [[-14, 72], [-4, 76], [8, 73]], scarChin: [[-9, g.cy - 16], [-3, g.cy - 11], [2, g.cy - 4]], scarLip: [[g.mw * .35, g.my - g.lf * 2.6], [g.mw * .4, g.my - g.lf * 1.3], [g.mw * .42, g.my + 1]] };
    for (const key of marks) {
      if (MOLES[key]) { const [x, y] = MOLES[key]; c.fillStyle = 'rgba(0,0,0,.9)'; c.beginPath(); c.ellipse(x, y, 1.5, 1.35, .3, 0, 7); c.fill(); soft(x + .4, y + .6, 3, 2.7, .4); }
      if (SCARS[key]) { const sc = spline(SCARS[key], 9); line(sc, 1, .8); line(sc.map((q0) => [q0[0] + 1.6, q0[1] - .3]), .5, .4); for (let k = 3; k < sc.length; k += 5) hairStroke(sc[k][0] - 1.8, sc[k][1] + .8, -.45, 3.8, 0, .5, .55); }
    }
    const dots = (n, alpha, size, spread) => { for (let k = 0; k < n; k++) { const x = (R() * 2 - 1) * spread, y = 124 + R() * 46; if (Math.abs(x) < g.half(y) - 5 && !(Math.abs(x) < g.mw + 2 && y > g.my - 8)) { c.fillStyle = `rgba(0,0,0,${alpha * (.5 + R())})`; c.beginPath(); c.arc(x, y, size * (.6 + R() * .8), 0, 7); c.fill(); } } };
    if (marks.includes('pocks')) dots(150, .3, .9, 50);
    if (marks.includes('freckles')) dots(220, .22, .5, 40);
    if (marks.includes('circles')) [-1, 1].forEach((s) => soft(s * g.ex, g.ey + 9, 12, 5, .34));
    if (marks.includes('birthmark')) soft(-g.ex - 8, 152, 9, 7, .3);
    if (marks.includes('noseStud')) { c.fillStyle = 'rgba(0,0,0,.85)'; c.beginPath(); c.arc(g.nw + 1.5, g.nb - 4, 1.1, 0, 7); c.fill(); }
    if (marks.includes('foreheadMark')) { c.fillStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.arc(0, g.by - 5, 2.2, 0, 7); c.fill(); }
    if (marks.includes('prayerMark')) soft(0, g.hy + 78, 5, 4, .38);
    if (marks.includes('cleftChin')) line([[0, g.cy - 13], [.4, g.cy - 8], [0, g.cy - 4]], .8, .6);
    const gk = p.glasses ? 1 : marks.includes('glassesRound') ? 2 : marks.includes('glassesThick') ? 3 : marks.includes('sunglasses') ? 4 : 0;
    if (gk) { [-1, 1].forEach((s) => { c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineWidth = gk === 3 ? 3.4 : 1.9; c.beginPath(); c.roundRect(s * g.ex - 17, g.ey - 11, 34, 26, gk === 2 ? 13 : 9); if (gk === 4) { c.fillStyle = 'rgba(0,0,0,.8)'; c.fill(); } c.stroke(); line([[s * (g.ex + 17), g.ey - 3], [s * (wT + 1), g.ey - 6]], 1.6, .9, 0); }); line(spline([[-g.ex + 17, g.ey - 1], [0, g.ey - 5], [g.ex - 17, g.ey - 1]], 6), 1.6, .95, 0); }

    // --- compose to paper
    const ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H), D = img.data, ln = c.getImageData(0, 0, W, H).data;
    const eyeMask = document.createElement('canvas'); eyeMask.width = W; eyeMask.height = H; const em = eyeMask.getContext('2d', { willReadFrequently: true }); em.setTransform(S, 0, 0, S, ox, oy);
    eyes.forEach((e) => { em.beginPath(); e.up.concat(e.lo).forEach((a, i) => i ? em.lineTo(a[0], a[1]) : em.moveTo(a[0], a[1])); em.fill(); }); const eyeA = em.getImageData(0, 0, W, H).data;
    let eaM = null; if (!sketch) { em.clearRect(ox / -S, oy / -S, W / S, H / S); ears.forEach((e) => { em.beginPath(); e.forEach((a, i) => i ? em.lineTo(a[0], a[1]) : em.moveTo(a[0], a[1])); em.closePath(); em.fill(); }); eaM = em.getImageData(0, 0, W, H).data; }
    let hm = null;
    if (hairPoly) { em.setTransform(1, 0, 0, 1, 0, 0); em.clearRect(0, 0, W, H); em.setTransform(S, 0, 0, S, ox, oy); em.beginPath(); hairPoly.forEach((a, i) => i ? em.lineTo(a[0], a[1]) : em.moveTo(a[0], a[1])); em.fill(); hm = em.getImageData(0, 0, W, H).data; }
    const lk = LOOKS ? warpTexture(g, W, H, S, ox, oy, p) : null;
    // The average man in the data has a moustache. A clean-shaven face should not inherit its shadow.
    const clean = !bd && !ms && p.group !== 'sa_f';
    const so = p.seed * 37;
    for (let y = 0; y < H; y++) {
      const gy = y / q, j = Math.min(gh - 2, gy | 0), fy = gy - j;
      for (let x = 0; x < W; x++) {
        const gx = x / q, i = Math.min(gw - 2, gx | 0), fx = gx - i, k = j * gw + i, o = (y * W + x) * 4;
        let t = lerp(lerp(T[k], T[k + 1], fx), lerp(T[k + gw], T[k + gw + 1], fx), fy);
        let m = lerp(lerp(M[k], M[k + 1], fx), lerp(M[k + gw], M[k + gw + 1], fx), fy);
        const l = ln[o + 3] / 255, eA = eyeA[o + 3] / 255; if (lk && lk[o + 3]) { const a = lk[o + 3] / 255; t = lerp(Math.max(t, .14), lk[o] / 255, a); m = Math.max(m, a);
          if (clean) { const ux = (x - ox) / S, uy = (y - oy) / S, z = smooth(g.nb + 2, g.nb + 6, uy) * (1 - smooth(g.my - g.lf * 1.6, g.my - g.lf * .9, uy)) * (1 - smooth(g.mw + 1, g.mw + 8, Math.abs(ux))); if (z) t = lerp(t, Math.min(t, .17), z * .85); } } else if (lk && m > 0) t = Math.max(t, .14); if (eA) t = lerp(t, .1, eA * (lk ? .6 : 1)); if (hm && hm[o + 3]) t = lerp(t, .1 + t * .3, hm[o + 3] / 255);
        if (eaM && eaM[o + 3] && m < .9) { t = x > ox ? .4 : .24; m = Math.max(m, eaM[o + 3] / 255); }
        const nI = wrap(y + so) * N + wrap(x + so), gr = grain[nI];
        if (sketch) {
          const a = hatchA[nI], b = hatchB[nI], tt = lk ? clamp((t - .07) * 1.3, 0, 1) : clamp((t - .1) * 1.08, 0, 1);
          let ink = smooth(.0, .62, tt * 1.32 - a * .62) * .62 + smooth(.0, .5, tt - .3 - b * .42) * .42 + tt * .1;
          ink = ink * (.72 + gr * .5);
          const li = l * (.8 + gr * .36) * (l < .75 ? .8 + hatchA[wrap(y * 2) * N + wrap(x * 2)] * .3 : 1);
          const v = clamp(1 - (1 - ink) * (1 - clamp(li, 0, 1)), 0, .95);
          D[o] = 38; D[o + 1] = 36; D[o + 2] = 38; D[o + 3] = v * 255;
        } else {
          const tt = clamp((t - .06) * 1.02, 0, 1), v = clamp(1 - (1 - tt * (.82 + gr * .32)) * (1 - l * .94), 0, .97), al = Math.max(clamp(m, 0, 1) * (sketch ? 0 : 1), l);
          if (!colour) { const base = 238 - v * 212; D[o] = base; D[o + 1] = base * .985; D[o + 2] = base * .965; }
          else {
            const s0 = clamp(1 - tt * .92, 0, 1), e1 = eA; let r = lerp(66, 226, Math.pow(s0, .85)), gg = lerp(30, 170, s0), bb = lerp(24, 132, Math.pow(s0, 1.15));
            if (e1) { r = lerp(r, 226, e1); gg = lerp(gg, 216, e1); bb = lerp(bb, 206, e1); }
            const lipz = 0; r = lerp(r, 26 + lipz, l * .95); gg = lerp(gg, 18, l * .95); bb = lerp(bb, 18, l * .95); const n0 = (gr - .5) * 9; D[o] = r + n0; D[o + 1] = gg + n0; D[o + 2] = bb + n0;
          }
          D[o + 3] = al * 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  return { render, HAIR, BEARD, DEF, setAppearance };
})();

export const { render, HAIR, BEARD, DEF, setAppearance } = FaceEngine;
