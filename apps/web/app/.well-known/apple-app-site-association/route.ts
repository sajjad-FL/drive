import { connection } from "next/server";
import { envValue } from "../../../lib/env";

export async function GET() {
  await connection();
  const team = envValue("APPLE_TEAM_ID");
  const details = team
    ? [{ appID: `${team}.in.drivekhom.app`, paths: ["/vehicles/*"] }]
    : [];
  return Response.json({ applinks: { apps: [], details } });
}
