import { PageMain, TextLink } from "../components/page-main";

export default function NotFound() {
  return (
    <PageMain>
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Page not found</h1>
      <p className="text-lg leading-8 text-navy/80">
        That page is not published. A town appears only when it has a vehicle you can
        book.
      </p>
      <TextLink href="/">Back to the home page</TextLink>
    </PageMain>
  );
}
