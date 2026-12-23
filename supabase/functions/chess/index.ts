// Supabase Edge Function "chess": Online-Schach mit vollständiger Zugprüfung auf dem Server.
// Deploy ohne JWT-Prüfung (verify_jwt = false): Die Authentifizierung läuft über den geheimen
// Spielerschlüssel, den nur der jeweilige Spieler kennt. Schreibzugriff auf die Tabellen hat nur
// diese Funktion (service_role); Browser dürfen die Tabelle "games" nur lesen.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './logic.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false }
});

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const store = {
  async cleanup() {
    await db.from('games').delete().lt('updated_at', new Date(Date.now() - 7 * 864e5).toISOString());
  },
  async codeExists(code: string) {
    const { data } = await db.from('games').select('id').eq('code', code).maybeSingle();
    return !!data;
  },
  async insertGame(row: Record<string, unknown>) {
    const { data, error } = await db.from('games').insert(row).select('id').single();
    if (error) throw error;
    return data;
  },
  async insertPlayer(gameId: string, color: string, token: string) {
    const { error } = await db.from('game_players').insert({ game_id: gameId, color, token });
    return !error;
  },
  async getGameByCode(code: string) {
    const { data, error } = await db.from('games').select('id, code, variant, state, status, version').eq('code', code).maybeSingle();
    if (error) throw error;
    return data;
  },
  async getPlayers(gameId: string) {
    const { data, error } = await db.from('game_players').select('color, token').eq('game_id', gameId);
    if (error) throw error;
    return data ?? [];
  },
  async updateGame(id: string, expectedVersion: number, patch: Record<string, unknown>) {
    const { data, error } = await db.from('games').update(patch).eq('id', id).eq('version', expectedVersion).select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const headers = { ...cors, 'Content-Type': 'application/json' };
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Nur POST erlaubt' }), { status: 405, headers });
  try {
    const text = await req.text();
    if (text.length > 4000) return new Response(JSON.stringify({ error: 'Anfrage zu groß' }), { status: 413, headers });
    const body = JSON.parse(text);
    const r = await handle(body, store);
    return new Response(JSON.stringify(r.json), { status: r.status, headers });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: 'Serverfehler' }), { status: 500, headers });
  }
});
