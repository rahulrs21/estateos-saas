import { connection, NextResponse } from "next/server";
import { mobileVersionPolicy } from "@/modules/mobile/versions";

/**
 * Public settings the mobile app reads at launch, before sign-in (docs/MOBILE_APP.md).
 * It contains no user or organization data.
 */
export async function GET() {
  // Read the environment at request time, so a changed minimum version applies without a rebuild.
  await connection();
  try {
    return NextResponse.json({ data: mobileVersionPolicy(process.env) }, {
      headers: { "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    console.error(`EstateOS mobile config is invalid: ${error instanceof Error ? error.message : "unknown error"}`);
    return NextResponse.json(
      { error: { code: "MOBILE_CONFIG_UNAVAILABLE", message: "App settings are temporarily unavailable." } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
