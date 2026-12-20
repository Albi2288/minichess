// Mini Chess (5x5) – Spiellogik und einfacher Computergegner.
// Regeln: 5x5-Brett, Aufstellung T S L D K, keine Rochade, kein Doppelschritt,
// kein en passant, Bauern werden auf der letzten Reihe zur Dame.
(function (root) {
  'use strict';

  const N = 5;
  const VAL = { p: 100, n: 300, b: 320, r: 500, q: 900, k: 0 };
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ALL = DIAG.concat(ORTH);

  const opponent = (c) => (c === 'w' ? 'b' : 'w');
  const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

  function initialBoard() {
    const b = Array.from({ length: N }, () => Array(N).fill(null));
    const back = ['r', 'n', 'b', 'q', 'k'];
    for (let c = 0; c < N; c++) {
      b[0][c] = 'b' + back[c];
      b[1][c] = 'bp';
      b[N - 1][c] = 'w' + back[c];
      b[N - 2][c] = 'wp';
    }
    return b;
  }

  // Pseudo-legale Züge (König darf noch im Schach stehen)
  function genPseudo(b, color) {
    const moves = [];
    const opp = opponent(color);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const p = b[r][c];
        if (!p || p[0] !== color) continue;
        const t = p[1];
        if (t === 'p') {
          const nr = r + (color === 'w' ? -1 : 1);
          if (nr < 0 || nr >= N) continue;
          if (!b[nr][c]) moves.push({ fr: r, fc: c, tr: nr, tc: c });
          for (const dc of [-1, 1]) {
            const nc = c + dc;
            if (inside(nr, nc) && b[nr][nc] && b[nr][nc][0] === opp) {
              moves.push({ fr: r, fc: c, tr: nr, tc: nc });
            }
          }
        } else if (t === 'n' || t === 'k') {
          const offs = t === 'n' ? KNIGHT : ALL;
          for (const [dr, dc] of offs) {
            const nr = r + dr, nc = c + dc;
            if (!inside(nr, nc)) continue;
            const q = b[nr][nc];
            if (!q || q[0] === opp) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
          }
        } else {
          const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : ALL;
          for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            while (inside(nr, nc)) {
              const q = b[nr][nc];
              if (!q) {
                moves.push({ fr: r, fc: c, tr: nr, tc: nc });
              } else {
                if (q[0] === opp) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
                break;
              }
              nr += dr; nc += dc;
            }
          }
        }
      }
    }
    return moves;
  }

  function applyMove(b, m) {
    const nb = b.map((row) => row.slice());
    let p = nb[m.fr][m.fc];
    nb[m.fr][m.fc] = null;
    if (p[1] === 'p' && (m.tr === 0 || m.tr === N - 1)) p = p[0] + 'q';
    nb[m.tr][m.tc] = p;
    return nb;
  }

  function isPromotion(b, m) {
    const p = b[m.fr][m.fc];
    return p[1] === 'p' && (m.tr === 0 || m.tr === N - 1);
  }

  function inCheck(b, color) {
    let kr = -1, kc = -1;
    for (let r = 0; r < N && kr < 0; r++) {
      for (let c = 0; c < N; c++) {
        if (b[r][c] === color + 'k') { kr = r; kc = c; break; }
      }
    }
    if (kr < 0) return true;
    return genPseudo(b, opponent(color)).some((m) => m.tr === kr && m.tc === kc);
  }

  function legalMoves(b, color) {
    return genPseudo(b, color).filter((m) => !inCheck(applyMove(b, m), color));
  }

  function evaluate(b) {
    // aus Sicht von Weiß
    let s = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const p = b[r][c];
        if (!p) continue;
        const t = p[1];
        let v = VAL[t];
        if (t === 'p') {
          v += (p[0] === 'w' ? (N - 1 - r) : r) * 8;
        } else if (t !== 'k' && t !== 'r') {
          v -= (Math.abs(r - 2) + Math.abs(c - 2)) * 6;
        }
        s += p[0] === 'w' ? v : -v;
      }
    }
    return s;
  }

  function captureValue(b, m) {
    const q = b[m.tr][m.tc];
    return q ? VAL[q[1]] * 10 - VAL[b[m.fr][m.fc][1]] : 0;
  }

  function negamax(b, color, depth, alpha, beta, ply) {
    const ms = legalMoves(b, color);
    if (!ms.length) return inCheck(b, color) ? -100000 + ply : 0;
    if (depth === 0) return (color === 'w' ? 1 : -1) * evaluate(b);
    ms.sort((x, y) => captureValue(b, y) - captureValue(b, x));
    let best = -Infinity;
    for (const m of ms) {
      const score = -negamax(applyMove(b, m), opponent(color), depth - 1, -beta, -alpha, ply + 1);
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: 1 = leicht, 2 = mittel, 3 = schwer
  function chooseMove(b, color, level) {
    const ms = legalMoves(b, color);
    if (!ms.length) return null;
    if (level === 1 && Math.random() < 0.3) {
      return ms[Math.floor(Math.random() * ms.length)];
    }
    const depth = level === 1 ? 1 : level === 2 ? 2 : 4;
    for (let i = ms.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ms[i], ms[j]] = [ms[j], ms[i]];
    }
    ms.sort((x, y) => captureValue(b, y) - captureValue(b, x));
    let best = null, bestScore = -Infinity;
    for (const m of ms) {
      const score = -negamax(applyMove(b, m), opponent(color), depth - 1, -Infinity, Infinity, 1);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  function insufficientMaterial(b) {
    const others = [];
    for (const row of b) for (const p of row) if (p && p[1] !== 'k') others.push(p[1]);
    return others.length === 0 || (others.length === 1 && (others[0] === 'n' || others[0] === 'b'));
  }

  function positionKey(b, turn) {
    return turn + b.map((row) => row.map((p) => p || '--').join('')).join('/');
  }

  const api = {
    N, initialBoard, legalMoves, applyMove, isPromotion, inCheck,
    chooseMove, insufficientMaterial, positionKey, opponent, negamax, evaluate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MiniChess = api;
})(typeof window !== 'undefined' ? window : globalThis);
