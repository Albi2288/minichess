// Öffentliche Supabase-Konfiguration (der "publishable" Schlüssel ist für den Browser gedacht).
// Geschützt wird die Datenbank über Row Level Security und die Funktionen create_game, join_game,
// make_move und resign_game – nicht über die Geheimhaltung dieses Schlüssels.
window.MINICHESS_CONFIG = {
  url: 'https://prfknqdflnfzejmhkcht.supabase.co',
  key: 'sb_publishable_A9TMF1StCXh1y6zHLEmgrg_AkXhnoKv'
};
