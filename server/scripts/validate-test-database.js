import "dotenv/config";
import { assertSafeTestDatabase } from "./database-safety.js";

try {
  assertSafeTestDatabase();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
