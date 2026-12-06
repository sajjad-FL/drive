import { NextResponse } from "next/server";
import { authed } from "../../../../../lib/authed";

const PAPERS = new Set(["tradeLicence", "aadhaar", "gst"]);

/**
 * Opens one of a new dealer's sign-up papers for the admin. The API checks the admin,
 * logs the look and hands back a short-lived link to the private file.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; paper: string }> },
) {
  const { id, paper } = await params;
  if (!PAPERS.has(paper)) return new NextResponse("Paper not found", { status: 404 });
  const result = await authed(
    `/admin/partners/${encodeURIComponent(id)}/papers/${paper}/url`,
    "GET",
  );
  const url =
    result.ok &&
    typeof result.body === "object" &&
    result.body !== null &&
    "url" in result.body &&
    typeof result.body.url === "string"
      ? result.body.url
      : "";
  if (!url) {
    return new NextResponse(result.ok ? "Paper not found" : result.error, {
      status: 404,
    });
  }
  return NextResponse.redirect(url);
}
