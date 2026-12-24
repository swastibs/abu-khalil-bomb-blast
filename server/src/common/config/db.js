import chalk from "chalk";
import envConfig from "./envConfig.js";
import logger from "../utils/logger.js";

const connectDB = async (uri = envConfig.MONGO_URI) => {
  if (!uri) {
    throw new Error("MongoDB URI is required to connect");
  }

  const { default: mongoose } = await import("mongoose");
  const connection = await mongoose.connect(uri, { autoIndex: true });

  for (const modelName of mongoose.modelNames()) {
    try {
      await mongoose.model(modelName).init();
    } catch (error) {
      if (error?.code === 85 || error?.codeName === "IndexOptionsConflict") {
        logger.warn(
          { component: "mongodb", modelName, errorCode: error.code },
          "MongoDB index options conflict; continuing with existing indexes",
        );
        continue;
      }
      throw error;
    }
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
