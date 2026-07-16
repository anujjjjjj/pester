/**
 * OAuth sign-in (spec §2 — "OAuth only, no email/password in v1").
 *
 * Apple → NATIVE via expo-apple-authentication: the system sheet returns an
 * identity token we hand to Supabase `signInWithIdToken`. Best UX and the App
 * Store's expectation when social login is offered. iOS-only.
 *
 * Google → BROWSER via signInWithOAuth + expo-web-browser: opens an auth session
 * against our `pester://` deep link and completes the session from the redirect.
 * One less native SDK / set of credentials to manage.
 *
 * Both return a typed result — never throw — so the sign-in screen can treat a
 * user cancel as a no-op and a real failure as an alert. On success the Supabase
 * session is set and AppStore's onAuthStateChange reload picks up the user.
 */

import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { getSupabaseClient } from './supabase';

// Required for the browser auth session to dismiss and hand control back.
WebBrowser.maybeCompleteAuthSession();

export type AuthResult =
  | { status: 'ok' }
  | { status: 'cancelled' }
  | { status: 'unavailable' } // Apple sign-in not offered on this device
  | { status: 'error'; message: string };

/** Complete a Supabase session from an OAuth redirect URL (PKCE code or tokens). */
async function createSessionFromUrl(url: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase not configured');
  const { params, errorCode } = QueryParams.getQueryParams(url);
  if (errorCode) throw new Error(errorCode);

  // PKCE (default flow): the redirect carries ?code=…; exchange it (the verifier
  // lives in AsyncStorage from signInWithOAuth).
  if (params.code) {
    const { error } = await sb.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    return;
  }
  // Implicit flow fallback: tokens come back in the URL fragment.
  const { access_token, refresh_token } = params;
  if (access_token && refresh_token) {
    const { error } = await sb.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
    return;
  }
  throw new Error('No code or tokens in the OAuth redirect');
}

/** Native Sign in with Apple → Supabase signInWithIdToken. iOS only. */
export async function signInWithApple(): Promise<AuthResult> {
  try {
    if (Platform.OS !== 'ios' || !(await AppleAuthentication.isAvailableAsync())) {
      return { status: 'unavailable' };
    }
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) {
      return { status: 'error', message: 'Apple did not return an identity token' };
    }
    const sb = getSupabaseClient();
    if (!sb) return { status: 'error', message: 'Supabase not configured' };
    const { error } = await sb.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
    });
    if (error) return { status: 'error', message: error.message };
    return { status: 'ok' };
  } catch (e: unknown) {
    // User dismissed the native sheet — treat as a benign no-op.
    if (typeof e === 'object' && e && (e as { code?: string }).code === 'ERR_REQUEST_CANCELED') {
      return { status: 'cancelled' };
    }
    return { status: 'error', message: String(e) };
  }
}

/** Browser-based Google OAuth via Supabase + expo-web-browser. */
export async function signInWithGoogle(): Promise<AuthResult> {
  try {
    const sb = getSupabaseClient();
    if (!sb) return { status: 'error', message: 'Supabase not configured' };

    // Deep link back into the app (scheme "pester" in app.json). Must be added
    // to Supabase → Authentication → URL Configuration → Redirect URLs.
    const redirectTo = makeRedirectUri({ scheme: 'pester', path: 'auth-callback' });

    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) return { status: 'error', message: error.message };
    if (!data?.url) return { status: 'error', message: 'No OAuth URL returned' };

    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type === 'cancel' || res.type === 'dismiss') return { status: 'cancelled' };
    if (res.type !== 'success') return { status: 'error', message: `Auth ${res.type}` };

    await createSessionFromUrl(res.url);
    return { status: 'ok' };
  } catch (e) {
    return { status: 'error', message: String(e) };
  }
}
