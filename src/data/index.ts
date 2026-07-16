/**
 * Provider selection. Uses the real Supabase provider once env is configured
 * (and the client package is installed); otherwise the in-memory mock backs the
 * whole app. One instance per app session, created lazily.
 */

import { createMockProvider } from './mockProvider';
import { createSupabaseProvider } from './supabaseProvider';
import { isSupabaseConfigured } from '../lib/supabase';
import type { DataProvider } from './provider';

let instance: DataProvider | null = null;

export function getProvider(): DataProvider {
  if (!instance) {
    instance = isSupabaseConfigured() ? createSupabaseProvider() : createMockProvider();
  }
  return instance;
}

/** Which backend is live — surfaced in Settings so it's obvious in demos. */
export function providerKind(): 'supabase' | 'mock' {
  return isSupabaseConfigured() ? 'supabase' : 'mock';
}

export type { DataProvider } from './provider';
