import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";

export const metadata = pageMeta({
  title: "Page not found",
  description: "That listing is not published.",
  path: "/gone",
  index: false,
});

export default function GonePage() {
  return (
    <PageMain>
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Page not found</h1>
      <p className="text-lg leading-8 text-navy/80">
        That vehicle or shop is no longer listed.
      </p>
      <TextLink href="/">Back to the home page</TextLink>
    </PageMain>
  );
}
