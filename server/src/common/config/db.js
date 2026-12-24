import { isDeepStrictEqual } from "node:util";
import chalk from "chalk";
import envConfig from "./envConfig.js";
import logger from "../utils/logger.js";

export const assertUniqueIndexesPresent = async (model) => {
  const expectedIndexes = model.schema
    .indexes()
    .filter(([, options]) => options.unique === true);
  if (!expectedIndexes.length) return;

  let actualIndexes;
  try {
    actualIndexes = await model.listIndexes();
  } catch (error) {
    if (error.code === 26 || error.codeName === "NamespaceNotFound") {
      throw new Error(
        `Missing required unique MongoDB index for ${model.modelName}; run pnpm db:indexes.`,
        { cause: error },
      );
    }
    throw error;
  }

  for (const [expectedKeys, expectedOptions] of expectedIndexes) {
    const exists = actualIndexes.some(
      (actual) =>
        isDeepStrictEqual(actual.key, expectedKeys) &&
        actual.unique === true &&
        isDeepStrictEqual(
          actual.partialFilterExpression,
          expectedOptions.partialFilterExpression,
        ),
    );

    if (!exists) {
      throw new Error(
        `Missing required unique MongoDB index for ${model.modelName}: ${Object.keys(expectedKeys).join(", ")}; run pnpm db:indexes.`,
      );
    }
  }
};

const connectDB = async (uri = envConfig.MONGO_URI) => {
  if (!uri) {
    throw new Error("MongoDB URI is required to connect");
  }

  const { default: mongoose } = await import("mongoose");
  const connection = await mongoose.connect(uri, { autoIndex: false });

  for (const modelName of mongoose.modelNames()) {
    await assertUniqueIndexesPresent(mongoose.model(modelName));
  }

  if (envConfig.NODE_ENV === "development") {
    console.info(
      `${chalk.greenBright("MongoDB connected:")} ${chalk.yellowBright(connection.connection.host)}`,
    );
  } else {
    logger.info(
      { component: "mongodb", host: connection.connection.host },
      "MongoDB connected",
    );
  }

  return connection;
};

export default connectDB;
