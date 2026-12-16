<p><a href="https://cookiegrid.com"><img src="https://cookiegrid.com/brand/logo.svg" alt="CookieGrid" height="44"></a></p>

# CookieGrid for React Native

Shows the consent screen you design in CookieGrid, stores the choice and the IAB TCF keys, and tells your app which
tracking libraries may start.

> **Status: needs testing on a device.** The TypeScript is type-checked and its rules are tested in the CookieGrid
> repository. The native storage module (ios/, android/) has not yet been built in Xcode or Android Studio.

## Install

```sh
npm install @cookiegrid/react-native react-native-webview
cd ios && pod install
```

On Android, add `CookieGridPackage()` to your packages if autolinking does not.

## Start

```tsx
import { CookieGrid, CookieGridScreen } from '@cookiegrid/react-native';

await CookieGrid.configure({ siteKey: 'YOUR_SDK_KEY', appVersion: '2.1.0', bundleId: 'com.example.app' });
await CookieGrid.showIfNeeded();

export default function App() {
  return (
    <>
      <YourApp />
      <CookieGridScreen />
    </>
  );
}
```

The SDK key is on your app's Overview in CookieGrid.

## Check before starting a library

```ts
if (CookieGrid.isAllowed('firebase-analytics')) startAnalytics();
if (CookieGrid.isAllowed('marketing')) startAds();
CookieGrid.onChange(() => { /* start or stop libraries */ });
```

Use a category (`functional`, `analytics`, `performance`, `marketing`) or a library's id from the Tracking libraries tab.

## Let people change their choice

```ts
CookieGrid.showPreferences();
```

## Firebase

```ts
const google = CookieGrid.googleConsent();
if (google) await analytics().setConsent(google);
```

## Apple's tracking prompt

When `CookieGrid.shouldAskTracking()` is true, ask with your App Tracking Transparency library, then record the answer:

```ts
await CookieGrid.recordTrackingAnswer(status); // authorized, denied, restricted or not_determined
```

## IAB TCF

When your site uses the IAB framework, the IABTCF_ keys are written to UserDefaults and the default SharedPreferences,
where Google Mobile Ads and other ad SDKs read them.

## Licence

MIT. See LICENSE.
