import chalk from "chalk";
import envConfig from "./envConfig.js";

const connectDB = async (uri = envConfig.MONGO_URI) => {
  if (!uri) {
    throw new Error("MONGO_URI is required to connect to MongoDB");
  }

  const { default: mongoose } = await import("mongoose");
  const connection = await mongoose.connect(uri);
  console.info(
    `${chalk.greenBright("MongoDB connected:")} ${chalk.yellowBright(envConfig.NODE_ENV)}`,
  );
  return connection;
};

export default connectDB;
