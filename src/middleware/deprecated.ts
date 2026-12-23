import type { NextFunction, Request, Response } from 'express';

export const deprecated =
  (successor: string, deprecatedAt: Date, sunsetAt: Date) =>
  (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Deprecation', `@${String(Math.floor(deprecatedAt.getTime() / 1000))}`);
    res.setHeader('Sunset', sunsetAt.toUTCString());
    res.setHeader('Link', `<${successor}>; rel="successor-version"`);
    // If the current date is past the sunset date, respond with a 410 Gone status code and an error message.
    if (Date.now() >= sunsetAt.getTime()) {
      res.status(410).json({
        error: {
          code: 'GONE',
          message: `This endpoint was removed on ${sunsetAt.toISOString().slice(0, 10)}. Use ${successor} instead.`,
        },
      });
      return;
    }
    next();
  };
