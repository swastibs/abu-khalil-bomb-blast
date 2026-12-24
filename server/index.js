import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import chalk from "chalk";
import connectDB from "./src/common/config/db.js";
import { closeRedis, connectRedis } from "./src/common/config/redis.js";
import envConfig from "./src/common/config/envConfig.js";
import logger from "./src/common/utils/logger.js";

export async function startServer() {
  try {
    await connectRedis();
    const { default: app } = await import("./src/app.js");
    await connectDB();
    return await listen(app);
  } catch (error) {
    await Promise.allSettled([mongoose.disconnect(), closeRedis()]);
    throw error;
  }
}

async function listen(app) {
  const server = createServer(app);

  try {
    await new Promise((resolve, reject) => {
      const onError = (error) => {
        server.off("listening", onListening);
        reject(error);
      };
      const onListening = () => {
        server.off("error", onError);
        resolve();
      };

      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(envConfig.PORT);
    });
  } catch (error) {
    await Promise.allSettled([mongoose.disconnect(), closeRedis()]);
    throw error;
  }

  const address = server.address();
  const url = `http://localhost:${typeof address === "object" ? address.port : envConfig.PORT}`;

  if (envConfig.NODE_ENV === "development") {
    console.info(
      `Server is running on ${chalk.greenBright(url)} in ${chalk.yellowBright(envConfig.NODE_ENV)} mode`,
    );
  } else {
    logger.info({ url, environment: envConfig.NODE_ENV }, "Server listening");
  }

  return server;
}

const isExecutedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

const shutdownServer = async (server, signal) => {
  logger.info({ signal }, "Graceful shutdown started");
  const forceShutdownTimer = setTimeout(() => {
    logger.fatal("Graceful shutdown timed out");
    server.closeAllConnections();
  }, 10000);
  forceShutdownTimer.unref();

  try {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await Promise.all([mongoose.disconnect(), closeRedis()]);
    logger.info("Graceful shutdown completed");
  } finally {
    clearTimeout(forceShutdownTimer);
  }
};

if (isExecutedDirectly) {
  startServer()
    .then((server) => {
      let shuttingDown = false;

      for (const signal of ["SIGINT", "SIGTERM"]) {
        process.once(signal, () => {
          if (shuttingDown) return;
          shuttingDown = true;
          shutdownServer(server, signal).catch((error) => {
            logger.error(
              { errorName: error.name, errorCode: error.code },
              "Graceful shutdown failed",
            );
            process.exitCode = 1;
          });
        });
      }
    })
    .catch((error) => {
      if (envConfig.NODE_ENV === "development") {
        console.error(chalk.redBright("Failed to start server"));
      }
      logger.fatal(
        { errorName: error.name, errorCode: error.code },
        "Failed to start server",
      );
      process.exitCode = 1;
    });
}
