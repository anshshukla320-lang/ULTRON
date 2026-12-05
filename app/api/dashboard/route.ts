import { NextResponse } from "next/server";
import { dashboardData } from "@/lib/agent/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everything the dashboard page shows (local data only). */
export async function GET() {
  return NextResponse.json(await dashboardData());
}
