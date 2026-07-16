/**
 * Supabase client. Active when the two public env vars are set (see docs/SETUP.md
 * and .env.example); otherwise the app runs on the in-memory mock provider.
 *
 *   EXPO_PUBLIC_SUPABASE_URL
 *   EXPO_PUBLIC_SUPABASE_ANON_KEY
 *
 * `@supabase/supabase-js` is now a real dependency, so we import it statically
 * (Metro bundles it). The client is typed against the generated Database schema.
 *
 * Session storage: React Native has no localStorage, so we persist the session
 * in AsyncStorage. This survives app restarts — without it, anon sign-in mints a
 * fresh user every launch and the previous user's pairs/tasks are orphaned.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../data/database.types';

export type DB = SupabaseClient<Database>;

/** True when both public env vars are present (so the Supabase provider is usable). */
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
}

let cached: DB | null = null;

/**
 * Lazily create (and memoize) the Supabase client. Returns null if env isn't set
 * — callers fall back to the mock provider.
 */
export function getSupabaseClient(): DB | null {
  if (cached) return cached;
  if (!isSupabaseConfigured()) return null;
  cached = createClient<Database>(
    process.env.EXPO_PUBLIC_SUPABASE_URL as string,
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string,
    {
      auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        // RN has no URL bar to parse OAuth redirect fragments from.
        detectSessionInUrl: false,
      },
    },
  );
  return cached;
}
