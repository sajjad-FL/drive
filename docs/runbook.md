# DriveKhom launch runbook

Prices below were read from the linked official pages on Friday 27 November 2026. Amounts are in US dollars unless the page says otherwise. Tax is not included unless the page says it is. Where a page does not publish a number, this runbook says so. No host, cluster, bucket, database user, or monitoring account was created. Nothing was billed.

## Decide this before anything is created

Which host, which Atlas tier, and which error and uptime tool should be created?

The choice is among the options in this runbook. Staging and production stay separate for Mongo, R2, Mapbox, `SITE_URL`, and `CORS_ORIGINS`. Cars are on; `carsEnabled` is the live switch.

## 1. Hosting near Kokrajhar

Run the API and the web app as two services. Both public URLs are HTTPS. The API listens on `PORT`. `GET /health` is the check.

A small launch fits a 1 GB API process and a separate web process. The figures below are the published monthly compute price for one instance, so two instances cost twice that, before tax, bandwidth overage, disks, and backups.

| Host | Where | API, per month | Web, per month | HTTPS |
| --- | --- | --- | --- | --- |
| DigitalOcean Basic Droplet, 1 GiB, 1 vCPU, 25 GiB SSD, 1,000 GiB transfer | Bangalore datacenter | $6.00 | $6.00 | Not included in the droplet price. A Let's Encrypt certificate is free. |
| Akamai shared CPU Nanode, 1 GB, 1 CPU, 25 GB, 1 TB transfer | Mumbai (`ap-west`, `in-bom-2`) | $5.00 | $5.00 | Not included in the VM price. A Let's Encrypt certificate is free. |
| Render web service, 0.5 CPU, 512 MB, plan `0.5c-512mb` | Singapore. No India region is published. | $7 | $7 | Managed TLS is included and free. HTTP is redirected to HTTPS. |
| Fly.io `shared-cpu-1x`, 1 GB | Singapore price is published. Mumbai (`bom`) exists, and its machine price is not in the pricing table. | See notes | See notes | First 10 single-hostname certificates are free, then $0.10 per month each. |

### DigitalOcean

[Droplet pricing](https://www.digitalocean.com/pricing/droplets) lists Basic Droplets at $4.00 per month (512 MiB) and $6.00 per month (1 GiB). Billing is per second with a 60 second or $0.01 minimum, capped at the monthly price. The page does not print a separate Bangalore price.

[Droplets product page](https://www.digitalocean.com/products/droplets) says DigitalOcean has a datacenter in Bangalore, India.

The droplet line does not include a certificate. [Let's Encrypt](https://letsencrypt.org/about/) says anyone who owns a domain can obtain a trusted certificate at zero cost. Terminate TLS on the droplet (or a proxy in front of it) and serve the API and the web app only over HTTPS. `apps/api/src/app.ts` sets `trust proxy` to 1, so put one proxy hop in front of the API, not two.

### Akamai (Linode)

[Cloud CPU pricing](https://www.akamai.com/cloud/pricing/cpu) lists Nanode 1 GB at $5.00 per month and $0.0075 per hour, with 1 GB RAM, 1 CPU, 25 GB storage, and 1 TB transfer. The page says pricing for some plans differs by region.

[The Linode types API](https://api.linode.com/v4/linode/types) publishes region price overrides for that Nanode only for Jakarta (`id-cgk`, $6.00 per month) and Sao Paulo (`br-gru`, $7.00 per month). Mumbai is not in that override list.

[The regions API](https://api.linode.com/v4/regions) lists `ap-west` (Mumbai, IN) and `in-bom-2` (Mumbai 2, IN), both status `ok`. Chennai (`in-maa`) is also listed.

HTTPS is the same as a droplet: the VM price is not a certificate. Use a Let's Encrypt certificate at zero cost and serve only HTTPS.

### Render

[Render pricing](https://render.com/pricing) lists the workspace Hobby tier at $0 per month plus compute. The compute row "Less than 1 CPU", 512 MB, plan `0.5c-512mb`, is $7 per month. A free compute row is $0 per month and 512 MB. The page says free compute has usage limits and is for exploring. Use the $7 instance for the API so Razorpay webhooks are not sitting on the free plan. The same page lists automatic TLS and HTTPS only on every tier, including Hobby.

[Regions](https://render.com/docs/regions) are Oregon, Ohio, Virginia, Frankfurt, and Singapore. Singapore is the published region nearest Kokrajhar. An India region is not on that page.

[Managed TLS](https://render.com/docs/tls) says certificates are fully managed and free, including the `onrender.com` hostname and custom domains, and that HTTP is redirected to HTTPS.

### Fly.io

[Fly resource pricing](https://docs.fly.io/about/pricing) says machine prices in the main table are for Ashburn (`iad`) and Secaucus (`ewr`). A `shared-cpu-1x` machine with 1 GB RAM there is $6.70 per month for 30 days of continuous runtime. The same page's worked example prices one `shared-cpu-1x` 1 GB machine in Singapore (`sin`) at $8.50 per month. It does not print a Mumbai (`bom`) machine price. Do not treat $6.70 or $8.50 as the Mumbai price.

[Fly's region list](https://fly.io/blog/the-region-consolidation-project/) includes Mumbai, India (`bom`).

Certificates on that pricing page: the first 10 single-hostname certificates are free, then $0.10 per month per hostname. A wildcard is $1 per month.

## MongoDB Atlas, Mumbai replica set

DriveKhom booking writes use `session.withTransaction` in `apps/api/src/domain/booking-mongo.ts`. The database has to be a replica set that accepts a multi-document transaction. Use a separate cluster for staging and for production. One free cluster per project cannot hold both safely.

### Published cluster prices

From [MongoDB pricing](https://www.mongodb.com/pricing), read on 27 November 2026:

| Tier | What the page lists | Price on that page |
| --- | --- | --- |
| M0 free cluster | 512 MB storage, shared RAM, shared vCPU | Free forever |
| M2 | 2 GB, shared | $9 per month |
| M5 | 5 GB, shared | $25 per month |
| Flex | Usage based, 0–100 operations/second base, up to 500 | $0.0110 per hour, $8.00 per month at the base tier for 30 days of continuous use. The page says a month can cost from $8 to $30. |
| M10 dedicated, AWS | 10–128 GB storage, 2 GB RAM, 2 vCPUs | $0.08 per hour |

The pricing page says the dedicated price is a base price and that the real price varies by configuration and location. A Mumbai monthly total for M10 is not published. Do not multiply $0.08 by 730 and call that the Mumbai price.

The Mumbai figure on that same pricing page, $0.0522 per GB per month, is Atlas Data Lake in `ap-south-1`. It is not the cluster price.

The free tier, from the pricing FAQ and [free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/):

- 512 MB storage, 32 MB sort memory, 100 operations per second.
- 500 connections.
- 10 GB in and 10 GB out per rolling seven days.
- Replication factor is 3 nodes and cannot be changed. It is a replica set.
- One free cluster per project.
- Atlas may pause it after 30 days with zero connections.
- MongoDB 8.0. You cannot pick the version.

### Does the free tier support transactions?

[Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) and [unsupported commands](https://www.mongodb.com/docs/atlas/unsupported-commands) do not say that multi-document transactions are blocked, and they do not say that they are allowed. `commitTransaction` is not in the unsupported-command tables. [Transaction production considerations](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/) say a standalone does not support transactions and a replica set does. The free cluster is a replica set. That is not a published yes for the free tier.

[Flex limitations](https://www.mongodb.com/docs/atlas/reference/flex-limitations/) also do not mention transactions. Flex does not support continuous backup or point-in-time restore. The page says to use a dedicated cluster for that, and dedicated nodes start at M10.

Before choosing M0 or Flex, open a transaction on that cluster and commit a write of two documents. If it fails, the launch tier is dedicated M10 or larger. Do not point production at a tier that rejects `withTransaction`.

### Backups

Three official statements, and they are not the same:

- The pricing FAQ says backup services are not available for the free tier.
- [Additional services](https://www.mongodb.com/docs/atlas/billing/additional-services/) says free-cluster backups are a private preview: $0.10 per day for each free cluster with backups enabled, capped at $3.00 per month per cluster. Daily snapshots, the last four kept. Pausing the cluster pauses the backup bill.
- [Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) describe the same private preview (daily snapshot, up to four retained) and do not repeat the price.

Treat $0.10 per day as a preview price that may not be offered when the cluster is created. If the project has no snapshots, the free tier has no rollback.

[Cluster configuration costs](https://www.mongodb.com/docs/atlas/billing/cluster-configuration-costs/) bill dedicated Cloud Backup per GB per month: AWS $0.14 to $0.19, Azure $0.34 to $0.65, Google Cloud $0.08 to $0.12. The Mumbai rate inside the AWS range is not published. The bill is shown as GB-days. This section does not apply to the free tier.

Flex takes one daily snapshot and does not support on-demand snapshots, custom policies, or point-in-time restore. A separate Flex backup price is not published.

Continuous backup is described on the pricing FAQ as an add-on with point-in-time restore. A single oplog price is not published on the pages read for this runbook.

## Cloudflare R2

From [R2 pricing](https://developers.cloudflare.com/r2/pricing/). Standard storage is the class to use. Infrequent Access has no free tier and a 30 day minimum.

| Item | Price | Free tier, per month, Standard only |
| --- | --- | --- |
| Storage | $0.015 per GB-month | 10 GB-month |
| Class A operations (write and list, including `PutObject`) | $4.50 per million requests | 1 million requests |
| Class B operations (read, including `GetObject`) | $0.36 per million requests | 10 million requests |
| Egress to the internet | Free | Free |
| Buckets | First 100,000 included, then $0.10 per extra bucket per month | Included |

Cloudflare rounds up to the next billing unit. 1.1 GB-month is billed as 2 GB-month. 1,000,001 Class A operations are billed as 2 million. Delete is free. The free tier is per account, not per bucket, and it does not cover Infrequent Access.

### Four buckets

Create these names when an account is approved. Do not create them as part of writing this runbook.

| Environment | Private, ID documents | Public, catalogue photos |
| --- | --- | --- |
| Staging | `staging-private` | `staging-public` |
| Production | `production-private` | `production-public` |

Use two R2 API tokens. The staging token can touch only the two staging buckets. The production token can touch only the two production buckets. `R2_ENDPOINT` is `https://<accountid>.r2.cloudflarestorage.com`. The account id is in the hostname, so treat the endpoint as a secret and keep a different access key pair per environment.

Private buckets have no public website and no `r2.dev` domain. ID documents are read with a presigned URL. `PRESIGN_TTL_SECONDS` defaults to 300. The URL is not logged.

Public buckets are read through `PUBLIC_PHOTO_BASE_URL`, an `https` origin on our own hostname. `apps/api/src/config/env.ts` rejects an `r2.cloudflarestorage.com` photo host. Staging and production use different photo hostnames. Leave `NEXT_PUBLIC_IMAGE_ZONE` empty until image transformations are turned on for that host.

## Mapbox

The map token in the client is a public token (`pk.`). It is still restricted per environment. Do not put a secret token in `NEXT_PUBLIC_MAPBOX_TOKEN` or `EXPO_PUBLIC_MAPBOX_TOKEN`. Those values are compiled into the site and the app.

From [Token management](https://docs.mapbox.com/accounts/guides/tokens/):

- A URL restriction allows the token only for billable requests that originate from the URLs you list. Other URLs get `403`.
- It supports requests that send a `Referer` header, and Mapbox GL JS 0.53.1 or newer, up to 100 URLs.
- It does not support the default public token, wildcards, IP addresses, or requests from mobile applications built with the Mapbox Maps or Navigation SDKs.
- `localhost` is blocked unless `localhost` is on that token's list. Use a separate local token, not the production token.

From [the Tokens API](https://docs.mapbox.com/api/accounts/tokens/): URL restrictions are not compatible with Mapbox native SDKs. Adding a URL restriction makes that token unusable by a mobile application. Keep a separate token for mobile.

What a native app cannot restrict: the URL allowlist. The installed app does not send a browser `Referer`, and Mapbox will reject a URL-restricted token from the native SDK. Anyone who extracts `EXPO_PUBLIC_MAPBOX_TOKEN` from the app binary can use that unrestricted public token. Do not reuse the web token in the app, and do not add the web origin to the mobile token (that would break the app). A Mapbox usage price was not collected for this runbook.

Use three public tokens:

| Token | URL restriction |
| --- | --- |
| Staging web, `NEXT_PUBLIC_MAPBOX_TOKEN` on staging | The staging site hostname only |
| Production web, `NEXT_PUBLIC_MAPBOX_TOKEN` on production | The production site hostname only |
| Mobile, `EXPO_PUBLIC_MAPBOX_TOKEN` | None. A URL list cannot be applied. |

## Error tracking and uptime

Pick one. Creating the account is a later step. Do not send ID documents, phone numbers, OTP codes, or tokens to it.

### Sentry

[Sentry pricing](https://sentry.io/pricing/), Developer plan: $0. One user. Email alerts. 10 custom dashboards. The plan comparison on that page, in the one-user column, lists logs 5 GB, tracing 5 million spans, 50 replays, 1 uptime monitor, 1 cron monitor, attachments 1 GB, 100 builds, and 30-day lookback. The Developer error quota is not printed as a number on that page. Do not assume one.

The paid Team plan on the same page is $26 per month when billed annually and includes 50,000 errors per month. Extra errors on Team are priced from $0.0003625 each in the 50k–100k band.

[Sentry billing docs](https://docs.sentry.io/pricing/) say every plan includes one cron monitor and one uptime monitor. Extra uptime monitors on a paid plan are $1.00 each through pay-as-you-go. Pay-as-you-go is not on the Developer plan, so a second uptime monitor is a paid plan. One monitor can cover either staging or production, not both, until that changes.

### Better Stack

[Better Stack pricing](https://betterstack.com/pricing.md), free tier, $0 per month, labelled for personal projects:

- 10 monitors and heartbeats, 1 status page
- 100,000 exceptions per month
- 5,000 session replays
- 3 GB of logs retained for 3 days
- 3 GB of traces retained for 3 days

[The uptime page](https://betterstack.com/uptime.md) says 10 monitors, 10 heartbeats, and a status page with 3-minute checks are free. The pricing card says "10 monitors & heartbeats", which can be read as one pool. Confirm the split in the product before relying on 10 of each.

[Check frequency](https://betterstack.com/docs/uptime/check-frequency/) says free plans start at 3 minutes and paid plans go down to 30 seconds.

The free tier is described as personal projects. If that excludes this launch, it is not the production tool.

### UptimeRobot

[UptimeRobot pricing](https://uptimerobot.com/pricing/), Free plan: $0 per month. 50 monitors. 5 minute interval. HTTP, port, ping, and keyword monitors. The comparison table says login seats are not available on Free.

[Who should use the free plan](https://help.uptimerobot.com/en/articles/11604710-who-should-use-uptimerobot-s-free-plan) says the free plan can be used for commercial projects and that no credit card is required. Checks faster than 5 minutes are a paid plan (Solo starts at 60 seconds).

UptimeRobot is an uptime check, not an error tracker. Pair it with Sentry or Better Stack only after those quotas are accepted. Two free uptime tools are not required.

Suggested checks, once a tool is chosen: `GET` the web origin, and `GET <api origin>/health`. Expect HTTP 200. Do not point a public monitor at a document URL.

## 2. Environment variables

`apps/api/src/config/env.ts` accepts `NODE_ENV` of `development`, `test`, or `production` only. Deployed staging uses `NODE_ENV=production`. Staging and production differ by the values, not by that enum. The template is `.env.example`. The filled file stays on the host. It is not committed.

Generate each secret on the host. Staging secrets are not copies of production secrets. `AUTH_ACCESS_SECRET`, `AUTH_OTP_PEPPER`, and `AUTH_REFRESH_PEPPER` are at least 32 characters. `AUTH_ENCRYPTION_KEY` is 32 bytes, base64.

| Variable | Class | Staging | Production |
| --- | --- | --- | --- |
| `NODE_ENV` | Config | `production` | `production` |
| `PORT` | Config | The host's port | The host's port |
| `MONGODB_URI` | Secret | Staging cluster URI | Production cluster URI |
| `CORS_ORIGINS` | Config | The staging web origin, `https`, no trailing path | The production web origin, `https`, no trailing path |
| `LOG_LEVEL` | Config | `info` | `info` |
| `RATE_LIMIT_WINDOW_MS` | Config | `900000` unless a setting change is deliberate | Same |
| `RATE_LIMIT_MAX` | Config | `100` unless a setting change is deliberate | Same |
| `AUTH_ACCESS_SECRET` | Secret | Unique | Unique |
| `AUTH_OTP_PEPPER` | Secret | Unique | Unique |
| `AUTH_REFRESH_PEPPER` | Secret | Unique | Unique |
| `AUTH_ENCRYPTION_KEY` | Secret | Unique | Unique |
| `OTP_TTL_MS` | Config | `300000` | `300000` |
| `OTP_MAX_ATTEMPTS` | Config | `5` | `5` |
| `OTP_MAX_SENDS` | Config | `3` | `3` |
| `OTP_RESEND_INTERVAL_MS` | Config | `60000` | `60000` |
| `OTP_SEND_WINDOW_MS` | Config | `900000` | `900000` |
| `OTP_IP_LIMIT` | Config | `20` | `20` |
| `AUTH_ACCESS_TTL_SECONDS` | Config | `900` | `900` |
| `AUTH_REFRESH_TTL_SECONDS` | Config | `2592000` | `2592000` |
| `AUTH_MFA_TTL_SECONDS` | Config | `300` | `300` |
| `R2_ENDPOINT` | Secret | Staging account endpoint | Production account endpoint, or the same account with the production token |
| `R2_ACCESS_KEY_ID` | Secret | Staging token | Production token |
| `R2_SECRET_ACCESS_KEY` | Secret | Staging token | Production token |
| `R2_PRIVATE_BUCKET` | Config | `staging-private` | `production-private` |
| `R2_PUBLIC_BUCKET` | Config | `staging-public` | `production-public` |
| `PUBLIC_PHOTO_BASE_URL` | Public | `https` staging photo origin | `https` production photo origin |
| `PRESIGN_TTL_SECONDS` | Config | `300` | `300` |
| `MAX_UPLOAD_BYTES` | Config | `10485760` | `10485760` |
| `RAZORPAY_KEY_ID` | Public | Test mode key | Live mode key |
| `RAZORPAY_KEY_SECRET` | Secret | Test mode secret | Live mode secret |
| `RAZORPAY_WEBHOOK_SECRET` | Secret | Test webhook secret | Live webhook secret |
| `SITE_URL` | Public | Staging web origin | Production web origin |
| `API_URL` | Server config | Staging API origin, `https` | Production API origin, `https` |
| `WEB_ORIGIN` | Public | Staging web origin | Production web origin |
| `REVALIDATE_SECRET` | Secret | Unique | Unique |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Public | Staging web token, URL-restricted | Production web token, URL-restricted |
| `NEXT_PUBLIC_IMAGE_ZONE` | Public | Empty until transformations exist | Empty until transformations exist |
| `EXPO_PUBLIC_MAPBOX_TOKEN` | Public, baked into the app | Mobile token, no URL restriction | A separate mobile token if the store build is different. No URL restriction. |
| `EXPO_PUBLIC_API_URL` | Public, baked into the app | Staging API origin for internal builds | Production API origin for the store build |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | Public | Empty until the EAS project exists | The EAS project id once it exists |
| `ANDROID_SHA256_CERT_FINGERPRINT` | Config | Empty until the signing cert exists | The release cert fingerprint once it exists |
| `APPLE_TEAM_ID` | Config | Empty until the Apple team exists | The team id once it exists |

`CORS_ORIGINS` is not `SITE_URL` with a different path. Web refresh sends `Origin`, and `apps/api/src/routes/auth.ts` returns 403 when that origin is missing from `CORS_ORIGINS`. Staging CORS does not list the production origin. Production CORS does not list the staging origin.

`SITE_URL` is the canonical web origin (`apps/web/lib/seo.ts`). It matches the staging or production site, and it matches `CORS_ORIGINS` for that environment.

Razorpay test mode is staging only. Live mode is production only. The key id is returned to the client. The key secret and the webhook secret stay on the API. The webhook URL is `https://<that environment's API origin>/webhooks/razorpay`, and the webhook secret is the one for that mode. A live payment must not hit the staging API.

`EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` are public. Anyone can read them from the app or the site. Secrets in that table never use a `NEXT_PUBLIC_` or `EXPO_PUBLIC_` name.

When an error tracker is chosen, its DSN is a secret on the host. It is not in git, and it is not added to `env.ts` until the tool is selected.

## 3. HTTPS and the API refresh cookie

`apps/api/src/auth/cookies.ts` sets the web refresh cookie `dk_refresh` with `HttpOnly`, `Secure`, `SameSite=None`, and `Path=/auth`. The flag is always `Secure`. It is not turned off in staging.

Browsers reject a `SameSite=None` cookie that is not `Secure`. They also ignore a `Secure` cookie set by an `http` URL, apart from `localhost`. The public API origin in staging and production is `https`. The public web origin is `https`. An `http` API will not keep this cookie in a browser.

`SameSite=None` is what lets the browser send the cookie on a cross-site call to the API. That only works when both sides are HTTPS, CORS allows the web origin, and credentials are allowed. CORS in `apps/api/src/app.ts` uses `credentials: true` and the configured origins.

Web refresh for `client: "web"` reads the cookie and requires an `Origin` in `CORS_ORIGINS`. The token is not in the JSON body for web. Mobile sends `refreshToken` in the body and does not use this cookie.

The Next.js app also stores `dk_access` and `dk_refresh` on the site (`apps/web/lib/session.ts`). Those use `SameSite=Lax` and `Secure` when `NODE_ENV` is `production`. That is why deployed staging still uses `NODE_ENV=production`. If the site is served over HTTPS and the web process is not in production mode, the browser will not keep a non-Secure cookie on that HTTPS site.

`trust proxy` is 1. The proxy terminates TLS and talks to Node over the private hop. Do not turn `Secure` off because the hop behind the proxy is HTTP.

## 4. Logs

`apps/api/src/http/logger.ts` writes method, path, and status. The path has no query string. It does not write the request body, headers, cookies, or the response `Set-Cookie`. Phone, OTP (`otp`, `totp`, and a short numeric `code`), tokens, document keys (`photoKey`, `photoKeys`, `damageKeys`, and the same family of names), and R2 signed URLs are removed from structured fields and from message strings.

The previous request serializer included response headers. `Set-Cookie` on web login is `dk_refresh`, so the refresh token would have been stored in the log. `apps/api/test/logger.test.ts` covers that.

Do not log request bodies to debug a payment or a login. `create-admin` still prints the phone once on the operator's terminal so the authenticator can be enrolled. That line is stdout for the person running the command. The logger call beside it does not keep the phone. Do not ship that terminal output to a log host.

ID document access stays on the access log the API already writes for those reads. That record does not include the object key or the signed URL.

## 5. Rollback

Keep the previous API image or git revision, and the previous web deployment, for each environment. Cars are on. `packages/shared/src/vehicle.ts` sets `CARS_ENABLED` to true, and `Settings.carsEnabled` defaults to true on a new database. An existing `Settings` document keeps its stored value until an admin changes it. Search and booking refuse a car while that flag is false.

### API

1. Deploy the previous API revision to the same environment.
2. Leave `MONGODB_URI`, R2, Razorpay, and `CORS_ORIGINS` on that environment's values.
3. `GET /health` returns 200 and `{ "status": "ok" }` before traffic stays on the new process.
4. Read `Settings` for key `default` and confirm `carsEnabled` is true.
5. If that revision already changed stored data, rolling the process back is not enough. Use the database steps.

### Web

1. Deploy the previous web revision.
2. `SITE_URL`, `API_URL`, and `NEXT_PUBLIC_MAPBOX_TOKEN` stay the ones for this environment.
3. A web rollback does not change whether cars can be booked. The flag is in the database, read by the API.

### A bad database change

1. Before the change, confirm a snapshot exists for this cluster. On M0, that is the private-preview backup, and it may be absent. If there is no snapshot, take a dump with a tool on a trusted machine and keep it off git. A change without a snapshot cannot be rolled back from Atlas.
2. Restore the snapshot to a new cluster. Do not overwrite the live cluster in place.
3. Point this environment's `MONGODB_URI` at the restored cluster and restart the API.
4. Confirm `carsEnabled` is true on the restored `Settings` document. An older snapshot may still hold false; set it to true in the admin desk.
5. Dedicated Cloud Backup can restore a snapshot. Point-in-time restore exists only where continuous backup is enabled, which the Flex and free docs do not offer as a normal feature. A Mumbai continuous-backup price is not published here.

## 6. Checklists

### Staging

- [ ] Host and region chosen from section 1. API and web are separate. Both URLs are `https`.
- [ ] Atlas tier chosen. A transaction commits on that cluster. Staging is its own cluster in Mumbai if that region is offered for the tier.
- [ ] Snapshot or dump exists before any data change. The free-tier preview backup is confirmed in the UI, or it is treated as missing.
- [ ] R2 buckets `staging-private` and `staging-public`. Token cannot read the production buckets. Private bucket is not public.
- [ ] `PUBLIC_PHOTO_BASE_URL` is `https` on the staging photo hostname.
- [ ] Razorpay test mode key, secret, and webhook secret. Webhook URL is the staging API `/webhooks/razorpay`.
- [ ] Mapbox staging web token allows only the staging site. Mobile token has no URL restriction and is not the web token.
- [ ] `SITE_URL`, `API_URL`, `WEB_ORIGIN`, and `CORS_ORIGINS` are the staging `https` origins. Production origins are absent.
- [ ] `NODE_ENV=production` on the deployed staging API and web. Secrets are on the host, not in git.
- [ ] Web login sets `dk_refresh` with `Secure` and `SameSite=None` on the API, and the browser keeps the site session.
- [ ] `GET /health` is 200. A log line for that request has no phone, OTP, cookie, or document key.
- [ ] `carsEnabled` is true. An approved car appears in search.
- [ ] Error and uptime tool chosen. One check on the staging web origin and one on `/health`, inside the free-tier limits above.
- [ ] Rollback revision is known: previous API revision, previous web deployment, and a snapshot id.

### Production

- [ ] Everything in the staging list has been done on staging first.
- [ ] Production host, Atlas cluster, and R2 buckets are not the staging ones.
- [ ] Buckets are `production-private` and `production-public`. The production token cannot read staging.
- [ ] Razorpay live mode. The live webhook points at the production API only.
- [ ] `CORS_ORIGINS` and `SITE_URL` are the production origin only.
- [ ] Mapbox production web token allows only the production hostname. The mobile store build has its own unrestricted public token.
- [ ] TLS certificate is valid on the API and on the web origin. HTTP redirects to HTTPS.
- [ ] `carsEnabled` is true after deploy and after any restore.
- [ ] `GET /health` is monitored. The monitor quota fits the free tier of the tool that was chosen.
- [ ] A production snapshot is turned on and one restore has been tried onto a separate cluster, then discarded or kept as staging. A restore that was never tried is not a rollback plan.
- [ ] Previous API and web revisions are still deployable.

## 7. What was not created

No DigitalOcean, Akamai, Render, or Fly app was created. No Atlas cluster was created. No R2 bucket was created. No Sentry, Better Stack, or UptimeRobot account was created. Nothing was billed.

The open question: which host, which Atlas tier, and which error and uptime tool should be created?
