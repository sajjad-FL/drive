const HOUR_MS = 60 * 60 * 1000;

export type RentParts = { rentWeeks: number; rentDays: number; rentHours: number };

export type BillLine = {
  code: "extra_km" | "late_fee" | "damage" | "deposit_refund";
  label: string;
  paise: number;
};

export type Settlement = {
  drivenKm: number;
  includedKm: number;
  extraKm: number;
  extraKmPaise: number;
  lateHours: number;
  lateFeePaise: number;
  damagePaise: number;
  chargesPaise: number;
  depositRefundPaise: number;
  lines: BillLine[];
};

/** Days the locked quote already paid for. A leftover hour counts as a day of kilometres. */
export function rentedDays(rent: RentParts): number {
  const partial = rent.rentHours > 0 ? 1 : 0;
  return rent.rentWeeks * 7 + rent.rentDays + partial;
}

export function settleReturn(input: {
  pickupOdometerKm: number;
  returnOdometerKm: number;
  bookedReturnAt: Date;
  returnedAt: Date;
  includedKmPerDay: number;
  rent: RentParts;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  depositPaise: number;
  damagePaise: number;
}): Settlement {
  if (input.returnOdometerKm < input.pickupOdometerKm) {
    throw new Error("Odometer cannot go backwards");
  }
  const drivenKm = input.returnOdometerKm - input.pickupOdometerKm;
  const includedKm = input.includedKmPerDay * rentedDays(input.rent);
  const extraKm = Math.max(0, drivenKm - includedKm);
  const extraKmPaise = extraKm * input.extraKmRatePaise;
  const lateMs = input.returnedAt.getTime() - input.bookedReturnAt.getTime();
  const lateHours = lateMs > 0 ? Math.ceil(lateMs / HOUR_MS) : 0;
  const lateFeePaise = lateHours * input.lateFeePerHourPaise;
  const chargesPaise = extraKmPaise + lateFeePaise + input.damagePaise;
  const lines: BillLine[] = [
    {
      code: "extra_km",
      label: "Extra kilometres",
      paise: extraKmPaise,
    },
    { code: "late_fee", label: "Late return", paise: lateFeePaise },
    { code: "damage", label: "Damage", paise: input.damagePaise },
    {
      code: "deposit_refund",
      label: "Deposit refund",
      paise: input.depositPaise,
    },
  ];
  return {
    drivenKm,
    includedKm,
    extraKm,
    extraKmPaise,
    lateHours,
    lateFeePaise,
    damagePaise: input.damagePaise,
    chargesPaise,
    depositRefundPaise: input.depositPaise,
    lines,
  };
}
