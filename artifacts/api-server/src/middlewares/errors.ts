import type { ErrorRequestHandler, RequestHandler } from "express";

/** Ids in the path must be positive 32-bit integers. */
export const validateIds: RequestHandler = (req, res, next) => {
  const bad = Object.entries(req.params).some(
    ([key, value]) =>
      /^(id|itemId|messageId|gateNumber)$/.test(key) &&
      !(/^\d{1,9}$/.test(String(value)) && (key === "gateNumber" || Number(value) > 0)),
  );
  if (bad) {
    res.status(400).json({ error: "Invalid id." });
    return;
  }
  next();
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const status = typeof err?.status === "number" && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) req.log.error({ err }, "Request failed");
  if (res.headersSent) {
    res.end();
    return;
  }
  res.status(status).json({
    error:
      status === 413 ? "The request is too large." : status < 500 ? "The request could not be read." : "Something went wrong. Please try again.",
  });
};
