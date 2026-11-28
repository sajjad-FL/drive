# Play Store and Android builds

Fetched 27 November 2026. Nothing here was submitted to Google, and no Android App Bundle was built.

Package `in.drivekhom.app`. Scheme `drivekhom`. Expo SDK 58 (`expo` ~58.1.0). Cars stay off.

You have to click these yourself. This repo cannot log in to Expo or Play Console, and it must not start `eas build` (that spends quota).

1. Create an Expo account and run `eas login`.
2. Create the Expo project and copy its project id.
3. Create a Google Play Console account and pay Google’s registration fee.
4. Upload the AAB, add the listing, and start testing.

Expo’s build setup page says you can build and sign with Expo Build, and you cannot upload to Google Play without a Play Console membership, a one-time 25 USD fee. Source: [Create your first build](https://docs.expo.dev/build/setup/).

## Build an AAB

`apps/mobile/eas.json` has three profiles. Do not hand-edit `ios/` or `android/`. EAS generates the native projects during the build ([Configure with eas.json](https://docs.expo.dev/build/eas-json/)).

| Profile       | What it is                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------- |
| `development` | Dev client, internal install. Already present. Not a store build.                              |
| `preview`     | Android App Bundle (`app-bundle`) for the Play **internal testing** track. Store distribution. |
| `production`  | Android App Bundle for production, after Play grants production access.                        |

`app-bundle` runs `:app:bundleRelease` and produces an `.aab`. That is the artifact Play accepts. Source: [EAS Build schema](https://docs.expo.dev/eas/json/).

`EXPO_PUBLIC_EAS_PROJECT_ID` must be set before a cloud build. `app.config.js` reads it from the environment or the repo-root `.env`, and push tokens need the same id. Leave it empty until the Expo project exists. Do not invent one.

The repo-root `.env` is not uploaded. A cloud build only sees variables stored in Expo for that profile’s environment (`preview` or `production`). Source: [Environment variables in Expo Services](https://docs.expo.dev/eas/environment-variables/).

`EXPO_PUBLIC_API_URL` still defaults to `http://localhost:4000`. Set it, the same way, to an API the testers’ phones can reach. Do not invent a hostname.

Install the CLI once if `eas` is not on your PATH ([install steps](https://docs.expo.dev/build/setup/)):

```sh
npm install --global eas-cli
```

You can use `npx eas-cli@latest` instead of `eas` in every command below.

From `apps/mobile`:

```sh
eas login
eas whoami
```

`eas login` is your step. Then set the project id in the repo-root `.env`:

```
EXPO_PUBLIC_EAS_PROJECT_ID=
```

And store the same id for both cloud profiles (plaintext, because the id is embedded in the app):

```sh
eas env:set --name EXPO_PUBLIC_EAS_PROJECT_ID --value YOUR_PROJECT_ID --environment preview --visibility plaintext
eas env:set --name EXPO_PUBLIC_EAS_PROJECT_ID --value YOUR_PROJECT_ID --environment production --visibility plaintext
```

Replace `YOUR_PROJECT_ID` with the id Expo shows you. Then build. Do not add `--non-interactive` until a keystore already exists. If there is no Android keystore yet, let EAS generate one when it asks.

Play internal testing:

```sh
eas build --platform android --profile preview
```

Production:

```sh
eas build --platform android --profile production
```

Run both from `apps/mobile`. Download the `.aab` from the build page Expo prints. Upload that file in Play Console yourself.

Internal testing is optional. It does not replace the closed test below. A production AAB can be built before production access exists. Play will not let you ship it on the production track until the closed test is accepted.

## Listing text

Paste this into Play Console. Grow users > Store presence > Main store listing. App name limit is 30 characters. Short description limit is 80. Do not add ratings, review counts, or a claim that cars can be booked.

**App name**

```
DriveKhom
```

**Short description** (68 characters)

```
Book a scooter or bike in Kokrajhar. Fee in the app, rest at pickup.
```

**Full description**

```
DriveKhom books scooters and bikes in Kokrajhar, Assam. You rent from a local shop that has been approved, and the vehicle has been approved too.

Pick a scooter or a bike, a pickup time, and a return time. Cars are not available.

The booking fee is paid in the app. The price is locked at booking. The rest of the rent, and the refundable deposit, are paid to the shop when you pick up the vehicle. The shop checks your driving licence before the trip starts.

The shop accepts or declines the request. Your phone shows the booking through pickup and return. Extra kilometres, a late return, and damage are paid to the shop and recorded in the app. A review can be left after a completed trip.

Location is used when you ask for nearby vehicles, or when you send SOS on a trip. Booking alerts are optional.

Rental partners use the same app to receive a request, hand the vehicle over, and record the return.
```

The fee share, accept window, cancel window, and photo count are admin settings. Do not type those numbers into the listing.

## Screenshots

Do not generate store images. Capture the running app. Use a test account. Do not put a real person’s licence, a real phone number, or a face in a file you upload.

Play’s phone rules, from [Add preview assets](https://support.google.com/googleplay/android-developer/answer/9866151), fetched 27 November 2026:

> Upload between 2 and 8 phone screenshots (PNG or JPEG, up to 8 MB each, with each side between 320 px and 3,840 px). Include 9:16 portrait screenshots, 16:9 landscape screenshots, or both to show how your app adapts across orientations.

The app is portrait, so capture 9:16. A size such as 1080 × 1920 meets that rule. Play does not publish a single required pixel size inside that range. Upload at least 2 and at most 8.

Publishing also asks for a 512 × 512 PNG icon and a 1024 × 500 feature graphic on that same page. Supply those yourself. They were not generated here.

Capture in this order. Each shot must show the real screen, not a mock.

1. **Sign in.** The phone field on the signed-out screen. DriveKhom is visible. Cover or omit any real phone number.
2. **Customer home.** Kokrajhar, the search dates, and scooter or bike. Cars are not in the list.
3. **Results.** A scooter or bike with the price and the shop name already on that vehicle, or the empty state if there is no vehicle. Do not draw a fake listing or a fake shop name.
4. **Vehicle.** The price, the booking fee paid in the app, and the rest of the rent plus the deposit paid at pickup. The vehicle is a scooter or a bike.
5. **A booking.** Status, and the same fee / pay-at-pickup split, on a real test booking.
6. **Driving licence.** The form and the consent line, before a real licence photo is attached. Do not upload a real licence to Play.
7. **Partner requests.** The accept action. The shop name is the one on that login.
8. **Handover.** Room for the photos the app asks for, and the rent and deposit collected for the shop. Use the amounts on that booking. The photo count comes from settings. Do not paint a number onto the screenshot.

Skip any shot you cannot take from a real session. Two honest screenshots are enough to satisfy the minimum. Eight fake ones are not.

## Data safety and privacy

Fill this in Play Console from the app as it is today. Do not tick a row the code does not do.

Account deletion does not exist for a customer or a partner. `deleteById` only removes an admin account when saving the second factor fails during provisioning (`apps/api/src/auth/admin.ts`). There is no delete control in the app or on `/privacy`. Answer **no** to “users can request that their data be deleted”. Do not paste a deletion URL.

| Question                                 | Answer                                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Does the app collect or share user data? | Yes.                                                                                                                                            |
| Is data sold?                            | No.                                                                                                                                             |
| Is data used for advertising?            | No. The Android app has no analytics SDK.                                                                                                       |
| Is data encrypted in transit?            | Yes only when the API the build calls is HTTPS. The default `EXPO_PUBLIC_API_URL` is `http://localhost:4000`. Do not answer yes for that build. |
| Can users request account deletion?      | No.                                                                                                                                             |

| Data                                | What the app actually does                                                                                                                                                                                                      | Required?                               | Shared?                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phone number                        | The account. A login code is sent to it. Booking messages can go to that number.                                                                                                                                                | Yes, to have an account                 | Not sold. Partner screens in this repo do not show the customer’s phone. The customer can call or WhatsApp the shop when the listing has a shop phone. |
| Name                                | Stored. A new customer is saved as the name “Customer” and is not asked to type a personal name. A partner types a shop name, which is public on the listing.                                                                   | Shop name, to register a partner        | Shop name is public.                                                                                                                                   |
| User id                             | Mongo account id on bookings and documents.                                                                                                                                                                                     | Yes                                     | Kept with the booking.                                                                                                                                 |
| Purchase history                    | Booking-fee amount in paise, Razorpay order id, payment id, and refund id. Card and UPI numbers are not stored in DriveKhom.                                                                                                    | Yes, to pay the fee                     | Razorpay processes the checkout inside the app. Declare that share from Razorpay’s own notice when you fill the form.                                  |
| Precise location                    | Only after “Use my location”, or when SOS is sent on a trip. SOS sends latitude and longitude to the shop and to DriveKhom admins.                                                                                              | No                                      | SOS is shared with that shop and with admins.                                                                                                          |
| Photos                              | Licence, public listing photos, and pickup, return, and damage photos.                                                                                                                                                          | Licence and trip photos for those steps | Listing photos are public. Trip photos stay on the booking.                                                                                            |
| Identity documents                  | Driving licence, and the shop’s rental licence, RC, permit, insurance, fitness, and pollution certificate. A licence upload stores consent. Opening a file uses a short-lived link and writes an audit row (`document.access`). | Yes, for approval                       | The file is not public. Admin, or the owner, can open it.                                                                                              |
| Reviews                             | One review after a completed trip.                                                                                                                                                                                              | No                                      | Shown as that review. Nothing is published that was not left after a completed trip.                                                                   |
| Device id                           | Expo push token, only if the person allows booking alerts.                                                                                                                                                                      | No                                      | Sent to Expo so the notification can be delivered.                                                                                                     |
| SMS inbox, contacts, advertising id | Not collected. The app does not read the SMS inbox.                                                                                                                                                                             |                                         | Do not declare these.                                                                                                                                  |

Privacy policy URL: the live `https` origin plus `/privacy`, after `SITE_URL` is that origin. Do not enter `http://localhost:3000/privacy`.

## Closed testing before production

Personal Play Console accounts created after 13 November 2023 must pass a closed test before production. Source, fetched 27 November 2026: [App testing requirements for new personal developer accounts](https://support.google.com/googleplay/android-developer/answer/14151465).

> Developers with personal accounts created after November 13, 2023, must run a closed test for their app with a minimum of 12 testers who have been opted in continuously for at least 14 days. When you meet these criteria, you can apply for production access on the Dashboard in Play Console to distribute your app on Google Play.

The same page says at least 12 testers must still be opted in when you apply, and they must have been opted in continuously for the preceding 14 days. Testers who opt out before 14 consecutive days do not count. If they opt out and opt back in, the 14 days start again.

| Track            | What the page says                                                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Internal testing | Optional. A small trusted group. No minimum tester count. Does not unlock production.                                                                                                            |
| Closed testing   | Required before you apply for production. Available after app setup is complete. 12 opted-in testers for 14 continuous days.                                                                     |
| Open testing     | Available only after production access.                                                                                                                                                          |
| Production       | Apply from the Dashboard with Apply for production. Answer the questions about the closed test, the app, and production readiness. Review usually takes seven days or less, and can take longer. |

Tell testers they must stay opted in for 14 days. Keep a note of the feedback. The application asks you to summarise it.
