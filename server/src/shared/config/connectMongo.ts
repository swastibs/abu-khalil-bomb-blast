import chalk from "chalk";
import mongoose from "mongoose";
import { envConfig } from "../config/envConfig.js";

let listenersAttached = false;

function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  const { connection } = mongoose;

  connection.on("connected", () => {
    console.log(chalk.green(`MongoDB connected (${envConfig.NODE_ENV})`));
  });

  connection.on("disconnected", () => {
    console.log(chalk.yellow(`MongoDB disconnected (${envConfig.NODE_ENV})`));
  });

  connection.on("reconnected", () => {
    console.log(chalk.cyan(`MongoDB reconnected (${envConfig.NODE_ENV})`));
  });

  connection.on("error", (err: unknown) => {
    console.error(chalk.red("MongoDB connection error:"), err);
  });
}

export async function connectMongo(): Promise<void> {
  if (!envConfig.MONGODB_URI) {
    throw new Error(
      `MONGODB_URI is missing for NODE_ENV="${envConfig.NODE_ENV}"`,
    );
  }

  attachConnectionListeners();

  const isProd = envConfig.NODE_ENV === "production";

  mongoose.set("strictQuery", true);
  mongoose.set("sanitizeFilter", true);

  await mongoose.connect(envConfig.MONGODB_URI, {
    maxPoolSize: isProd ? 50 : 10,
    minPoolSize: isProd ? 5 : 0,
    serverSelectionTimeoutMS: 5_000,
    socketTimeoutMS: 45_000,
    autoIndex: !isProd,
  });
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
