import { isIP } from "node:net";

export const TEST_DATABASE_NAME = "atomictask_test";

export const assertSafeTestDatabase = (uri = process.env.MONGO_URI_TEST) => {
  if (typeof uri !== "string" || !uri.trim()) {
    throw new Error(
      "MONGO_URI_TEST is required; tests will not use a default database.",
    );
  }

  const testUri = uri.trim();
  let databaseName;
  let hostname;

  try {
    const parsedUri = new URL(testUri);
    databaseName = decodeURIComponent(parsedUri.pathname.slice(1));
    hostname = parsedUri.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (!["mongodb:", "mongodb+srv:"].includes(parsedUri.protocol)) {
      throw new Error();
    }
  } catch {
    throw new Error("MONGO_URI_TEST must be a valid MongoDB URI.");
  }

  const isLoopbackHost =
    hostname === "localhost" ||
    hostname === "::1" ||
    (isIP(hostname) === 4 && hostname.startsWith("127."));
  if (!isLoopbackHost) {
    throw new Error("MONGO_URI_TEST must connect to a local MongoDB instance.");
  }

  if (databaseName !== TEST_DATABASE_NAME) {
    throw new Error(
      `MONGO_URI_TEST must target the dedicated "${TEST_DATABASE_NAME}" database.`,
    );
  }

  return testUri;
};
