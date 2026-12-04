import { redirect } from "next/navigation";
import { pageMeta } from "../../lib/seo";

export const metadata = pageMeta({
  title: "Admin",
  description: "Approvals, disputes, and reports.",
  path: "/admin",
  index: false,
});

export default function AdminPage() {
  redirect("/admin/queue");
}
