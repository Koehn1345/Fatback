import type { NextRequest } from "next/server";
import { searchUsda } from "@/lib/usda";
import { usdaRoute } from "@/lib/usda-route";

export const GET = (request: NextRequest) => usdaRoute(() => searchUsda(request.nextUrl.searchParams.get("q") ?? ""));
