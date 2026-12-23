import { randomUUID } from "node:crypto";
import pinoHttp from "pino-http";
import logger from "../utils/logger.js";

const requestIdPattern = /^[A-Za-z0-9._-]{1,64}$/;

const requestLogger = pinoHttp({
  logger,
  genReqId(req, res) {
    const incomingId = req.headers["x-request-id"];
    const requestId =
      typeof incomingId === "string" && requestIdPattern.test(incomingId)
        ? incomingId
        : randomUUID();

    res.setHeader("x-request-id", requestId);
    return requestId;
  },
  serializers: {
    req(req) {
      return {
        id: req.id,
        method: req.method,
        url: req.url.split("?")[0],
        remoteAddress: req.remoteAddress,
      };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
  customLogLevel(req, res, err) {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  customErrorObject(req, res, err) {
    return {
      err: { type: err.name, code: err.code },
      requestId: req.id,
    };
  },
});

export default requestLogger;
