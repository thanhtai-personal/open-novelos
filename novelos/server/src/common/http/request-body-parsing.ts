import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';

export function configureRequestBodyParsing(
  app: NestExpressApplication,
  jsonBodyLimitBytes: number,
  routeOverride?: { path: string; jsonBodyLimitBytes: number },
): void {
  if (routeOverride) {
    app.use(
      routeOverride.path,
      json({ limit: routeOverride.jsonBodyLimitBytes }),
    );
  }
  app.useBodyParser('json', { limit: jsonBodyLimitBytes });
  app.useBodyParser('urlencoded', {
    extended: true,
    limit: jsonBodyLimitBytes,
  });
}
