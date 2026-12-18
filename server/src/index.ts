import chalk from "chalk";
import { createServer } from "node:http";
import app from "./app.js";
import { envConfig } from "./shared/config/envConfig.js";
import { connectMongo, disconnectMongo } from "./shared/config/connectMongo.js";

async function main() {
  try {
    await connectMongo();
  } catch (err) {
    console.error(chalk.red("MongoDB startup failed:"), err);
    process.exit(1);
  }

  const server = createServer(app);

  server.listen(envConfig.PORT, () => {
    const url = chalk.cyan.underline(`http://localhost:${envConfig.PORT}`);
    const env = chalk.yellow.bold(envConfig.NODE_ENV);

    console.log(
      `${chalk.green("Server is running in")} ${url} ${chalk.green("in")} ${env} ${chalk.green("NODE ENV")}`,
    );
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
}

void main();
