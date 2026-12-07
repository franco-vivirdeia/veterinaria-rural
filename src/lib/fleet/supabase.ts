'use client';
// Conexión a la base de datos desde el navegador, con la clave pública. La seguridad la dan los permisos por rol de la base.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
export function initSupabase(url: string, key: string) {
  if (!client && url && key) client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}
export const sb = () => client;
