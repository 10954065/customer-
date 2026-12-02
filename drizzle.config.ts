import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Migrations run as the OWNER role (DATABASE_ADMIN_URL), never the runtime role.
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_ADMIN_URL ?? "",
  },
  strict: true,
  verbose: true,
});
