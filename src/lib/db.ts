import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

const globalForDb = globalThis as unknown as { db?: PrismaClient };

function client() {
  return (globalForDb.db ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: env.databaseUrl }) }));
}

/** Connects on first use, so the app can build without a database. */
export const db = new Proxy({} as PrismaClient, {
  get: (_, property) => Reflect.get(client(), property),
});
