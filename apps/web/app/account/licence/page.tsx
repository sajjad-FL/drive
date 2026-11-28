import { CARS_ENABLED, DRIVING_LICENCE_CONSENT } from "@drivekhom/shared";
import { LicenceForm } from "../../../components/licence-form";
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
    <PageMain>
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Driving licence</h1>
      <p className="text-lg leading-8 text-navy/80">
        A booking needs an approved licence that covers the vehicle and stays valid until
        you bring it back. The file stays private.
      </p>
      <LicenceForm cars={CARS_ENABLED} consent={DRIVING_LICENCE_CONSENT} />
      <TextLink href="/account">Your trips</TextLink>
    </PageMain>
  );
}
