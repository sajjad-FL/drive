# DriveKhom

Vehicle rental booking for Kokrajhar. Customers book from verified local rental partners. Catalogue: scooters, bikes, and cars. `CARS_ENABLED` in `packages/shared` sets the default, and `Settings.carsEnabled` is the live switch an admin can turn off.

## Requirements

- Node.js 24 or newer (this repo is developed on the current Node 24+ line)
- pnpm 10.34.9 (`npm install -g pnpm@10.34.9`)
- MongoDB Atlas, or a local MongoDB replica set, to boot the API

## Setup

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

Each app has its own settings file and reads no other:

| App | File | Holds |
| --- | --- | --- |
| API | `apps/api/.env` | MongoDB, auth secrets, Razorpay, R2, OTP limits, `PORT`, `CORS_ORIGINS` |
| Website | `apps/web/.env.local` | `API_URL`, `SITE_URL`, `AUTH_ACCESS_SECRET`, `REVALIDATE_SECRET`, `NEXT_PUBLIC_*` |
| Mobile | `apps/mobile/.env` | `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_MAPBOX_TOKEN`, `EXPO_PUBLIC_EAS_PROJECT_ID`, `SITE_URL` |

In `apps/api/.env`, set `MONGODB_URI` and generate the auth secrets shown in the example. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; the key secret and the webhook secret stay on the server. Copy `AUTH_ACCESS_SECRET` and `REVALIDATE_SECRET` into `apps/web/.env.local` with the same values. Point `API_URL` and `EXPO_PUBLIC_API_URL` at the API's `PORT`. Everything in `apps/mobile/.env` ends up inside the app, so it holds no secrets. Commit none of these files; commit only the `.env.example` files.

## Scripts

| Command                                     | What it does                           |
| ------------------------------------------- | -------------------------------------- |
| `pnpm dev`                                  | API, web, and Expo together            |
| `pnpm --filter @drivekhom/api dev`          | API on port 4000                       |
| `pnpm --filter @drivekhom/web dev`          | Web on port 3000                       |
| `pnpm --filter @drivekhom/mobile dev`       | Expo Router app                        |
| `pnpm check-types`                          | Typecheck every package                |
| `pnpm lint`                                 | Lint every package                     |
| `pnpm test`                                 | Shared schema tests and API tests      |
| `pnpm --filter @drivekhom/api seed`         | Load 3 Kokrajhar test partners         |
| `pnpm --filter @drivekhom/api create-admin` | Create an admin (script only)          |
| `pnpm --filter @drivekhom/api expiry-check` | Warn and hide expired documents        |
| `pnpm --filter @drivekhom/api reconcile-payments` | Compare a day's Razorpay payments with the ledger |
| `pnpm --filter @drivekhom/api jobs` | Run due booking jobs once |
| `pnpm build`                                | Build shared, the API, and the web app |
| `pnpm format`                               | Format with Prettier                   |

Turborepo builds `@drivekhom/shared` before the apps that import it.

## Try the API

The API refuses to listen until MongoDB connects.

```powershell
pnpm --filter @drivekhom/api dev
```

```powershell
curl http://localhost:4000/health
```

A healthy process responds with `status: "ok"` and `db: "connected"`. Tests do not need a database: they call the Express app in process.

The API listens on `PORT` from `apps/api/.env` (4000 in the example). If another app already uses that port, change `PORT` there, `API_URL` in `apps/web/.env.local`, and `EXPO_PUBLIC_API_URL` in `apps/mobile/.env`, add the web and Expo origins to `CORS_ORIGINS`, and use the new port in the `curl` examples below.

## Sign in

Customers and partners sign in with a phone number. The API texts a 6-digit code that expires after 5 minutes. Development prints that code in the API terminal. Production does not, until a real SMS provider implements `SmsSender`. A new phone becomes a customer. An existing partner phone stays a partner. Nothing in the HTTP API can create an admin.

```powershell
curl.exe -X POST http://localhost:4000/auth/otp/request -H "Content-Type: application/json" -d "{\"phone\":\"+919876543210\"}"
```

Read the code from the API terminal, then:

```powershell
curl.exe -X POST http://localhost:4000/auth/otp/verify -H "Content-Type: application/json" -d "{\"phone\":\"+919876543210\",\"code\":\"123456\",\"client\":\"mobile\"}"
```

`client: "web"` returns the access token in JSON and sets `dk_refresh` as an httpOnly, Secure, SameSite=None cookie on `/auth`. The web app sends it with `credentials: "include"`. `client: "mobile"` returns the refresh token in JSON so the Expo app can store it in SecureStore. Refresh tokens rotate. Reusing an old one revokes that login. Access tokens last 15 minutes.

Admins are created with the script, then sign in with the SMS code and an authenticator code:

```powershell
pnpm --filter @drivekhom/api create-admin -- --phone +919876543210 --name "Ada Admin"
```

The script prints an `otpauth://` URL once. If that phone already has an account, the script stops and leaves the account as it is.

## Partners, documents, and photos

A signed-in customer registers a shop with `POST /partners`. The account then acts as a partner and can add pickup points, scooters and bikes, and calendar blocks. Cars stay off until `carsEnabled` is turned on in Settings. An edit sends the vehicle back to review. Private papers (driving licence, rental licence, RC, permit, insurance, fitness, PUC) upload straight to the private R2 bucket with a 5-minute presigned PUT. The signature includes the content type and the file size. Saving the document checks the stored object and rejects a mismatch. Opening a document writes an audit log.

Vehicle photos are processed on the server: location data is removed, and widths 480, 960, and 1440 are written to the public photo bucket. Those URLs use `PUBLIC_PHOTO_BASE_URL`, not the R2 S3 host. Presigned URLs always use `R2_ENDPOINT` (`*.r2.cloudflarestorage.com`). On startup the API sets both buckets' CORS to `CORS_ORIGINS` only.

Admins approve or reject a user, partner, vehicle, or document with a reason. Each decision is written to the audit log.

Once a day:

```powershell
pnpm --filter @drivekhom/api expiry-check
```

The job reads `documentWarnDays` from Settings (30 and 7 by default), notifies the owner, and hides a vehicle when an approved required paper has expired.

## Search

`GET /search` takes `pickupAt` and `returnAt` as UTC instants. Send `latitude` and `longitude`, or `locality` (`Kokrajhar`, `JD Road`, `Station Road`, `Tengapara`). Optional filters are `type`, `minPricePerDayPaise`, `maxPricePerDayPaise`, and `partnerId`. `sort` is `nearest` (default), `price`, or `rating`.

Distance is straight-line kilometres from a `$geoNear` on the pickup point. A vehicle is omitted when the partner or the vehicle is not approved, a required paper does not last past the return, or a booking, calendar block, or active lock overlaps the trip. The gap between bookings comes from `bookingGapMinutes` on Settings. `GET /vehicles/:id` and `GET /partners/:id` return the public shop and vehicle. They do not return papers.

```powershell
curl.exe "http://localhost:4000/search?pickupAt=2026-12-01T04:00:00.000Z&returnAt=2026-12-01T12:00:00.000Z&locality=Station%20Road&sort=nearest"
```

Seed data is fake and marked `isTestData`. It upserts 3 partners and 10 scooters and bikes around Kokrajhar. Re-running it refreshes those rows and does not reset a Settings row you have already changed.

```powershell
pnpm --filter @drivekhom/api seed
```

## Layout

- `apps/api` — Express 5, phone OTP login, Helmet, CORS, rate limit, request logs, MongoDB
- `apps/web` — Next.js 16 App Router and Tailwind
- `apps/mobile` — Expo SDK 58, Expo Router, customer and partner modes in one app
- `packages/shared` — roles, booking statuses, vehicle types, paise, Zod schemas

Booking status changes go through one state machine. Money is integer paise. Stored times are UTC and screens use `Asia/Kolkata`.

## Book

`POST /bookings/quote` and `POST /bookings` take a vehicle, pickup, and return. Add `delivery` with a latitude and longitude when the scooter should be brought to the customer; otherwise they collect it at the shop. The response lists rent, delivery, the booking fee paid now, the balance paid to the partner at pickup, and the refundable deposit. The fee and the per-kilometre delivery rate come from Settings. The booking stores that price.

Creating a booking runs in a MongoDB transaction. It writes a `SlotLock` for that vehicle and time. The lock index is unique, so a second booking of the same slot fails. Overlapping times, including the gap from `bookingGapMinutes`, are refused too. The vehicle stays on `PAYMENT_PENDING` until Razorpay confirms the booking fee. `POST /bookings` creates the Razorpay order on the server for that fee only and returns `razorpay.keyId`, `razorpay.orderId`, and `razorpay.amountPaise`. The checkout signature can be checked with `POST /bookings/:id/payment/verify`, which does not confirm the booking. `POST /webhooks/razorpay` is the source of truth: a verified `payment.captured` moves the booking to `REQUESTED` while the hold is open. The same event received twice does nothing the second time. If the money arrives after the hold has expired, the booking is expired and the fee is refunded. `payment.failed` leaves the booking on hold. An admin can refund part or all of the captured fee with `POST /admin/bookings/:id/refunds`. A partner reject refunds the whole fee. Once a day:

```powershell
pnpm --filter @drivekhom/api reconcile-payments
```

That compares the previous Kolkata day's captured payments and refunds with Razorpay. Pass `--date=YYYY-MM-DD` for another day. Then a partner can accept or reject:

```powershell
curl.exe -X POST http://localhost:4000/bookings/quote -H "Authorization: Bearer ACCESS_TOKEN" -H "Content-Type: application/json" -d "{\"vehicleId\":\"VEHICLE_ID\",\"pickupAt\":\"2026-12-01T04:00:00.000Z\",\"returnAt\":\"2026-12-01T12:00:00.000Z\"}"
```

```powershell
curl.exe -X POST http://localhost:4000/bookings/BOOKING_ID/accept -H "Authorization: Bearer PARTNER_TOKEN" -H "Content-Type: application/json" -d "{\"reason\":\"Ready at 9:30\"}"
```

Rejecting refunds the booking fee and releases the slot. A customer cannot accept, and a partner cannot accept another shop's booking.

The API keeps booking jobs in MongoDB and runs them about every 15 seconds. Restarting the process does not drop a job that has not finished. Unpaid locks are released when `paymentHoldMinutes` ends. An unanswered request expires at `acceptBy`, which already waits for the shop to open, and the booking fee is refunded. A confirmed booking reminds the customer and the partner `pickupReminderHours` before pickup and asks the partner to confirm the vehicle is ready. If they have not confirmed `readyReplyMinutes` later, admins are told. No handover within `noShowAfterHours` of pickup becomes `NO_SHOW` and the fee is kept. A return that is still out warns the rider, the partner, and the next customer. Push and SMS use the same templates. Register a device with `POST /notifications/push-token` and confirm a vehicle with `POST /bookings/BOOKING_ID/ready`. One pass, without waiting for the timer:

```powershell
pnpm --filter @drivekhom/api jobs
```

After the partner accepts, the customer asks for the handover code with `POST /bookings/BOOKING_ID/handover-code`. The partner uploads at least `handoverPhotoMin` private photos through `POST /uploads/documents`, confirms the original licence was seen, records the odometer, fuel, and the balance and deposit from the booking, then submits that code to `POST /bookings/BOOKING_ID/handover`. The status becomes `ON_TRIP`.

On the way back the partner posts photos, the odometer, fuel, and any damage items to `POST /bookings/BOOKING_ID/return`. Extra kilometres and the late fee use the rates saved on the booking. The status becomes `RETURNED`. The customer reads `GET /bookings/BOOKING_ID/bill`, then either accepts it and confirms the deposit refund, or disputes it:

```powershell
curl.exe -X POST http://localhost:4000/bookings/BOOKING_ID/bill -H "Authorization: Bearer ACCESS_TOKEN" -H "Content-Type: application/json" -d "{\"decision\":\"accept\",\"depositRefundConfirmed\":true}"
```

Accepting moves the booking to `COMPLETED`. Disputing moves it to `DISPUTED`.

A customer cancels with `POST /bookings/BOOKING_ID/cancel`. `fullRefundCancelHours` before pickup refunds the whole booking fee. Later, `lateCancelKeepFeeBps` of the fee is kept. A partner cancel after confirmation refunds the fee, issues a coupon for that fee, and warns the partner. One free date change is `POST /bookings/BOOKING_ID/date` at least `freeDateChangeMinHours` before pickup, and only when the vehicle is free and the locked price stays the same.

`POST /bookings/BOOKING_ID/extension` lengthens the trip when the vehicle is free. The extra booking fee is paid before the return time moves. A breakdown with a location and a photo is `POST /bookings/BOOKING_ID/breakdown`. The partner calls within `breakdownCallMinutes`. After `breakdownFixHours`, the partner assigns `POST /bookings/BOOKING_ID/replacement` or refunds unused time with `POST /bookings/BOOKING_ID/unused-refund`.

`POST /bookings/BOOKING_ID/sos` shares the location with the partner and admins and sets `INCIDENT`. The app SOS screen shows 112 and 108. A dispute with evidence photos is `POST /bookings/BOOKING_ID/disputes`. An admin decides it with `POST /admin/bookings/BOOKING_ID/dispute`. A review is `POST /bookings/BOOKING_ID/review` after `COMPLETED`, one per booking.
