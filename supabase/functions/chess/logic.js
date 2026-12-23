// Serverlogik für Online-Schach: erstellen, beitreten, ziehen, aufgeben.
// Jeder Zug wird hier mit derselben Regel-Engine wie im Browser vollständig geprüft.
// Reine Funktion ohne Supabase-Abhängigkeit (der "store" wird von index.ts bzw. den Tests geliefert).
import './engine.js';

const E = globalThis.MiniChess;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (status, error) => ({ status, json: { error } });
const ok = (json) => ({ status: 200, json });
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;

function cleanMove(raw, Vr) {
  if (!raw || typeof raw !== 'object') return null;
  const m = { fr: raw.fr, fc: raw.fc, tr: raw.tr, tc: raw.tc };
  if (!isInt(m.fr, -1, Vr.h - 1) || !isInt(m.fc, -1, Vr.w - 1) || !isInt(m.tr, 0, Vr.h - 1) || !isInt(m.tc, 0, Vr.w - 1)) return null;
  for (const k of ['promo', 'drop', 'castle']) {
    if (raw[k] === undefined || raw[k] === null) continue;
    if (typeof raw[k] !== 'string' || raw[k].length !== 1) return null;
    m[k] = raw[k];
  }
  return m;
}

function newCode(rng) {
  let s = '';
  for (let i = 0; i < 5; i++) s += CHARS[Math.floor(rng() * CHARS.length)];
  return s;
}

export async function handle(body, store, rng = Math.random) {
  if (!body || typeof body !== 'object') return fail(400, 'Ungültige Anfrage');
  const action = body.action;

  if (action === 'create') {
    const Vr = E.VARIANTS[body.variant];
    if (!Vr) return fail(400, 'Unbekannte Variante');
    const color = body.color === 'b' ? 'b' : body.color === 'random' ? (rng() < 0.5 ? 'w' : 'b') : 'w';
    await store.cleanup();
    let code = newCode(rng);
    for (let i = 0; i < 20 && (await store.codeExists(code)); i++) code = newCode(rng);
    const state = E.newGame(body.variant, rng);
    const game = await store.insertGame({ code, variant: body.variant, state, status: 'waiting', version: 0 });
    const token = crypto.randomUUID();
    await store.insertPlayer(game.id, color, token);
    return ok({ code, token, color, variant: body.variant });
  }

  const code = String(body.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) return fail(400, 'Ungültiger Code');
  const game = await store.getGameByCode(code);
  if (!game) return fail(404, 'Spiel nicht gefunden');

  if (action === 'join') {
    if (game.status !== 'waiting') return fail(409, 'Das Spiel ist schon voll');
    const players = await store.getPlayers(game.id);
    if (players.length >= 2) return fail(409, 'Das Spiel ist schon voll');
    const color = players.some((p) => p.color === 'w') ? 'b' : 'w';
    const token = crypto.randomUUID();
    if (!(await store.insertPlayer(game.id, color, token))) return fail(409, 'Das Spiel ist schon voll');
    await store.updateGame(game.id, game.version, { status: 'active', version: game.version + 1, updated_at: new Date().toISOString() });
    return ok({ code, token, color, variant: game.variant });
  }

  if (action === 'move' || action === 'resign') {
    if (typeof body.token !== 'string' || !UUID_RE.test(body.token)) return fail(403, 'Ungültiger Spielerschlüssel');
    if (game.status !== 'active') return fail(409, 'Das Spiel ist nicht aktiv');
    const players = await store.getPlayers(game.id);
    const me = players.find((p) => p.token === body.token);
    if (!me) return fail(403, 'Ungültiger Spielerschlüssel');
    const S = E.normalize(game.state);
    const Vr = E.VARIANTS[S.v];

    let next;
    if (action === 'resign') {
      next = JSON.parse(JSON.stringify(S));
      next.over = { kind: 'resign', winner: E.OPP(me.color), title: 'Aufgabe', en: 'Resignation' };
    } else {
      if (S.over) return fail(409, 'Das Spiel ist schon beendet');
      if (S.turn !== me.color) return fail(409, 'Du bist nicht am Zug');
      const wanted = cleanMove(body.move, Vr);
      const legal = wanted && E.legalMoves(S).find((m) => E.sameMove(m, wanted));
      if (!legal) return fail(400, 'Ungültiger Zug');
      next = E.play(S, legal);
    }

    const over = next.over;
    const patch = {
      state: next,
      status: over ? 'finished' : 'active',
      result: over ? (over.winner || 'draw') : null,
      result_reason: over ? over.title : null,
      version: game.version + 1,
      updated_at: new Date().toISOString()
    };
    if (!(await store.updateGame(game.id, game.version, patch))) return fail(409, 'Gleichzeitige Änderung – bitte noch einmal versuchen');
    return ok({ ok: true, version: patch.version });
  }

  return fail(400, 'Unbekannte Aktion');
}
