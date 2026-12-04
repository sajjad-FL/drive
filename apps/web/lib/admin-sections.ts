export const adminSections = [
  {
    key: "queue",
    href: "/admin/queue",
    label: "Queue",
    icon: "inbox",
    group: "Work",
    title: "Approval queue",
    description: "Review dealer applications and keep onboarding moving.",
  },
  {
    key: "today",
    href: "/admin/today",
    label: "Today",
    icon: "calendar",
    group: "Work",
    title: "Today’s schedule",
    description: "Stay ahead of every pickup and return scheduled today.",
  },
  {
    key: "bookings",
    href: "/admin/bookings",
    label: "Bookings",
    icon: "key",
    group: "Work",
    title: "Booking operations",
    description: "Monitor live requests and inspect complete booking histories.",
  },
  {
    key: "disputes",
    href: "/admin/disputes",
    label: "Disputes",
    icon: "file",
    group: "Money",
    title: "Incidents and disputes",
    description: "Review evidence and resolve exceptional trips fairly.",
  },
  {
    key: "refunds",
    href: "/admin/refunds",
    label: "Refunds",
    icon: "return",
    group: "Money",
    title: "Refund centre",
    description: "Track refunds and return captured booking fees safely.",
  },
  {
    key: "coupons",
    href: "/admin/coupons",
    label: "Coupons",
    icon: "wallet",
    group: "Money",
    title: "Customer coupons",
    description: "Issue time-limited credits for customer recovery.",
  },
  {
    key: "settings",
    href: "/admin/settings",
    label: "Settings",
    icon: "settings",
    group: "System",
    title: "Marketplace settings",
    description: "Manage the operational rules used across Dwijo.",
  },
  {
    key: "audit",
    href: "/admin/audit",
    label: "Audit",
    icon: "star",
    group: "System",
    title: "Audit trail",
    description: "Trace recent administrative decisions and document access.",
  },
  {
    key: "reports",
    href: "/admin/reports",
    label: "Reports",
    icon: "rupee",
    group: "System",
    title: "Performance reports",
    description: "Understand marketplace activity and export operational records.",
  },
] as const;

export type AdminSection = (typeof adminSections)[number]["key"];

export function adminSectionFor(value: string) {
  return adminSections.find((section) => section.key === value);
}
