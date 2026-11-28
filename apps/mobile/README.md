# @drivekhom/mobile

Expo SDK 58 app. One install: the signed-in role is customer or partner.

The map uses @rnmapbox/maps. That does not run in Expo Go. Build a development client first:

```powershell
pnpm --filter @drivekhom/mobile android
```

On a Mac, `pnpm --filter @drivekhom/mobile ios` does the same for iOS. After that build is installed, `pnpm --filter @drivekhom/mobile dev` starts the dev server for it.

Put a public Mapbox token (`pk.`) in `EXPO_PUBLIC_MAPBOX_TOKEN` in the repository root `.env`. If that is empty, the app uses `NEXT_PUBLIC_MAPBOX_TOKEN`. `EXPO_PUBLIC_API_URL` is the API. An Android emulator reaches the computer at `http://10.0.2.2:4000`.

The India worldview is applied in `plugins/withMapboxWorldview.js`, because the React Native library does not expose it. Location, the camera, Razorpay, and the map all need that same development build. Location is asked only when you search, send SOS, or report a breakdown. If you refuse, pick a locality.

Partner photos are compressed, then sent to R2. Each attempt, including a retry after a lost connection, asks for a new presigned URL. The booking status on screen changes when the server accepts the handover or the return.

Booking alerts need a development build too. After sign-in the app explains why, then asks the phone. Set `EXPO_PUBLIC_EAS_PROJECT_ID` in the root `.env` or the phone cannot register a push token. Sign out clears this device's token. A tap opens the booking, the handover, or the return.

A vehicle page on the website links to `drivekhom://vehicles/<id>`. That opens the app when it is installed. Https app links also need `SITE_URL` on a real https host, plus `ANDROID_SHA256_CERT_FINGERPRINT` or `APPLE_TEAM_ID`.

Login talks to the DriveKhom API. If port 4000 answers with an HTML page, that process is not this API.
