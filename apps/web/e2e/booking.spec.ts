import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const IST = (5 * 60 + 30) * 60 * 1000;
const stateDir = path.join(process.cwd(), "e2e", ".state");
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

type Settings = {
  partnerAcceptMinutes: number;
  noShowAfterHours: number;
  handoverPhotoMin: number;
  fullRefundCancelHours: number;
};

type Runtime = {
  api: string;
  webhookSecret: string;
  phones: { customer: string; partner: string; admin: string };
  settings: Settings;
};

type BookingInfo = {
  status: string;
  orderId: string | null;
  amountPaise: number | null;
  acceptBy: string | null;
  requestedAt: string | null;
  pickupAt: string;
};

type Window = { pickup: string; ret: string };

// Not the town centre, so a hard-coded place cannot pass for the rider's own.
const here = { latitude: 26.1833, longitude: 91.6689 };

let runtime: Runtime;
let customerContext: BrowserContext;
let partnerContext: BrowserContext;
let adminContext: BrowserContext;
let customer: Page;
let partner: Page;
let admin: Page;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  runtime = JSON.parse(
    readFileSync(path.join(stateDir, "runtime.json"), "utf8"),
  ) as Runtime;
  customerContext = await browser.newContext({ geolocation: here });
  partnerContext = await browser.newContext();
  adminContext = await browser.newContext();
  customer = await customerContext.newPage();
  partner = await partnerContext.newPage();
  admin = await adminContext.newPage();
  await signIn(customer, runtime.phones.customer, "Your trips");
  await signIn(partner, runtime.phones.partner, /^Welcome back/);
  await signIn(admin, runtime.phones.admin, "Approval queue", true);
});

test.afterAll(async () => {
  await customerContext?.close();
  await partnerContext?.close();
  await adminContext?.close();
});

test("searches, pays, and rides through to complete", async () => {
  const id = await book(slot(3, 1));
  await pay(id);
  await accept(id);
  await handOver();
  await recordReturn();
  await customer.reload();
  await expect(customer.getByText("Returned", { exact: true })).toBeVisible();
  await customer.getByRole("checkbox", { name: "The deposit was refunded" }).check();
  await customer.getByRole("button", { name: "Accept the bill" }).click();
  await expect(customer.getByText("Complete", { exact: true })).toBeVisible();
});

test("partner rejects a request", async () => {
  const window = slot(6, 1);
  const id = await book(window);
  await pay(id);
  const info = await bookingInfo(id);
  await partner.goto("/partner");
  const card = await requestCard(info.pickupAt);
  await card.getByRole("button", { name: "Reject" }).click();
  await card.getByLabel("Reason for rejecting").fill("The scooter needs a repair");
  await card.getByRole("button", { name: "Reject" }).click();
  await expect(partner.getByText("No new requests", { exact: true })).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("Rejected", { exact: true })).toBeVisible();
});

test("an unanswered request expires from the accept window", async () => {
  const id = await book(slot(9, 1));
  await pay(id);
  const info = await bookingInfo(id);
  await expectAcceptWindow(info);
  await tick(
    new Date(Date.parse(required(info.acceptBy, "accept by")) + 1000).toISOString(),
  );
  await customer.reload();
  await expect(customer.getByText("Expired", { exact: true })).toBeVisible();
});

test("cancels early for the full booking fee", async () => {
  const id = await book(slot(12, runtime.settings.fullRefundCancelHours + 1));
  await pay(id);
  const fee = await customer
    .getByRole("listitem")
    .filter({ hasText: "Booking fee" })
    .textContent();
  const amount = fee?.match(/₹[\d,]+(?:\.\d{2})?/)?.[0];
  expect(amount).toBeTruthy();
  await customer.getByText("Cancel booking", { exact: true }).click();
  await customer.getByRole("button", { name: "Cancel this booking" }).click();
  await expect(customer.getByText(`${amount} will be refunded.`)).toBeVisible();
  await expect(customer.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("marks a confirmed trip as a no-show after the stored wait", async () => {
  const id = await book(slot(15, 1));
  await pay(id);
  await accept(id);
  const info = await bookingInfo(id);
  const wait = runtime.settings.noShowAfterHours * 60 * 60 * 1000;
  await tick(new Date(Date.parse(info.pickupAt) + wait + 1000).toISOString());
  await customer.reload();
  await expect(customer.getByText("No show", { exact: true })).toBeVisible();
});

test("opens an incident from the trip", async () => {
  const id = await book(slot(18, 1));
  await pay(id);
  await accept(id);
  await handOver();
  const sos = customer.getByRole("button", { name: "Send SOS" });

  // Without location nothing is sent, and the page says so.
  await customerContext.clearPermissions();
  await sos.click();
  await expect(customer.getByText(/^SOS was not sent/)).toBeVisible();
  expect((await bookingInfo(id)).status).toBe("ON_TRIP");

  // With it, the rider's own position goes out.
  await customerContext.grantPermissions(["geolocation"]);
  const sent = customer.waitForRequest((request) =>
    (request.postData() ?? "").includes(String(here.latitude)),
  );
  await sos.click();
  expect((await sent).postData()).toContain(String(here.longitude));
  await expect(customer.getByText("Incident", { exact: true })).toBeVisible();
});

test("disputes a return and the admin completes it", async () => {
  const id = await book(slot(21, 1));
  await pay(id);
  await accept(id);
  await handOver();
  await recordReturn();
  await customer.reload();
  const bill = customer.locator("section").filter({
    has: customer.getByRole("heading", { name: "Bill" }),
  });
  await bill.getByLabel("Dispute reason").fill("The odometer reading is wrong");
  await bill.locator("input[name=photo]").setInputFiles(photo("evidence.jpg"));
  await bill.getByRole("button", { name: "Open a dispute" }).click();
  await expect(customer.getByText("Disputed", { exact: true })).toBeVisible();
  await admin.goto("/admin/disputes");
  await admin.getByLabel("Decision").fill("The reading stands and the trip is complete");
  await admin.getByRole("button", { name: "Complete the trip" }).click();
  await expect(
    admin
      .locator("article")
      .filter({ hasText: "Dispute resolved:" })
      .getByText("The reading stands and the trip is complete"),
  ).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("Complete", { exact: true })).toBeVisible();
});

async function book(window: Window): Promise<string> {
  const query = `pickup=${encodeURIComponent(window.pickup)}&return=${encodeURIComponent(window.ret)}`;
  await customer.goto(`/search?${query}`);
  await customer.getByRole("link", { name: "Honda Activa" }).click();
  await customer.getByRole("button", { name: "Book and pay the fee" }).click();
  await customer.waitForURL(/\/account\/bookings\/[a-f0-9]{24}$/);
  const id = customer.url().split("/").pop() ?? "";
  await expect(customer.getByText("Waiting for the booking fee")).toBeVisible();
  return id;
}

async function pay(id: string): Promise<void> {
  await customer.route(/razorpay\.com/, (route) => route.abort());
  await customer.getByRole("button", { name: /^Pay / }).click();
  await expect(customer.getByText("The payment window did not load")).toBeVisible();
  await capture(id);
  await customer.reload();
  await expect(customer.getByText("Waiting for the shop")).toBeVisible();
}

async function accept(id: string): Promise<void> {
  const info = await bookingInfo(id);
  await expectAcceptWindow(info);
  const card = await requestCard(info.pickupAt);
  await card.getByRole("button", { name: "Accept" }).click();
  await expect(card).toHaveCount(0);
  await partner.goto("/partner?view=handover");
  await expect(partner.getByLabel("Code from the customer")).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("Confirmed", { exact: true })).toBeVisible();
}

async function expectAcceptWindow(info: BookingInfo): Promise<void> {
  await partner.goto("/partner");
  const acceptBy = required(info.acceptBy, "accept by");
  const requestedAt = required(info.requestedAt, "requested at");
  expect(Date.parse(acceptBy) - Date.parse(requestedAt)).toBeGreaterThanOrEqual(
    runtime.settings.partnerAcceptMinutes * 60_000,
  );
  const label = await indiaLabel(partner, acceptBy);
  await expect(partner.getByText(`Accept by ${label}`)).toBeVisible();
}

async function handOver(): Promise<void> {
  const section = customer.locator("section").filter({
    has: customer.getByRole("heading", { name: "Pickup code" }),
  });
  await section.getByRole("button", { name: "Show the pickup code" }).click();
  const code = (await section.getByText(/^\d{3} \d{3}$/).textContent())?.replace(/\s/g, "") ?? "";
  const forms = partner
    .locator("section")
    .filter({ has: partner.getByRole("heading", { name: "Handover" }) })
    .locator("form");
  const waiting = await forms.count();
  const form = forms.first();
  await form.getByRole("checkbox").check();
  await form
    .locator("input[name=photos]")
    .setInputFiles(
      Array.from({ length: runtime.settings.handoverPhotoMin }, (_, index) =>
        photo(`handover-${index}.jpg`),
      ),
    );
  await form.getByLabel("Odometer, kilometres").fill("1200");
  await form.getByLabel("Fuel").fill("Full");
  await form.getByLabel("Code from the customer").fill(code);
  await form.getByRole("button", { name: "Hand over" }).click();
  await expect(forms).toHaveCount(waiting - 1);
  await partner.goto("/partner?view=returns");
  await expect(partner.getByRole("button", { name: "Record return" })).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("On the trip", { exact: true })).toBeVisible();
}

async function recordReturn(): Promise<void> {
  const form = partner
    .locator("section")
    .filter({ has: partner.getByRole("heading", { name: "Return" }) })
    .locator("form")
    .first();
  await form.locator("input[name=photos]").setInputFiles(photo("return.jpg"));
  await form.getByLabel("Odometer, kilometres").fill("1210");
  await form.getByLabel("Fuel").fill("Full");
  await form.getByRole("button", { name: "Record return" }).click();
  await expect(partner.getByText("No vehicle is out on a trip.")).toBeVisible();
}

async function requestCard(pickupAt: string) {
  const label = await indiaLabel(partner, pickupAt);
  // The dashboard also lists recent bookings, so look only among the new requests.
  return partner.locator("#requests article").filter({ hasText: label });
}

function indiaLabel(page: Page, iso: string): Promise<string> {
  return page.evaluate((value) => {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  }, iso);
}

async function capture(id: string): Promise<void> {
  const info = await bookingInfo(id);
  const body = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: `pay_${id.slice(0, 8)}`,
          order_id: required(info.orderId, "order"),
          amount: required(info.amountPaise, "amount"),
          status: "captured",
          currency: "INR",
        },
      },
    },
  });
  const signature = createHmac("sha256", runtime.webhookSecret)
    .update(body)
    .digest("hex");
  const response = await fetch(`${runtime.api}/webhooks/razorpay`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-razorpay-signature": signature,
      "x-razorpay-event-id": `evt_${id}`,
    },
    body,
  });
  if (!response.ok) throw new Error(await response.text());
}

async function tick(at: string): Promise<void> {
  const response = await fetch(`${runtime.api}/e2e/tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ at }),
  });
  if (!response.ok) throw new Error(await response.text());
}

async function bookingInfo(id: string): Promise<BookingInfo> {
  const response = await fetch(`${runtime.api}/e2e/bookings/${id}`);
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()) as BookingInfo;
}

async function signIn(
  page: Page,
  phone: string,
  home: string | RegExp,
  adminLogin = false,
) {
  // Seeded accounts have no password yet, so set one through "Forgot password".
  await page.goto("/login?mode=forgot");
  await page.getByLabel("Phone").fill(phone.replace(/^\+91/, ""));
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("SMS code").fill(await smsCode(phone));
  await page.getByLabel("New password").fill("e2e-password-1");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  if (adminLogin) {
    const response = await fetch(`${runtime.api}/e2e/totp`);
    const body = (await response.json()) as { code: string };
    await page.getByLabel("Authenticator code").fill(body.code);
    await page.getByRole("button", { name: "Confirm" }).click();
  }
  await expect(page.getByRole("heading", { name: home })).toBeVisible();
}

async function smsCode(phone: string): Promise<string> {
  const file = path.join(stateDir, "sms.json");
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const rows = JSON.parse(readFileSync(file, "utf8")) as {
      phone: string;
      code: string;
    }[];
    const match = [...rows].reverse().find((row) => row.phone === phone);
    if (match) return match.code;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("The login code was not written");
}

function slot(offsetDays: number, minLeadHours: number): Window {
  const earliest = Date.now() + minLeadHours * 60 * 60 * 1000;
  for (let extra = 0; extra < 21; extra += 1) {
    const probe = new Date(Date.now() + (offsetDays + extra) * 24 * 60 * 60 * 1000);
    const shifted = new Date(probe.getTime() + IST);
    if (shifted.getUTCDay() === 0) continue;
    const pickupMs =
      Date.UTC(
        shifted.getUTCFullYear(),
        shifted.getUTCMonth(),
        shifted.getUTCDate(),
        10,
        0,
      ) - IST;
    if (pickupMs < earliest) continue;
    const pad = (value: number) => String(value).padStart(2, "0");
    const day = `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
    return { pickup: `${day}T10:00`, ret: `${day}T12:00` };
  }
  throw new Error("No open shop day");
}

function photo(name: string) {
  return { name, mimeType: "image/jpeg", buffer: jpeg };
}

function required<T>(value: T | null | undefined, label: string): T {
  if (value == null) throw new Error(`Missing ${label}`);
  return value;
}
