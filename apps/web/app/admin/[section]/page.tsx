import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AdminSectionView } from "../../../components/admin-desk";
import { AdminRouteTools } from "../../../components/admin-route-tools";
import { DeskFrame, SignOutButton, type DeskLink } from "../../../components/desk-frame";
import { RowsLoader } from "../../../components/loader";
import { PageMain } from "../../../components/page-main";
import { readAdminDesk, type AdminDesk } from "../../../lib/admin-desk";
import {
  adminSectionFor,
  adminSections,
  type AdminSection,
} from "../../../lib/admin-sections";
import { authed } from "../../../lib/authed";
import { pageMeta } from "../../../lib/seo";
import { signOut } from "../../login/actions";

type RouteParams = Promise<{ section: string }>;

export async function generateMetadata({
  params,
}: {
  params: RouteParams;
}): Promise<Metadata> {
  const section = adminSectionFor((await params).section);
  if (!section) return {};
  return pageMeta({
    title: section.title,
    description: section.description,
    path: section.href,
    index: false,
  });
}

export default function AdminSectionPage({ params }: { params: RouteParams }) {
  return (
    <Suspense fallback={<AdminLoader />}>
      <AdminSectionRoute params={params} />
    </Suspense>
  );
}

async function AdminSectionRoute({ params }: { params: RouteParams }) {
  const asked = (await params).section;
  const section = adminSectionFor(asked);
  if (!section) notFound();

  const result = await authed("/admin/desk", "GET");
  const desk = result.ok ? readAdminDesk(result.body) : null;
  const error = result.ok
    ? desk
      ? ""
      : "The admin data could not be read."
    : result.error;

  return (
    <PageMain plain wide>
      <DeskFrame
        kicker="Control centre"
        title={section.title}
        subtitle={
          <p className="max-w-2xl text-sm leading-6 text-muted sm:text-base">
            {section.description}
          </p>
        }
        action={<AdminRouteTools />}
        items={linksFor(section.key, desk)}
        footer={<SignOutButton action={signOut} />}
        stickyMobileMenu
        wide
      >
        {desk ? (
          <AdminSectionView desk={desk} section={section.key} />
        ) : (
          <div
            role="alert"
            className="rounded-2xl border border-[#fecdd3] bg-[#fff1f2] p-5 text-sm font-medium text-[#9f1239]"
          >
            {error}
          </div>
        )}
      </DeskFrame>
    </PageMain>
  );
}

function linksFor(current: AdminSection, desk: AdminDesk | null): DeskLink[] {
  const badges: Partial<Record<AdminSection, string>> = desk
    ? {
        queue: desk.partners.length ? String(desk.partners.length) : undefined,
        today:
          desk.todayPickupIds.length + desk.todayReturnIds.length
            ? String(desk.todayPickupIds.length + desk.todayReturnIds.length)
            : undefined,
        disputes: desk.cases.length ? String(desk.cases.length) : undefined,
      }
    : {};
  return adminSections.map((section) => ({
    href: section.href,
    label: section.label,
    icon: section.icon,
    group: section.group,
    current: section.key === current,
    badge: badges[section.key],
  }));
}

function AdminLoader() {
  return (
    <PageMain plain wide>
      <div className="min-h-[60vh] py-8">
        <RowsLoader label="Loading the admin workspace…" />
      </div>
    </PageMain>
  );
}
