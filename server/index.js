import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import chalk from "chalk";
import connectDB from "./src/common/config/db.js";
import envConfig from "./src/common/config/envConfig.js";
import app from "./src/app.js";

export async function startServer() {
  if (envConfig.MONGO_URI) {
    await connectDB();
  }

  const server = createServer(app);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(envConfig.PORT, () => {
      server.off("error", reject);
      console.info(
        `Server is running on ${chalk.greenBright(`http://localhost:${envConfig.PORT}`)} in ${chalk.yellowBright(envConfig.NODE_ENV)} mode`,
      );
      resolve();
    });
  });

  return server;
}

const isExecutedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isExecutedDirectly) {
  startServer().catch((error) => {
    console.error(chalk.redBright("Failed to start server:"), error);
    process.exitCode = 1;
  });
}
