import { LostPage } from "../../components/lost-page";
import { pageMeta } from "../../lib/seo";

export const metadata = pageMeta({
  title: "Page not found",
  description: "That listing is not published.",
  path: "/gone",
  index: false,
});

export default function GonePage() {
  return (
    <LostPage title="Page not found" text="That vehicle or shop is no longer listed." />
  );
}
