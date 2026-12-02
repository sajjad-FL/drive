# Search Console, sitemap, and web analytics

Fetched 27 November 2026. Search Console is not verified. Nothing was submitted to Google. No production domain is set. `SITE_URL` in `apps/web/lib/seo.ts` defaults to `http://localhost:3000`.

`apps/web/app/sitemap.ts` serves `/sitemap.xml`. `apps/web/app/robots.ts` points Google at `{SITE_URL}/sitemap.xml` and allows `/`, except `/account`, `/admin`, `/login`, `/session`, and `/gone`.

## Add the property only after the real origin exists

Do not add a Search Console property while `SITE_URL` is `http://localhost:3000`. Google cannot verify localhost, and a localhost sitemap is not the public site.

When the site is served on the real `https` origin:

1. Set `SITE_URL` in `apps/web/.env.local` (and the deployed web environment) to that origin, with `https`, no path, and no trailing slash. Use the host you control. Do not invent one, and do not use localhost.
2. Restart the web server.
3. Open `{SITE_URL}/robots.txt` and `{SITE_URL}/sitemap.xml` while logged out. Both must load without a login.

## Verify

Official steps: [Verify your site ownership](https://support.google.com/webmasters/answer/9008080). HTML tag verification works for a URL-prefix property. It does not verify a Domain property. A Domain property needs a DNS record at the registrar. That record cannot be prepared here, because there is no domain yet.

The site can emit the HTML tag before a domain exists. `GOOGLE_SITE_VERIFICATION` in `apps/web/.env.local` is read at runtime. If the value is 8 to 200 characters of letters, digits, `_`, or `-`, the homepage gets:

```html
<meta name="google-site-verification" content="the value from Search Console" />
```

If the variable is empty, or you paste the whole tag instead of the content value, the meta tag is omitted. No token is stored in source. `apps/web/.env.example` documents the empty variable. Do not commit `.env`.

You click the rest:

1. Open [Search Console](https://search.google.com/search-console) with the Google account that should own the site.
2. Add a property. Choose **URL prefix**. Enter the same `https` origin as `SITE_URL`.
3. Choose the HTML tag method. Copy only the `content` value.
4. Paste it into `GOOGLE_SITE_VERIFICATION` and restart the web server.
5. View the source of the logged-out homepage and confirm the meta tag is in `<head>`.
6. Click **Verify** in Search Console.

Verification is not done until that click succeeds. This file does not claim it has.

## Submit the sitemap

Official report: [Sitemaps report](https://support.google.com/webmasters/answer/7451001).

> "Submitting" a sitemap means telling Google where to find the file on your site. You cannot actually upload a sitemap to Google.

After the property is verified, and you have owner permission:

1. Confirm `{SITE_URL}/sitemap.xml` is public. The URL inspection tool should fetch it successfully. Search Console does not follow a login wall.
2. Open the Sitemaps report for that property.
3. Paste `sitemap.xml` into **Add a new sitemap** (the report asks for the path relative to the property, so the full address is `{SITE_URL}/sitemap.xml`).
4. Click **Submit**.

That click is yours. Nothing in this repo submits the sitemap.

Google may take time to crawl the URLs. A success status means the file was read. It does not mean every URL is indexed.

## Web analytics

The consent banner is `apps/web/components/analytics-consent.tsx`. It follows the Next.js 16 `next/script` guidance: analytics and tag managers use `strategy="afterInteractive"`, and they are not `beforeInteractive` (that strategy injects the script into the initial HTML). Source: [Script component](https://nextjs.org/docs/app/api-reference/components/script), current for Next.js 16.4.6 in this repo.

Behaviour:

- `NEXT_PUBLIC_GA_MEASUREMENT_ID` empty, or not a `G-` measurement id: no banner, no script, no analytics cookie.
- Id set, no choice yet: banner only. `googletagmanager.com` is not requested.
- **Agree:** the gtag script loads, then the config runs. Google may set analytics cookies.
- **No thanks:** the choice is stored in `localStorage` under `drivekhom-analytics-consent`. The script is not loaded.

The id is not written in source. Set it in `apps/web/.env.local` and restart the web server. Clear site data to be asked again.

To check it yourself once an id exists: load the homepage, confirm the network log has no `googletagmanager.com` request, click Agree, then confirm that request appears.

## Later: mobile analytics

Do not add a mobile analytics SDK as part of this work. None was added.

When a later pass does it:

- Ask in the app first. Do not initialise the SDK, and do not collect, until the person agrees.
- Keep the measurement id or Firebase config out of git.
- Read the Expo SDK 58 docs and the Google product docs that are current on that day before adding a package.
- Until then, count the pilot numbers from bookings and push tokens already stored by the API. See `docs/pilot.md`.
