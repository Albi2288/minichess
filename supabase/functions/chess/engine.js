// Schach-Engine für viele Varianten (läuft im Browser und in der Supabase Edge Function).
// Zustand = reines JSON-Objekt. Zeile 0 ist die oberste Reihe (Schwarz), Weiß zieht nach oben.
(function (root) {
  'use strict';

  const OPP = (c) => (c === 'w' ? 'b' : 'w');
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const KING = DIAG.concat(ORTH);
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0, a: 800, c: 850 };
  const POCKET_TYPES = ['q', 'r', 'b', 'n', 'p'];
  const LETTER = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', a: 'A', c: 'Z', p: '' };
  const MATE = 100000;
  const TIMEOUT = { timeout: true };

  /* ------------------------------------------------------------------ Varianten */

  const V = {};
  function def(id, o) {
    V[id] = Object.assign({
      id, w: 8, h: 8, castling: false, dbl: true, promos: ['q', 'r', 'b', 'n'], insuff: false, group: 'Klassisch'
    }, o);
  }
  const STD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

  def('standard', {
    name: 'Standard-Schach', fen: STD, castling: true, insuff: true,
    desc: 'Das klassische Schach auf 8×8 Feldern mit Rochade, en passant und Umwandlung.'
  });
  def('chess960', {
    name: 'Chess960 (Fischer Random)', random960: true, castling: true, insuff: true,
    desc: 'Die Figuren der Grundreihe stehen bei jedem Spiel zufällig (Läufer auf verschiedenfarbigen Feldern, König zwischen den Türmen). Sonst gelten die normalen Regeln, die Rochade ebenfalls – mit angepasster Endstellung.'
  });
  def('mini5', {
    name: 'Mini Chess 5×5', group: 'Andere Bretter', w: 5, h: 5, fen: 'rnbqk/ppppp/5/PPPPP/RNBQK', dbl: false, promos: ['q'], insuff: true,
    desc: 'Schach auf 5×5 Feldern ohne Rochade und ohne Doppelschritt. Bauern werden zur Dame.'
  });
  def('losalamos', {
    name: 'Los-Alamos-Schach 6×6', group: 'Andere Bretter', w: 6, h: 6, fen: 'rnqknr/pppppp/6/6/PPPPPP/RNQKNR', dbl: false, promos: ['q', 'r', 'n'], insuff: true,
    desc: 'Historische 6×6-Variante von 1956 (erstes Schachprogramm der Welt) ohne Läufer. Kein Doppelschritt, keine Rochade; Umwandlung in Dame, Turm oder Springer.'
  });
  def('capablanca', {
    name: 'Capablanca-Schach 10×8', group: 'Andere Bretter', w: 10, h: 8,
    fen: 'rnabqkbcnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNABQKBCNR', castling: true, promos: ['q', 'r', 'b', 'n', 'a', 'c'],
    desc: '10×8-Brett mit zwei Zusatzfiguren: Erzbischof (A, zieht wie Läufer + Springer) und Kanzler (Z, zieht wie Turm + Springer).'
  });
  def('koth', {
    name: 'King of the Hill', group: 'Neue Siegbedingungen', fen: STD, castling: true, koth: true, insuff: true,
    desc: 'Wer seinen König zuerst auf eines der vier Mittelfelder (d4, e4, d5, e5) bringt, gewinnt sofort. Schachmatt gilt weiterhin.'
  });
  def('threecheck', {
    name: 'Drei Schachs (Three-check)', group: 'Neue Siegbedingungen', fen: STD, castling: true, threecheck: true, insuff: true,
    desc: 'Wer dem Gegner zum dritten Mal Schach bietet, gewinnt. Schachmatt gilt weiterhin.'
  });
  def('racing', {
    name: 'Racing Kings', group: 'Neue Siegbedingungen', fen: '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ', dbl: false, racing: true,
    desc: 'Schach ist verboten (für beide Seiten)! Wer seinen König zuerst auf die oberste Reihe bringt, gewinnt. Erreicht Weiß sie zuerst, darf Schwarz noch nachziehen – kommt er auch an, ist es Remis.'
  });
  def('atomic', {
    name: 'Atomschach', group: 'Verrückte Regeln', fen: STD, castling: true, atomic: true,
    desc: 'Jedes Schlagen löst eine Explosion aus: Die schlagende und die geschlagene Figur sowie alle Figuren außer Bauern auf den 8 Nachbarfeldern verschwinden. Wer den gegnerischen König explodieren lässt, gewinnt. Könige dürfen nicht schlagen; stehen sich die Könige gegenüber, gibt es kein Schach.'
  });
  def('antichess', {
    name: 'Schlagzwang-Schach (Antichess)', group: 'Verrückte Regeln', fen: STD, antichess: true, promos: ['q', 'r', 'b', 'n', 'k'],
    desc: 'Schlagen ist Pflicht! Wer zuerst alle seine Figuren verliert oder nicht mehr ziehen kann, gewinnt. Der König ist eine gewöhnliche Figur (kein Schach, keine Rochade), Bauern dürfen auch zum König werden.'
  });
  def('horde', {
    name: 'Horde', group: 'Verrückte Regeln', fen: 'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP', horde: true,
    desc: 'Weiß hat 36 Bauern und keinen König, Schwarz die normale Armee. Weiß gewinnt durch Schachmatt, Schwarz indem er alle weißen Figuren schlägt.'
  });
  def('crazyhouse', {
    name: 'Crazyhouse', group: 'Verrückte Regeln', fen: STD, castling: true, pockets: true,
    desc: 'Geschlagene Figuren wandern in deine Tasche und dürfen später statt eines Zuges auf ein freies Feld gesetzt werden (Bauern nicht auf die erste/letzte Reihe). Umgewandelte Bauern werden beim Schlagen wieder zu Bauern.'
  });
  def('cylinder', {
    name: 'Zylinderschach', group: 'Verrückte Regeln', fen: STD, wrap: true, insuff: true,
    desc: 'Das Brett ist seitlich zusammengeklebt: Figuren dürfen über den linken oder rechten Rand ziehen und erscheinen auf der anderen Seite. Keine Rochade.'
  });

  /* ------------------------------------------------------------------ Aufbau */

  function parseBoard(fen, w, h) {
    const rows = fen.split('/');
    if (rows.length !== h) throw new Error('FEN: falsche Reihenzahl');
    return rows.map((row) => {
      const out = [];
      let num = '';
      for (const ch of row + ' ') {
        if (ch >= '0' && ch <= '9') { num += ch; continue; }
        if (num) { for (let i = 0; i < parseInt(num, 10); i++) out.push(null); num = ''; }
        if (ch === ' ') continue;
        out.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase());
      }
      if (out.length !== w) throw new Error('FEN: falsche Spaltenzahl');
      return out;
    });
  }

  function fen960(rng) {
    const r = Array(8).fill(null);
    const pick = (arr) => arr.splice(Math.floor(rng() * arr.length), 1)[0];
    r[pick([0, 2, 4, 6])] = 'b';
    r[pick([1, 3, 5, 7])] = 'b';
    const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => !r[i]);
    r[pick(free)] = 'q';
    r[pick(free)] = 'n';
    r[pick(free)] = 'n';
    const rest = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => !r[i]);
    r[rest[0]] = 'r'; r[rest[1]] = 'k'; r[rest[2]] = 'r';
    const back = r.join('');
    return back + '/pppppppp/8/8/8/8/PPPPPPPP/' + back.toUpperCase();
  }

  function homeRow(Vr, color) { return color === 'w' ? Vr.h - 1 : 0; }

  function outerRook(S, color, side) {
    const Vr = V[S.v];
    const row = S.board[homeRow(Vr, color)];
    const kc = row.indexOf(color + 'k');
    if (kc < 0) return -1;
    if (side === 0) { for (let i = Vr.w - 1; i > kc; i--) if (row[i] === color + 'r') return i; }
    else { for (let i = 0; i < kc; i++) if (row[i] === color + 'r') return i; }
    return -1;
  }

  function emptyPockets() {
    const p = {};
    for (const t of POCKET_TYPES) p[t] = 0;
    return p;
  }

  function fromFen(vid, fen) {
    const Vr = V[vid];
    const parts = fen.trim().split(/\s+/);
    const S = {
      v: vid, board: parseBoard(parts[0], Vr.w, Vr.h), turn: parts[1] === 'b' ? 'b' : 'w',
      castle: { w: [-1, -1], b: [-1, -1] }, kcol: -1, ep: null, half: parseInt(parts[4] || '0', 10) || 0,
      checks: { w: 0, b: 0 }, pockets: { w: emptyPockets(), b: emptyPockets() }, promoted: [],
      moves: [], seen: {}, last: null, over: null
    };
    for (const c of ['w', 'b']) {
      const kc = S.board[homeRow(Vr, c)].indexOf(c + 'k');
      if (kc >= 0 && S.kcol < 0) S.kcol = kc;
    }
    if (Vr.castling) {
      const cp = parts[2];
      if (cp === undefined) {
        for (const c of ['w', 'b']) S.castle[c] = [outerRook(S, c, 0), outerRook(S, c, 1)];
      } else if (cp !== '-') {
        for (const ch of cp) {
          const color = ch === ch.toUpperCase() ? 'w' : 'b';
          const lower = ch.toLowerCase();
          const kc = S.board[homeRow(Vr, color)].indexOf(color + 'k');
          if (kc < 0) continue;
          S.kcol = kc;
          if (lower === 'k') S.castle[color][0] = outerRook(S, color, 0);
          else if (lower === 'q') S.castle[color][1] = outerRook(S, color, 1);
          else {
            const col = lower.charCodeAt(0) - 97;
            S.castle[color][col > kc ? 0 : 1] = col;
          }
        }
      }
    }
    if (parts[3] && parts[3] !== '-') {
      S.ep = [Vr.h - parseInt(parts[3].slice(1), 10), parts[3].charCodeAt(0) - 97];
    }
    S.seen[posKey(S)] = 1;
    return S;
  }

  function newGame(vid, rng) {
    const Vr = V[vid];
    if (!Vr) throw new Error('Unbekannte Variante');
    return fromFen(vid, Vr.random960 ? fen960(rng || Math.random) : Vr.fen);
  }

  // Ergänzt fehlende Felder (z. B. bei älteren Datenbankzeilen).
  function normalize(S) {
    S.v = S.v || 'mini5';
    const Vr = V[S.v];
    if (!S.castle) S.castle = { w: [-1, -1], b: [-1, -1] };
    if (S.kcol === undefined) S.kcol = -1;
    if (S.ep === undefined) S.ep = null;
    if (S.half === undefined) S.half = 0;
    if (!S.checks) S.checks = { w: 0, b: 0 };
    if (!S.pockets) S.pockets = { w: emptyPockets(), b: emptyPockets() };
    if (!S.promoted) S.promoted = [];
    if (!S.moves) S.moves = [];
    if (!S.seen) S.seen = {};
    if (S.last === undefined) S.last = null;
    if (S.over === undefined) S.over = null;
    if (!Vr) throw new Error('Unbekannte Variante');
    return S;
  }

  function posKey(S) {
    const Vr = V[S.v];
    let s = S.turn + '|';
    for (const row of S.board) s += row.map((p) => p || '-').join(',') + '/';
    s += '|' + S.castle.w + '|' + S.castle.b + '|' + (S.ep ? S.ep.join(',') : '');
    if (Vr.pockets) {
      // feste Reihenfolge: die Datenbank (jsonb) sortiert JSON-Schlüssel um
      s += '|' + POCKET_TYPES.map((t) => S.pockets.w[t] || 0).join('') + '/' + POCKET_TYPES.map((t) => S.pockets.b[t] || 0).join('');
    }
    if (Vr.threecheck) s += '|' + S.checks.w + S.checks.b;
    return s;
  }

  /* ------------------------------------------------------------------ Hilfen */

  function kingPos(S, color) {
    const B = S.board, t = color + 'k';
    for (let r = 0; r < B.length; r++) {
      const row = B[r];
      for (let c = 0; c < row.length; c++) if (row[c] === t) return [r, c];
    }
    return null;
  }

  function hasPieces(S, color) {
    for (const row of S.board) for (const p of row) if (p && p[0] === color) return true;
    return false;
  }

  function isCapture(S, m) {
    return !!(m.ep || (!m.drop && !m.castle && S.board[m.tr][m.tc]));
  }

  function sameMove(a, b) {
    return a.fr === b.fr && a.fc === b.fc && a.tr === b.tr && a.tc === b.tc &&
      (a.promo || null) === (b.promo || null) && (a.drop || null) === (b.drop || null) &&
      (a.castle || null) === (b.castle || null);
  }

  function sqName(Vr, r, c) { return String.fromCharCode(97 + c) + (Vr.h - r); }

  /* ------------------------------------------------------------------ Angriffe, Schach */

  function attacked(S, r, c, by) {
    const Vr = V[S.v], B = S.board, w = Vr.w, h = Vr.h;
    const col = Vr.wrap ? (x) => ((x % w) + w) % w : (x) => x;
    const pr = by === 'w' ? r + 1 : r - 1;
    if (pr >= 0 && pr < h) {
      for (let k = -1; k <= 1; k += 2) {
        const cc = col(c + k);
        if (cc >= 0 && cc < w && B[pr][cc] === by + 'p') return true;
      }
    }
    for (const [dr, dc] of KNIGHT) {
      const rr = r + dr;
      if (rr < 0 || rr >= h) continue;
      const cc = col(c + dc);
      if (cc < 0 || cc >= w) continue;
      const p = B[rr][cc];
      if (p && p[0] === by && (p[1] === 'n' || p[1] === 'a' || p[1] === 'c')) return true;
    }
    if (!Vr.atomic) {
      for (const [dr, dc] of KING) {
        const rr = r + dr;
        if (rr < 0 || rr >= h) continue;
        const cc = col(c + dc);
        if (cc < 0 || cc >= w) continue;
        if (B[rr][cc] === by + 'k') return true;
      }
    }
    for (const [dr, dc] of ORTH) {
      let rr = r + dr, cc = col(c + dc);
      while (rr >= 0 && rr < h && cc >= 0 && cc < w) {
        if (rr === r && cc === c) break;
        const p = B[rr][cc];
        if (p) { if (p[0] === by && (p[1] === 'r' || p[1] === 'q' || p[1] === 'c')) return true; break; }
        rr += dr; cc = col(cc + dc);
      }
    }
    for (const [dr, dc] of DIAG) {
      let rr = r + dr, cc = col(c + dc);
      while (rr >= 0 && rr < h && cc >= 0 && cc < w) {
        if (rr === r && cc === c) break;
        const p = B[rr][cc];
        if (p) { if (p[0] === by && (p[1] === 'b' || p[1] === 'q' || p[1] === 'a')) return true; break; }
        rr += dr; cc = col(cc + dc);
      }
    }
    return false;
  }

  function inCheck(S, color) {
    const Vr = V[S.v];
    if (Vr.antichess) return false;
    if (Vr.horde && color === 'w') return false;
    const kp = kingPos(S, color);
    if (!kp) return false;
    if (Vr.atomic) {
      const ek = kingPos(S, OPP(color));
      if (ek && Math.abs(ek[0] - kp[0]) <= 1 && Math.abs(ek[1] - kp[1]) <= 1) return false;
    }
    return attacked(S, kp[0], kp[1], OPP(color));
  }

  /* ------------------------------------------------------------------ Zuggenerator */

  function pushPawn(out, Vr, fr, fc, tr, tc, promo, extra) {
    if (promo) {
      for (const t of Vr.promos) out.push({ fr, fc, tr, tc, promo: t });
    } else {
      const m = { fr, fc, tr, tc };
      if (extra) Object.assign(m, extra);
      out.push(m);
    }
  }

  function pseudo(S) {
    const Vr = V[S.v], B = S.board, w = Vr.w, h = Vr.h, me = S.turn, opp = OPP(me);
    const col = Vr.wrap ? (x) => ((x % w) + w) % w : (x) => x;
    const out = [];
    const dir = me === 'w' ? -1 : 1;
    const promoRow = me === 'w' ? 0 : h - 1;
    const startRow = me === 'w' ? h - 2 : 1;

    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const p = B[r][c];
        if (!p || p[0] !== me) continue;
        const t = p[1];

        if (t === 'p') {
          const nr = r + dir;
          if (nr < 0 || nr >= h) continue;
          if (!B[nr][c]) {
            pushPawn(out, Vr, r, c, nr, c, nr === promoRow);
            if (Vr.dbl && (r === startRow || (Vr.horde && me === 'w' && r === h - 1))) {
              const r2 = r + 2 * dir;
              if (r2 >= 0 && r2 < h && !B[r2][c]) out.push({ fr: r, fc: c, tr: r2, tc: c, dbl: r === startRow });
            }
          }
          for (let k = -1; k <= 1; k += 2) {
            const cc = col(c + k);
            if (cc < 0 || cc >= w) continue;
            const q = B[nr][cc];
            if (q && q[0] === opp) pushPawn(out, Vr, r, c, nr, cc, nr === promoRow);
            else if (!q && S.ep && S.ep[0] === nr && S.ep[1] === cc) out.push({ fr: r, fc: c, tr: nr, tc: cc, ep: true });
          }
          continue;
        }

        if (t === 'n' || t === 'k' || t === 'a' || t === 'c') {
          const steps = t === 'k' ? KING : KNIGHT;
          if (t === 'n' || t === 'k' || t === 'a' || t === 'c') {
            for (const [dr, dc] of steps) {
              const rr = r + dr;
              if (rr < 0 || rr >= h) continue;
              const cc = col(c + dc);
              if (cc < 0 || cc >= w) continue;
              const q = B[rr][cc];
              if (q && q[0] === me) continue;
              if (q && Vr.atomic && t === 'k') continue;
              out.push({ fr: r, fc: c, tr: rr, tc: cc });
            }
          }
          if (t === 'n' || t === 'k') continue;
        }

        const dirs = (t === 'b' || t === 'a') ? DIAG : (t === 'r' || t === 'c') ? ORTH : KING;
        for (const [dr, dc] of dirs) {
          let rr = r + dr, cc = col(c + dc);
          while (rr >= 0 && rr < h && cc >= 0 && cc < w) {
            if (rr === r && cc === c) break;
            const q = B[rr][cc];
            if (!q) out.push({ fr: r, fc: c, tr: rr, tc: cc });
            else { if (q[0] === opp) out.push({ fr: r, fc: c, tr: rr, tc: cc }); break; }
            rr += dr; cc = col(cc + dc);
          }
        }
      }
    }

    // Rochade (auch Chess960)
    if (Vr.castling && !Vr.wrap) {
      const home = homeRow(Vr, me);
      const row = B[home];
      const kc = S.kcol;
      if (kc >= 0 && row[kc] === me + 'k') {
        for (let side = 0; side < 2; side++) {
          const rc = S.castle[me][side];
          if (rc < 0 || row[rc] !== me + 'r') continue;
          const kd = side === 0 ? w - 2 : 2;
          const rd = side === 0 ? w - 3 : 3;
          const lo = Math.min(kc, rc, kd, rd), hi = Math.max(kc, rc, kd, rd);
          let ok = true;
          for (let x = lo; x <= hi; x++) if (x !== kc && x !== rc && row[x]) { ok = false; break; }
          if (!ok) continue;
          const a = Math.min(kc, kd), b = Math.max(kc, kd);
          for (let x = a; x <= b; x++) if (attacked(S, home, x, opp)) { ok = false; break; }
          if (!ok) continue;
          out.push({ fr: home, fc: kc, tr: home, tc: kd, castle: side === 0 ? 'k' : 'q', rc, rd });
        }
      }
    }

    // Einsetzen (Crazyhouse)
    if (Vr.pockets) {
      const pk = S.pockets[me];
      for (const t of POCKET_TYPES) {
        if (!(pk[t] > 0)) continue;
        for (let r = 0; r < h; r++) {
          if (t === 'p' && (r === 0 || r === h - 1)) continue;
          for (let c = 0; c < w; c++) if (!B[r][c]) out.push({ fr: -1, fc: -1, tr: r, tc: c, drop: t });
        }
      }
    }
    return out;
  }

  function applyMove(S, m) {
    const Vr = V[S.v], me = S.turn, opp = OPP(me), h = Vr.h;
    const B = S.board.map((row) => row.slice());
    const N = {
      v: S.v, board: B, turn: opp,
      castle: { w: S.castle.w.slice(), b: S.castle.b.slice() }, kcol: S.kcol,
      ep: null, half: S.half + 1, checks: { w: S.checks.w, b: S.checks.b },
      pockets: S.pockets, promoted: S.promoted
    };
    if (Vr.pockets) {
      N.pockets = { w: Object.assign({}, S.pockets.w), b: Object.assign({}, S.pockets.b) };
      N.promoted = S.promoted.slice();
    }
    const home = { w: h - 1, b: 0 };

    if (m.drop) {
      B[m.tr][m.tc] = me + m.drop;
      N.pockets[me][m.drop]--;
      if (m.drop === 'p') N.half = 0;
    } else if (m.castle) {
      const row = B[m.fr];
      const k = row[m.fc], rk = row[m.rc];
      row[m.fc] = null; row[m.rc] = null;
      row[m.tc] = k; row[m.rd] = rk;
      N.castle[me] = [-1, -1];
    } else {
      const piece = B[m.fr][m.fc];
      let captured = B[m.tr][m.tc];
      let capSq = captured ? [m.tr, m.tc] : null;
      if (m.ep) { captured = B[m.fr][m.tc]; capSq = [m.fr, m.tc]; B[m.fr][m.tc] = null; }
      B[m.fr][m.fc] = null;
      B[m.tr][m.tc] = m.promo ? me + m.promo : piece;
      if (captured || piece[1] === 'p') N.half = 0;
      if (piece[1] === 'p' && m.dbl) N.ep = [(m.fr + m.tr) / 2, m.fc];

      if (Vr.pockets) {
        const prom = N.promoted;
        if (captured) {
          const key = capSq[0] + ',' + capSq[1];
          const i = prom.indexOf(key);
          const type = i >= 0 ? 'p' : captured[1];
          if (i >= 0) prom.splice(i, 1);
          N.pockets[me][type] = (N.pockets[me][type] || 0) + 1;
        }
        const fk = m.fr + ',' + m.fc;
        const fi = prom.indexOf(fk);
        if (fi >= 0) { prom.splice(fi, 1); prom.push(m.tr + ',' + m.tc); }
        else if (m.promo) prom.push(m.tr + ',' + m.tc);
      }

      if (Vr.atomic && captured) {
        B[m.tr][m.tc] = null;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const rr = m.tr + dr, cc = m.tc + dc;
            if (rr < 0 || rr >= h || cc < 0 || cc >= Vr.w) continue;
            const q = B[rr][cc];
            if (q && q[1] !== 'p') B[rr][cc] = null;
          }
        }
      }

      if (piece[1] === 'k') N.castle[me] = [-1, -1];
      if (piece[1] === 'r' && m.fr === home[me]) {
        const cs = N.castle[me];
        if (m.fc === cs[0]) cs[0] = -1; else if (m.fc === cs[1]) cs[1] = -1;
      }
      if (captured && m.tr === home[opp]) {
        const cs = N.castle[opp];
        if (m.tc === cs[0]) cs[0] = -1; else if (m.tc === cs[1]) cs[1] = -1;
      }
    }

    if (Vr.castling && (Vr.atomic || m.castle)) {
      for (const c of ['w', 'b']) {
        const cs = N.castle[c], row = B[home[c]];
        for (let i = 0; i < 2; i++) if (cs[i] >= 0 && row[cs[i]] !== c + 'r') cs[i] = -1;
        if ((cs[0] >= 0 || cs[1] >= 0) && row[N.kcol] !== c + 'k') { cs[0] = -1; cs[1] = -1; }
      }
    }

    if (Vr.threecheck && inCheck(N, opp)) N.checks[me]++;
    return N;
  }

  function legalAfter(N, me) {
    const Vr = V[N.v];
    if (Vr.atomic) {
      if (!kingPos(N, me)) return false;
      if (!kingPos(N, OPP(me))) return true;
      return !inCheck(N, me);
    }
    if (Vr.racing) return !inCheck(N, me) && !inCheck(N, OPP(me));
    return !inCheck(N, me);
  }

  function legalMoves(S) {
    const Vr = V[S.v], me = S.turn;
    const pm = pseudo(S);
    if (Vr.antichess) {
      const caps = pm.filter((m) => isCapture(S, m));
      return caps.length ? caps : pm;
    }
    const out = [];
    for (const m of pm) if (legalAfter(applyMove(S, m), me)) out.push(m);
    return out;
  }

  /* ------------------------------------------------------------------ Spielende */

  const win = (winner, title, en, kind) => ({ kind: kind || 'win', winner, title, en });
  const draw = (title, en, why) => ({ kind: 'draw', winner: null, title, en, why });

  function endCheck(S, legal) {
    const Vr = V[S.v], me = S.turn, last = OPP(me);
    if (Vr.atomic) {
      if (!kingPos(S, me)) return win(last, 'König explodiert', 'King exploded');
      if (!kingPos(S, last)) return win(me, 'König explodiert', 'King exploded');
    }
    if (Vr.koth) {
      const kp = kingPos(S, last);
      if (kp && (kp[0] === Vr.h / 2 - 1 || kp[0] === Vr.h / 2) && (kp[1] === Vr.w / 2 - 1 || kp[1] === Vr.w / 2)) {
        return win(last, 'König im Zentrum', 'King of the Hill');
      }
    }
    if (Vr.threecheck && S.checks[last] >= 3) return win(last, 'Drittes Schach', 'Three checks');
    if (Vr.racing) {
      const wk = kingPos(S, 'w'), bk = kingPos(S, 'b');
      const wg = !!wk && wk[0] === 0, bg = !!bk && bk[0] === 0;
      if (me === 'w') {
        if (wg && bg) return draw('Remis', 'Draw', 'beide Könige im Ziel');
        if (bg) return win('b', 'Ziel erreicht', 'King reached the goal');
        if (wg) return win('w', 'Ziel erreicht', 'King reached the goal');
      } else if (wg && !legal.length) {
        return win('w', 'Ziel erreicht', 'King reached the goal');
      }
    }
    if (Vr.antichess) {
      if (!hasPieces(S, me)) return win(me, 'Alle Figuren verloren', 'No pieces left');
      if (!hasPieces(S, last)) return win(last, 'Alle Figuren verloren', 'No pieces left');
      if (!legal.length) return win(me, 'Patt = Sieg', 'Stalemate wins');
      return null;
    }
    if (Vr.horde && !hasPieces(S, 'w')) return win('b', 'Horde vernichtet', 'Horde destroyed');
    if (!legal.length) {
      if (inCheck(S, me)) return win(last, 'Schachmatt', 'Checkmate', 'mate');
      return { kind: 'stalemate', winner: null, title: 'Patt', en: 'Stalemate' };
    }
    return null;
  }

  function insufficient(S) {
    if (!V[S.v].insuff) return false;
    const rest = [];
    for (const row of S.board) for (const p of row) if (p && p[1] !== 'k') rest.push(p[1]);
    return rest.length === 0 || (rest.length === 1 && (rest[0] === 'n' || rest[0] === 'b'));
  }

  function notation(S, m) {
    const Vr = V[S.v];
    if (m.drop) return (LETTER[m.drop] || 'B') + '@' + sqName(Vr, m.tr, m.tc);
    if (m.castle) return m.castle === 'k' ? 'O-O' : 'O-O-O';
    const p = S.board[m.fr][m.fc];
    return LETTER[p[1]] + sqName(Vr, m.fr, m.fc) + (isCapture(S, m) ? 'x' : '–') + sqName(Vr, m.tr, m.tc) +
      (m.promo ? '=' + LETTER[m.promo] : '');
  }

  // Führt einen (legalen) Zug aus und liefert den vollständigen neuen Zustand mit Ergebnis.
  function play(S, m) {
    const text = notation(S, m);
    const N = applyMove(S, m);
    const legal = legalMoves(N);
    N.last = { fr: m.fr, fc: m.fc, tr: m.tr, tc: m.tc, drop: m.drop || null };
    N.seen = Object.assign({}, S.seen);
    const key = posKey(N);
    N.seen[key] = (N.seen[key] || 0) + 1;
    let over = endCheck(N, legal);
    if (!over) {
      if (N.seen[key] >= 3) over = draw('Remis', 'Draw', 'dreifache Stellungswiederholung');
      else if (N.half >= 100) over = draw('Remis', 'Draw', '50-Züge-Regel');
      else if (insufficient(N)) over = draw('Remis', 'Draw', 'zu wenig Material');
    }
    N.over = over;
    const suffix = over && over.kind === 'mate' ? '#' : (inCheck(N, N.turn) ? '+' : '');
    N.moves = S.moves.concat(text + suffix);
    return N;
  }

  /* ------------------------------------------------------------------ Computergegner */

  function evalWhite(S) {
    const Vr = V[S.v], B = S.board, h = Vr.h, w = Vr.w;
    const cr = (h - 1) / 2, cc = (w - 1) / 2;
    let sc = 0;
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const p = B[r][c];
        if (!p) continue;
        const sign = p[0] === 'w' ? 1 : -1, t = p[1];
        const adv = sign === 1 ? h - 1 - r : r;
        let v = Vr.antichess ? 100 : VAL[t];
        if (t === 'p' && !Vr.antichess) v += adv * 8;
        else if (t === 'n' || t === 'b' || t === 'a') v -= (Math.abs(r - cr) + Math.abs(c - cc)) * 6;
        if (t === 'k') {
          if (Vr.racing) v += adv * 140;
          else if (Vr.koth) v += 14 * (6 - Math.max(Math.abs(r - cr), Math.abs(c - cc)) * 2);
        }
        sc += sign * v;
      }
    }
    if (Vr.pockets) {
      for (const t of POCKET_TYPES) sc += ((S.pockets.w[t] || 0) - (S.pockets.b[t] || 0)) * VAL[t] * 0.8;
    }
    if (Vr.threecheck) sc += (S.checks.w - S.checks.b) * 130;
    return Vr.antichess ? -sc : sc;
  }

  function orderScore(S, m) {
    if (m.drop) return 5;
    let s = 0;
    const cap = m.ep ? 'p' : (!m.castle && S.board[m.tr][m.tc] ? S.board[m.tr][m.tc][1] : null);
    if (cap) s += 10 * (VAL[cap] || 100) - (VAL[S.board[m.fr][m.fc][1]] || 0) / 10;
    if (m.promo) s += 800;
    return s;
  }

  function search(S, depth, alpha, beta, ply, ctx) {
    if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) throw TIMEOUT;
    const legal = legalMoves(S);
    const end = endCheck(S, legal);
    if (end) return end.winner ? (end.winner === S.turn ? MATE - ply : -MATE + ply) : 0;
    if (depth === 0) return (S.turn === 'w' ? 1 : -1) * evalWhite(S);
    legal.sort((a, b) => orderScore(S, b) - orderScore(S, a));
    let best = -Infinity;
    for (const m of legal) {
      const sc = -search(applyMove(S, m), depth - 1, -beta, -alpha, ply + 1, ctx);
      if (sc > best) best = sc;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  // level: 1 = leicht, 2 = mittel, 3 = schwer
  function chooseMove(S, level) {
    const legal = legalMoves(S);
    if (!legal.length) return null;
    if (legal.length === 1) return legal[0];
    if (level === 1 && Math.random() < 0.25) return legal[Math.floor(Math.random() * legal.length)];
    const cfg = level === 1 ? { d: 1, ms: 400 } : level === 2 ? { d: 3, ms: 900 } : { d: 6, ms: 1800 };
    for (let i = legal.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [legal[i], legal[j]] = [legal[j], legal[i]];
    }
    let ordered = legal.sort((a, b) => orderScore(S, b) - orderScore(S, a));
    let best = ordered[0];
    const ctx = { nodes: 0, deadline: Date.now() + cfg.ms };
    for (let d = 1; d <= cfg.d; d++) {
      let bestScore = -Infinity, bm = null, alpha = -Infinity;
      try {
        for (const m of ordered) {
          let sc = -search(applyMove(S, m), d - 1, -Infinity, -alpha, 1, ctx);
          if (level === 1) sc += (Math.random() - 0.5) * 90;
          if (sc > bestScore) { bestScore = sc; bm = m; }
          if (sc > alpha) alpha = sc;
        }
      } catch (e) {
        if (e !== TIMEOUT) throw e;
        break;
      }
      best = bm;
      ordered = [bm].concat(ordered.filter((x) => x !== bm));
      if (Math.abs(bestScore) > MATE - 100) break;
    }
    return best;
  }

  function perft(S, depth) {
    const ms = legalMoves(S);
    if (depth === 1) return ms.length;
    let n = 0;
    for (const m of ms) n += perft(applyMove(S, m), depth - 1);
    return n;
  }

  const api = {
    VARIANTS: V, newGame, fromFen, normalize, legalMoves, applyMove, play, sameMove, inCheck, isCapture,
    chooseMove, perft, posKey, kingPos, sqName, OPP, LETTER, POCKET_TYPES
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MiniChess = api;
})(typeof window !== 'undefined' ? window : globalThis);
