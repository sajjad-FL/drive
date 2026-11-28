import { connection } from "next/server";
import { rootEnv } from "../../../lib/root-env";

export async function GET() {
  await connection();
  const team = rootEnv("APPLE_TEAM_ID");
  const details = team
    ? [{ appID: `${team}.in.drivekhom.app`, paths: ["/vehicles/*"] }]
    : [];
  return Response.json({ applinks: { apps: [], details } });
}
