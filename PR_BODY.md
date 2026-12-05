## Summary

- **Customer tabs:** Home / Trips / Profile as a floating frosted bar on phone.
- **My trips and trip detail:**
  - Live trip card with time left and SOS.
  - Pickup code, directions, add to calendar.
  - Price details with the correct total.
  - Extend / change date / help / cancel as simple rows.
- **Accounts:**
  - Sign up with full name, phone and password; sign in with phone and password.
  - Forgot password resets it with an SMS code.
  - Admins still need their authenticator code.
- **Verified sign-up:**
  - `POST /auth/signup/start` checks the number is free and texts a code.
  - `POST /auth/signup` now requires that code. No account exists until the code is right.
  - The web form has a "Verify your phone" step with resend (after 60 s) and "Edit name or number".
- **Vehicle page:**
  - One booking action. On phone it's the bottom bar, showing the trip total. On laptop it's in the price card.
  - Dates are edited in place: day chips, time chips and a length stepper. "Update price" refreshes the quote without leaving the page.
- **Admin desk:** section routes and route tools.

## Testing

- API: 161 tests pass, including new sign-up code tests (wrong code makes no account; no sign-up without a code).
- Web, API and mobile type checks are clean. Lint is clean on the changed web and API files.
- Checked by hand on the local test stack at phone and laptop sizes:
  - Sign-up with wrong code, then right code.
  - Editing dates and seeing the price update.
  - Only one visible Book button at each size.
- Not run: the Playwright booking test still expects the old pay flow and needs updating.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
