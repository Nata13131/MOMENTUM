import { db } from "./database.js";

async function main() {
  const result = await db.query("SELECT current_database() AS database");

  console.log("Connected to:", result.rows[0].database);

  await db.end();
}

main().catch((error) => {
  console.error("Database connection failed:", error);
  process.exit(1);
});