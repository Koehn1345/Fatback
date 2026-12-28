import type { NextRequest } from "next/server";
import { lookupRoute } from "@/lib/lookup-route";
import { searchUsda } from "@/lib/usda";

export const GET = (request: NextRequest) => lookupRoute(() => searchUsda(request.nextUrl.searchParams.get("q") ?? ""));
