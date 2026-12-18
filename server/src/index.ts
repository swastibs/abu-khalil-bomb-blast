import chalk from "chalk";
import { createServer } from "node:http";
import { envConfig } from "./shared/config/envConfig.js";
import app from "./app.js";

function main() {
  const server = createServer(app);

  server.listen(envConfig.PORT, () => {
    const url = chalk.cyan.underline(`http://localhost:${envConfig.PORT}`);
    const env = chalk.yellow.bold(envConfig.NODE_ENV);

    console.log(
      `${chalk.green("Server is running in")} ${url} ${chalk.green("in")} ${env} ${chalk.green("NODE ENV")}`,
    );
  });
}

main();
