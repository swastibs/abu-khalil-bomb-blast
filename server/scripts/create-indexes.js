import mongoose from "mongoose";
import envConfig from "../src/common/config/envConfig.js";
import logger from "../src/common/utils/logger.js";
import "../src/modules/auth/auth.model.js";
import "../src/modules/auth/models/auth-token.model.js";
import "../src/modules/auth/models/refresh-token.model.js";
import "../src/modules/habits/habit.model.js";
import "../src/modules/habits/habit-log.model.js";
import "../src/modules/tasks/task.model.js";
import { assertUniqueIndexesPresent } from "../src/common/config/db.js";

try {
  if (!envConfig.MONGO_URI) {
    throw new Error("MongoDB URI is required to create indexes.");
  }

  await mongoose.connect(envConfig.MONGO_URI, { autoIndex: false });

  for (const modelName of mongoose.modelNames()) {
    await mongoose.model(modelName).createIndexes();
  }

  for (const modelName of mongoose.modelNames()) {
    await assertUniqueIndexesPresent(mongoose.model(modelName));
  }

  logger.info("MongoDB indexes created and verified");
} catch (error) {
  logger.error(
    { errorName: error.name, errorCode: error.code },
    "MongoDB index deployment failed",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
