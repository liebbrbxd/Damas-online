// Regras das damas (usado pelo servidor e pelo navegador)
(function (root) {
  const init = () => {
    let s = '';
    for (let i = 0; i < 64; i++) {
      const r = i >> 3, c = i & 7;
      s += (r + c) % 2 ? (r < 3 ? 'b' : r > 4 ? 'r' : '.') : '.';
    }
    return s;
  };
  const own = (p, s) => p !== '.' && p.toLowerCase() === s;
  const dirs = p =>
    p === 'R' || p === 'B' ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
    : p === 'r' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];

  function from(b, i, s) {
    const r = i >> 3, c = i & 7, caps = [], steps = [];
    for (const [dr, dc] of dirs(b[i])) {
      const r1 = r + dr, c1 = c + dc;
      if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
      const j = r1 * 8 + c1;
      if (b[j] === '.') steps.push({ from: i, to: j });
      else if (!own(b[j], s)) {
        const r2 = r1 + dr, c2 = c1 + dc;
        if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && b[r2 * 8 + c2] === '.')
          caps.push({ from: i, to: r2 * 8 + c2, cap: j });
      }
    }
    return { caps, steps };
  }
  function legal(b, s, jump) {
    const caps = [], steps = [];
    for (let i = 0; i < 64; i++) {
      if (!own(b[i], s) || (jump >= 0 && i !== jump)) continue;
      const m = from(b, i, s);
      caps.push(...m.caps); steps.push(...m.steps);
    }
    return caps.length ? caps : (jump >= 0 ? [] : steps);
  }
  function apply(b0, m, s) {
    const b = b0.split('');
    let p = b[m.from]; b[m.from] = '.';
    if (m.cap != null) b[m.cap] = '.';
    const row = m.to >> 3; let promo = false;
    if (p === 'r' && row === 0) { p = 'R'; promo = true; }
    if (p === 'b' && row === 7) { p = 'B'; promo = true; }
    b[m.to] = p;
    const nb = b.join('');
    let jump = -1, turn = s === 'r' ? 'b' : 'r';
    if (m.cap != null && !promo && from(nb, m.to, s).caps.length) { jump = m.to; turn = s; }
    const winner = legal(nb, turn, jump).length ? null : s;
    return { board: nb, turn, jump, winner };
  }
  const api = { init, own, legal, apply };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game = api;
})(typeof self !== 'undefined' ? self : globalThis);
