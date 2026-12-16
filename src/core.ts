/*
 * The rules every CookieGrid app SDK follows (the Swift, Kotlin and Dart SDKs copy them): when to open the consent
 * screen, what a stored choice allows, the screen's address and its messages. No React Native here, so the CookieGrid
 * repository tests it (tests/unit/sdk-core.test.ts).
 */

export type Category = 'necessary' | 'functional' | 'analytics' | 'performance' | 'marketing';
export type Mode = 'optin' | 'optout' | 'notice' | 'none';

/** GET /v1/app/:siteKey: what the app's published consent screen needs, for where the person is. */
export interface AppConfig {
  site: string;
  version: number;
  /** A stored choice from an older revision is asked again. */
  revision: number;
  expiryDays: number;
  region: string;
  /** Whether the GDPR (and IAB TCF) applies where the person is. */
  gdpr: boolean;
  /** optin: ask first. optout and notice: defaults apply, the screen informs. none: nothing to show. */
  mode: Mode;
  categories: Category[];
  libraries: { id: string; name: string; category: Category; service: string }[];
  /** Ask Apple's tracking question after marketing was allowed. */
  att: boolean;
  firebase: boolean;
  tcf: boolean;
  /** The hosted consent screen. */
  screen: string;
}

/** The consent message the screen posts, as the SDK stores it. */
export interface StoredChoice {
  /** The choice in the form the screen reads back as ?c=. */
  consent: string;
  id: string;
  /** accept_all, reject_all, custom, withdraw, optout, or implied (the region's defaults, no choice made). */
  action: string;
  cats: Category[];
  /** Libraries (by service id) turned off inside allowed categories. */
  deny: string[];
  rev: number;
  ver: number;
  region: string;
  tc?: string;
  ac?: string;
  /** Google's four consent values, for Firebase Analytics and Google Mobile Ads. */
  google: Record<string, 'granted' | 'denied'>;
  /** When to ask again (ms since 1970). */
  expires: number;
  /** IABTCF_* keys to store where ad SDKs read them. */
  tcfKeys?: Record<string, string | number>;
}

export type ScreenMessage = { type: 'ready' } | { type: 'close' } | ({ type: 'consent' } & StoredChoice);

export interface AppInfo {
  platform: 'ios' | 'android';
  version: string;
  device: 'phone' | 'tablet';
}

/** Whether to open the consent screen. Without the settings (offline, say) it opens unless a choice is stored. */
export function needsScreen(stored: StoredChoice | null, config: AppConfig | null, now: number): boolean {
  if (!config) return !stored;
  if (config.mode === 'none') return false;
  if (!stored || stored.rev < config.revision || stored.expires <= now) return true;
  // Defaults kept where the region only informed: ask once the person is where the region asks first.
  return stored.action === 'implied' && config.mode === 'optin';
}

/** The region's defaults where nothing is asked: every category the screen offers, kept like a choice. */
export function impliedChoice(config: AppConfig, now: number): StoredChoice {
  const all: Category[] = config.categories.filter((c) => c !== 'necessary');
  const granted = (c: Category) => (all.includes(c) ? 'granted' : 'denied');
  return {
    consent: '',
    id: '',
    action: 'implied',
    cats: all,
    deny: [],
    rev: config.revision,
    ver: config.version,
    region: config.region,
    google: { ad_storage: granted('marketing'), ad_user_data: granted('marketing'), ad_personalization: granted('marketing'), analytics_storage: granted('analytics') },
    expires: now + config.expiryDays * 86_400_000,
  };
}

/** A category, or a library by its id: allowed when its category was and it was not turned off. */
export function isAllowed(id: string, stored: StoredChoice | null, config: AppConfig | null): boolean {
  if (id === 'necessary') return true;
  if (!stored) return false;
  if (['functional', 'analytics', 'performance', 'marketing'].includes(id)) return stored.cats.includes(id as Category);
  const lib = config?.libraries.find((l) => l.id === id);
  if (!lib) return false;
  return (lib.category === 'necessary' || stored.cats.includes(lib.category)) && !stored.deny.includes(lib.service);
}

/** Apple's tracking question comes after a choice that allowed marketing, and only when the owner turned it on. */
export function shouldAskTracking(stored: StoredChoice | null, config: AppConfig | null): boolean {
  return !!stored && !!config?.att && stored.action !== 'implied' && stored.cats.includes('marketing');
}

export function screenUrl(screen: string, app: AppInfo, show: 'banner' | 'prefs', stored: StoredChoice | null): string {
  const q = [`p=${app.platform}`, `v=${encodeURIComponent(app.version)}`, `d=${app.device}`, `show=${show}`];
  if (show === 'prefs' && stored?.consent) q.push(`c=${encodeURIComponent(stored.consent)}`);
  return `${screen}?${q.join('&')}`;
}

export function parseMessage(data: string): ScreenMessage | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  if (m.type === 'ready' || m.type === 'close') return { type: m.type };
  if (m.type !== 'consent') return null;
  if (typeof m.id !== 'string' || typeof m.consent !== 'string' || typeof m.action !== 'string' || !Array.isArray(m.cats) || typeof m.expires !== 'number') return null;
  return { ...(m as unknown as StoredChoice), deny: Array.isArray(m.deny) ? (m.deny as string[]) : [], type: 'consent' };
}

/** POST /v1/att: Apple's tracking answer, recorded beside the choice. */
export function trackingRecord(config: AppConfig, stored: StoredChoice, app: AppInfo, bundleId: string, status: 'authorized' | 'denied' | 'restricted' | 'not_determined') {
  return { site: config.site, id: stored.id, status, ver: stored.ver, region: stored.region, url: `app://${bundleId}`, app: { p: app.platform, v: app.version, d: app.device } };
}
