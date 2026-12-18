// Express 4 does not catch rejected promises from async route handlers:
// a DB error inside `async (req, res) => {...}` becomes an unhandled
// rejection — the request hangs and Node's default is to crash the
// process (one bad query takes every clinic offline). Wrap every async
// handler so failures reach the JSON error middleware in index.ts.

import type { NextFunction, Request, RequestHandler, Response } from "express";

type AsyncHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<unknown>;

export function asyncHandler(fn: AsyncHandler): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
