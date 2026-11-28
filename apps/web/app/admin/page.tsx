import { Suspense } from "react";
import { AdminDeskView } from "../../components/admin-desk";
import { DeskFrame, StatGrid } from "../../components/desk-frame";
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

const adminLinks = [
  { href: "#queue", label: "Queue" },
  { href: "#today", label: "Today" },
  { href: "#bookings", label: "Bookings" },
  { href: "#cases", label: "Disputes" },
  { href: "#refunds", label: "Refunds" },
  { href: "#coupons", label: "Coupons" },
  { href: "#settings", label: "Settings" },
  { href: "#audit", label: "Audit" },
  { href: "#reports", label: "Reports" },
];

export default function AdminPage() {
  return (
    <PageMain plain>
      <DeskFrame kicker="Admin" title="Admin" items={adminLinks}>
        <Suspense fallback={<p className="text-lg">Loading the desk…</p>}>
          <Board />
        </Suspense>
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-line bg-white px-5 text-sm font-semibold text-navy"
          >
            Sign out
          </button>
        </form>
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
