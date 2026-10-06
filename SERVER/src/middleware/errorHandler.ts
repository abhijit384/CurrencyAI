import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof ZodError)
    return res
      .status(400)
      .json({
        code: 'VALIDATION_ERROR',
        message: 'Please check the submitted information.',
        issues: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
  const value = error as { status?: number; code?: string; message?: string; details?: unknown };
  return res
    .status(value.status ?? 500)
    .json({
      code: value.code ?? 'SERVER_ERROR',
      message: value.status ? value.message : 'CurrencyAI could not complete the request.',
      ...(value.details ? { details: value.details } : {}),
    });
}
