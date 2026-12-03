import { Suspense } from "react";
import { RowsLoader } from "../../components/loader";
import { AdminDeskView } from "../../components/admin-desk";
import {
  DeskFrame,
  SignOutButton,
  StatGrid,
  type DeskLink,
} from "../../components/desk-frame";
import { PageMain } from "../../components/page-main";
import { signOut } from "../login/actions";
import { readAdminDesk } from "../../lib/admin-desk";
import { authed } from "../../lib/authed";
import { pageMeta } from "../../lib/seo";
import { formatPaise } from "../../lib/when";

export const metadata = pageMeta({
  title: "Admin",
  description: "Approvals, disputes, and reports.",
  path: "/admin",
  index: false,
});

const adminLinks: DeskLink[] = [
  { href: "#queue", label: "Queue", icon: "inbox", group: "Work" },
  { href: "#today", label: "Today", icon: "calendar", group: "Work" },
  { href: "#bookings", label: "Bookings", icon: "key", group: "Work" },
  { href: "#cases", label: "Disputes", icon: "file", group: "Money" },
  { href: "#refunds", label: "Refunds", icon: "return", group: "Money" },
  { href: "#coupons", label: "Coupons", icon: "wallet", group: "Money" },
  { href: "#settings", label: "Settings", icon: "settings", group: "System" },
  { href: "#audit", label: "Audit", icon: "star", group: "System" },
  { href: "#reports", label: "Reports", icon: "rupee", group: "System" },
];

export default function AdminPage() {
  return (
    <PageMain plain>
      <DeskFrame kicker="Admin" title="Admin" items={adminLinks} footer={<SignOutButton action={signOut} />}>
        <Suspense fallback={<RowsLoader label="Loading the desk…" />}>
          <Board />
        </Suspense>
      </DeskFrame>
    </PageMain>
  );
}

async function Board() {
  const result = await authed("/admin/desk", "GET");
  if (!result.ok) return <p className="text-lg">{result.error}</p>;
  const desk = readAdminDesk(result.body);
  if (!desk) return <p className="text-lg">The desk could not be read.</p>;
  const waiting =
    desk.users.length +
    desk.partners.length +
    desk.documents.length +
    desk.pendingVehicles.length;
  return (
    <>
      <StatGrid
        stats={[
          { label: "Waiting for review", value: String(waiting) },
          { label: "Pickups today", value: String(desk.todayPickupIds.length) },
          { label: "Open cases", value: String(desk.cases.length) },
          { label: "Revenue", value: formatPaise(desk.reports.revenuePaise) },
        ]}
      />
      <AdminDeskView desk={desk} />
    </>
  );
}
