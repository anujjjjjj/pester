/**
 * RevenueCat purchases (spec §5 — Free = 1 pair, Pro = unlimited). One entitlement,
 * `pro`. RevenueCat is the store-facing SDK; the server-authoritative flip of
 * `users.is_pro` happens in the `revenuecat-webhook` edge function keyed on the
 * RevenueCat app_user_id, which we set to the Supabase user id via configure().
 *
 * The client here just drives the purchase/restore from the app's own branded
 * paywall (not RC's prebuilt UI) and reports the entitlement for instant UX.
 *
 * Native module — needs a dev build + store products. Without an API key (env
 * unset) every call no-ops with a typed status, so the mock/dev flow is unaffected.
 */

import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, LOG_LEVEL } from 'react-native-purchases';

/** The entitlement id configured in the RevenueCat dashboard. */
export const PRO_ENTITLEMENT = 'pro';

export type PurchaseResult =
  | { status: 'ok'; isPro: boolean }
  | { status: 'cancelled' }
  | { status: 'unavailable' } // no API key / offerings — billing not set up yet
  | { status: 'error'; message: string };

/** Public SDK key for the current platform (safe to ship; not the secret key). */
function apiKey(): string | undefined {
  return Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
}

let configuredFor: string | null = null;

/** Configure once per user. Returns false when billing isn't set up (no key). */
async function ensureConfigured(userId: string): Promise<boolean> {
  const key = apiKey();
  if (!key) return false;
  if (configuredFor === userId) return true;
  if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.WARN);
  // appUserID = Supabase uid so the webhook can map entitlements back to the row.
  Purchases.configure({ apiKey: key, appUserID: userId });
  configuredFor = userId;
  return true;
}

function hasPro(info: CustomerInfo): boolean {
  return info.entitlements.active[PRO_ENTITLEMENT] !== undefined;
}

/** Purchase the current Pro offering. Cancels are benign (status 'cancelled'). */
export async function purchasePro(userId: string): Promise<PurchaseResult> {
  try {
    if (!(await ensureConfigured(userId))) return { status: 'unavailable' };
    const offerings = await Purchases.getOfferings();
    const pkg = offerings.current?.availablePackages?.[0];
    if (!pkg) return { status: 'unavailable' };
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return { status: 'ok', isPro: hasPro(customerInfo) };
  } catch (e: unknown) {
    if (typeof e === 'object' && e && (e as { userCancelled?: boolean }).userCancelled) {
      return { status: 'cancelled' };
    }
    return { status: 'error', message: String(e) };
  }
}

/** Restore prior purchases (App Store guideline requirement). */
export async function restorePro(userId: string): Promise<PurchaseResult> {
  try {
    if (!(await ensureConfigured(userId))) return { status: 'unavailable' };
    const info = await Purchases.restorePurchases();
    return { status: 'ok', isPro: hasPro(info) };
  } catch (e) {
    return { status: 'error', message: String(e) };
  }
}
