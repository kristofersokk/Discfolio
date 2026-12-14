import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): Response {
  const configDirectory =
    process.env.DISCFOLIO_CONFIG_DIR ?? join(process.cwd(), ".data");
  mkdirSync(configDirectory, { recursive: true });

  const database = new DatabaseSync(join(configDirectory, "discfolio.sqlite"));
  try {
    database.prepare("PRAGMA schema_version").get();
  } finally {
    database.close();
  }

  return Response.json({ status: "ok" });
}
