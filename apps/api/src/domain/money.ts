/** Fee and hold math. Pass the numbers from the Settings document. */
export function bookingFeePaise(rentPaise: number, bookingFeeBps: number): number {
  assertPaise(rentPaise, "rent");
  assertBps(bookingFeeBps);
  return Math.round((rentPaise * bookingFeeBps) / 10_000);
}

export function paymentHoldExpiresAt(from: Date, holdMinutes: number): Date {
  if (!Number.isInteger(holdMinutes) || holdMinutes < 0) {
    throw new Error("Hold minutes must be a whole number");
  }
  return new Date(from.getTime() + holdMinutes * 60_000);
}

function assertPaise(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer number of paise`);
  }
}

function assertBps(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 10_000) {
    throw new Error("Basis points must be a whole number from 0 to 10000");
  }
}
