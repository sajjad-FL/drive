import { connection } from "next/server";
import { rootEnv } from "../../../lib/root-env";

const PACKAGE = "in.drivekhom.app";

export async function GET() {
  await connection();
  const sha = rootEnv("ANDROID_SHA256_CERT_FINGERPRINT");
  const statements = sha
    ? [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: PACKAGE,
            sha256_cert_fingerprints: [sha],
          },
        },
      ]
    : [];
  return Response.json(statements);
}
