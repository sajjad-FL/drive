# Pilot

Proposed start: Friday 27 November 2026. Proposed end: Thursday 10 December 2026. Every target below is a proposal, not a result. No pilot has been run.

Cars stay off. Do not publish a rating, a review count, or a partner name you do not already have on an approved shop.

## Google Business Profile

Open Google Business Profile and add DriveKhom for Kokrajhar, Assam. You fill in every fact this list does not already state.

- [ ] Profile name: DriveKhom.
- [ ] What you do, in your own words: people book a scooter or a bike in Kokrajhar. The booking fee is paid in the app. The rest of the rent and the refundable deposit are paid at pickup. Cars are not available.
- [ ] Primary category: you choose it in the category picker. Do not guess a category id here.
- [ ] Address: you fill this in. Leave it blank if you have no public counter, and use a service area only if the profile lets you.
- [ ] Phone: you fill this in. Do not invent one.
- [ ] Hours: you fill this in. Do not copy a shop’s hours unless that shop is the place customers should visit.
- [ ] Website: you fill this in only after `SITE_URL` is the real `https` origin. Do not enter `http://localhost:3000`.
- [ ] Photos: only pictures you have the right to post. No mock store screenshots, no stock riders, no star badges.
- [ ] Description: you may reuse the short Play description in `docs/play-store.md`. Do not add “best”, a rating, or a review count.
- [ ] Service town: Kokrajhar, if you serve the town and the profile asks for an area.

## Ask for a link

Checklist:

- [ ] Write down the shops that have already agreed to list a vehicle. Use their real names from those accounts. This file does not name any.
- [ ] Write down local sites that already know the town (a college page, a news page, a tourism page). You fill in the names.
- [ ] Wait until `SITE_URL` is the real `https` origin. Put that origin in the message yourself.
- [ ] Send the message below. One shop or one site at a time.
- [ ] Ask them to link the name DriveKhom to that origin. Ask them not to add a star rating or a review count.
- [ ] Keep a note of who said yes, who said no, and who did not answer.

Message you can paste. Add the real `https` origin where it says so. Do not add a partner’s name unless you are writing to that shop.

```
Hello,

DriveKhom is a way to book a scooter or a bike in Kokrajhar. The rider pays the booking fee in the app. The rest of the rent and the refundable deposit are paid at pickup. Cars are not available.

If you are willing, please add a link to DriveKhom: YOU FILL IN THE HTTPS ORIGIN.

Please use the name DriveKhom, and please do not add a star rating or a review count.

Thank you
```

## Two weeks

Week 1, 27 November through 3 December 2026. Proposed work, not a report of what happened.

- Approved shops and approved scooters or bikes only. Cars stay off.
- Each shop can sign in, accept a request, hand a vehicle over, and record a return.
- A few people you know try a real booking, on dates the shop can honour.
- Write down the numbers each evening. Do not backfill a day you skipped.

Week 2, 4 December through 10 December 2026. Same numbers. At the end, decide what broke: unpaid holds, shops that did not answer, no-shows, or handovers that stalled. Do not treat the proposed targets as a score you already earned.

Play’s closed test (12 testers opted in for 14 continuous days) is a separate gate. It is described in `docs/play-store.md`. This pilot does not satisfy it.

### Numbers to watch

Count bookings by status, and split `EXPIRED` by the reason stored on the transition.

| Number         | How to count                                                                              | Proposed target                                     |
| -------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Requests       | Status `REQUESTED` (the booking fee was captured and the shop was asked)                  | 10 in 14 days                                       |
| Accepts        | Status `CONFIRMED`                                                                        | At least as many as partner timeouts                |
| Timeouts       | `EXPIRED` with reason `Partner did not answer`                                            | Fewer than accepts                                  |
| Unpaid holds   | `EXPIRED` with reason `Payment hold expired`                                              | Write the count down. No rate is proposed.          |
| Cancels        | Status `CANCELLED`                                                                        | Write the count down. No rate is proposed.          |
| Handovers      | Status `ON_TRIP`                                                                          | 5 in 14 days                                        |
| No-shows       | Status `NO_SHOW`                                                                          | Review each one. No rate is proposed.               |
| Incidents      | Status `INCIDENT`                                                                         | None still open on 10 December                      |
| Disputes       | Status `DISPUTED`                                                                         | None still open on 10 December                      |
| Push opt-in    | People who allowed booking alerts and have an Expo push token, over people who were asked | Write the share down. No rate is proposed.          |
| Search-to-book | Searches that started a booking, over searches                                            | Write the share down each day. No rate is proposed. |

There is no analytics screen for search-to-book or push opt-in yet. Count them from the API data you already have. The website analytics banner is not a substitute, and it stays off until someone agrees. See `docs/search-console.md`.

These targets are proposals for a first two weeks in one town. They are not results.
