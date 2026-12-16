import { useEffect, useState } from 'react';
import { Modal, NativeModules, Platform, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { impliedChoice, isAllowed as allowed, needsScreen, parseMessage, screenUrl, shouldAskTracking, trackingRecord, type AppConfig, type AppInfo, type Category, type StoredChoice } from './core';

export type { AppConfig, Category, StoredChoice } from './core';

/*
 * CookieGrid for React Native. Put <CookieGridScreen /> once at the root of the app, call CookieGrid.configure() and
 * then CookieGrid.showIfNeeded() when the app starts. The choice and the IAB TCF keys are stored by the small native
 * module in ios/ and android/, in UserDefaults and the default SharedPreferences, where ad SDKs read the keys.
 */

interface Prefs {
  setValues(values: Record<string, string | number>): Promise<void>;
  getString(key: string): Promise<string | null>;
  remove(keys: string[]): Promise<void>;
  /** Keys in storage that start with the prefix. */
  keys(prefix: string): Promise<string[]>;
}

const prefs: Prefs = NativeModules.CookieGridPrefs ?? {
  // Without the native module (Expo Go, tests) the choice lasts until the app closes and no IAB keys are written.
  ...(() => {
    const m = new Map<string, string | number>();
    return {
      setValues: async (v: Record<string, string | number>) => void Object.entries(v).forEach(([k, x]) => m.set(k, x)),
      getString: async (k: string) => (m.has(k) ? String(m.get(k)) : null),
      remove: async (ks: string[]) => void ks.forEach((k) => m.delete(k)),
      keys: async (p: string) => [...m.keys()].filter((k) => k.startsWith(p)),
    };
  })(),
};

const CHOICE_KEY = 'cookiegrid.choice';
const CONFIG_KEY = 'cookiegrid.config';

export interface Options {
  /** The SDK key: the app's key on its Overview in CookieGrid. */
  siteKey: string;
  /** The app's version, as records and reports show it. */
  appVersion: string;
  /** The bundle ID or package name, for the Apple tracking record. */
  bundleId: string;
  device?: 'phone' | 'tablet';
  /** Only to point at another CookieGrid address, such as a test one. */
  host?: string;
}

type Listener = (choice: StoredChoice | null) => void;

let options: Options | null = null;
let config: AppConfig | null = null;
let choice: StoredChoice | null = null;
let screen: { show: 'banner' | 'prefs' } | null = null;
const listeners = new Set<Listener>();
const screenListeners = new Set<() => void>();

const app = (): AppInfo => ({ platform: Platform.OS === 'ios' ? 'ios' : 'android', version: options?.appVersion ?? '', device: options?.device ?? 'phone' });
const host = () => (options?.host ?? 'https://cookiegrid.com').replace(/\/$/, '');
const setScreen = (s: typeof screen) => {
  screen = s;
  screenListeners.forEach((l) => l());
};

async function loadConfig(): Promise<AppConfig | null> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 5000);
    const res = await fetch(`${host()}/v1/app/${options!.siteKey}`, { signal: ctl.signal });
    clearTimeout(timer);
    if (res.ok) {
      config = (await res.json()) as AppConfig;
      await prefs.setValues({ [CONFIG_KEY]: JSON.stringify(config) });
      return config;
    }
  } catch {
    /* Offline: the last settings fetched are used. */
  }
  const saved = await prefs.getString(CONFIG_KEY);
  config = saved ? (JSON.parse(saved) as AppConfig) : null;
  return config;
}

async function store(next: StoredChoice | null): Promise<void> {
  choice = next;
  // The IAB keys come only from the latest choice: earlier ones are removed first.
  await prefs.remove(await prefs.keys('IABTCF_'));
  if (next) await prefs.setValues({ [CHOICE_KEY]: JSON.stringify(next), ...(next.tcfKeys ?? {}) });
  else await prefs.remove([CHOICE_KEY]);
  listeners.forEach((l) => l(next));
}

export const CookieGrid = {
  /** Call once, before anything else. Reads the stored choice. */
  async configure(o: Options): Promise<void> {
    options = o;
    const saved = await prefs.getString(CHOICE_KEY);
    choice = saved ? (JSON.parse(saved) as StoredChoice) : null;
  },

  /** Opens the consent screen when there is no current choice. Resolves once the settings are known. */
  async showIfNeeded(): Promise<void> {
    if (!options) throw new Error('Call CookieGrid.configure() first.');
    const cfg = await loadConfig();
    if (cfg?.mode === 'none' && (!choice || needsScreen(choice, { ...cfg, mode: 'optin' }, Date.now()))) return store(impliedChoice(cfg, Date.now()));
    if (needsScreen(choice, cfg, Date.now())) setScreen({ show: 'banner' });
  },

  /** Opens the preferences, for a "Privacy choices" item in the app's settings. */
  showPreferences(): void {
    if (!options) throw new Error('Call CookieGrid.configure() first.');
    setScreen({ show: 'prefs' });
  },

  /** A category (analytics, marketing...) or a library id from the app's Tracking libraries tab. */
  isAllowed(id: string): boolean {
    return allowed(id, choice, config);
  },

  consent(): StoredChoice | null {
    return choice;
  },

  /** Google's four consent values for Firebase: analytics().setConsent(...) takes them as they are. */
  googleConsent(): Record<string, 'granted' | 'denied'> | null {
    return choice?.google ?? null;
  },

  /** Whether to ask Apple's tracking question now (with your App Tracking Transparency library), then call recordTrackingAnswer. */
  shouldAskTracking(): boolean {
    return Platform.OS === 'ios' && shouldAskTracking(choice, config);
  },

  /** Records Apple's tracking answer beside the choice, as the proof shows both. */
  async recordTrackingAnswer(status: 'authorized' | 'denied' | 'restricted' | 'not_determined'): Promise<void> {
    if (!options || !config || !choice?.id || Platform.OS !== 'ios') return;
    await fetch(`${host()}/v1/att`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(trackingRecord(config, choice, app(), options.bundleId, status)) }).catch(() => undefined);
  },

  /** Called with the new choice each time it changes. Returns a function that stops listening. */
  onChange(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Forgets the choice, for testing and for "sign out of everything". */
  reset(): Promise<void> {
    return store(null);
  },
};

/** The consent screen, full screen over the app while it is open. Render it once, at the root. */
export function CookieGridScreen() {
  const [, render] = useState(0);
  useEffect(() => {
    const l = () => render((n) => n + 1);
    screenListeners.add(l);
    return () => void screenListeners.delete(l);
  }, []);
  if (!screen || !options) return null;
  // Offline with no settings saved yet, the screen's own address still opens it.
  const uri = screenUrl(config?.screen ?? `${host()}/m/${options.siteKey}`, app(), screen.show, choice);
  const onMessage = (e: WebViewMessageEvent) => {
    const m = parseMessage(e.nativeEvent.data);
    if (!m) return;
    if (m.type === 'close') return setScreen(null);
    if (m.type !== 'consent') return;
    const { type: _t, ...next } = m;
    void store(next);
    // A choice closes the screen; the region's defaults keep it open while it informs.
    if (next.action !== 'implied') setScreen(null);
  };
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setScreen(null)}>
      <View style={styles.fill}>
        <WebView source={{ uri }} onMessage={onMessage} style={styles.fill} originWhitelist={['https://*']} javaScriptEnabled />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, backgroundColor: 'transparent' } });
