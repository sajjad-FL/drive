import { CARS_ENABLED, DRIVING_LICENCE_CONSENT } from "@drivekhom/shared";
import { LicenceForm } from "../../../components/licence-form";
import { InfoHero } from "../../../components/info-page";
import { PageMain, TextLink } from "../../../components/page-main";
import { pageMeta } from "../../../lib/seo";

export const metadata = pageMeta({
  title: "Driving licence",
  description: "Upload a driving licence for the vehicle you want to book.",
  path: "/account/licence",
  index: false,
});

export default function LicencePage() {
  return (
    <PageMain plain narrow>
      <InfoHero
        icon="shield"
        eyebrow="Your account"
        title="Driving licence"
        lead="A booking needs an approved licence that covers the vehicle and stays valid until you bring it back. The file stays private."
      />
      <section className="rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-8">
        <LicenceForm cars={CARS_ENABLED} consent={DRIVING_LICENCE_CONSENT} />
      </section>
      <TextLink href="/account">← Your trips</TextLink>
    </PageMain>
  );
}
