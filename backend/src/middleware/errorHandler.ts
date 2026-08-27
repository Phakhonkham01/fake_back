import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';
import { isProd } from '../config/env';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: { code: 'ROUTE_NOT_FOUND', message: `${req.method} ${req.originalUrl} does not exist.` },
  });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof ZodError) {
    apiError = ApiError.badRequest(
      'VALIDATION_ERROR',
      'Request validation failed.',
      err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  } else if (err instanceof SyntaxError && 'body' in err) {
    apiError = ApiError.badRequest('MALFORMED_JSON', 'Request body is not valid JSON.');
  } else {
    apiError = ApiError.internal('INTERNAL_ERROR', 'Something went wrong.');
  }

  if (apiError.status >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${apiError.status} ${apiError.code}`, {
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${apiError.status} ${apiError.code}`, apiError.message);
  }

  res.status(apiError.status).json({
    success: false,
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details !== undefined ? { details: apiError.details } : {}),
      ...(!isProd && apiError.status >= 500 && err instanceof Error ? { debug: err.message } : {}),
    },
  });
};
