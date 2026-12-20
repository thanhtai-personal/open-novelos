import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Express, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from '@server/root/app.module';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { loadServerEnvFiles } from '@server/root/common/config/env-loader';
import { GlobalHttpExceptionFilter } from '@server/root/common/filters/global-http-exception.filter';
import { configureRequestBodyParsing } from '@server/root/common/http/request-body-parsing';
import { isCorsOriginAllowed } from '@server/root/common/http/cors-origin.util';
import { RequestLoggingInterceptor } from '@server/root/common/interceptors/request-logging.interceptor';
import {
  buildAuthorMcpProtectedResourceMetadata,
  resolveAuthorMcpRequestBaseUrl,
} from '@server/root/modules/author-mcp/author-mcp-oauth';

function toOriginSet(origins: string[]): Set<string> {
  return new Set(
    origins
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  );
}

function buildSwaggerUiHtml(options: {
  title: string;
  swaggerJsonPath: string;
}): string {
  const swaggerJsonUrl = `/${options.swaggerJsonPath}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${options.title}</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.32.15/swagger-ui.css" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #fafafa;
    }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.32.15/swagger-ui-bundle.js"></script>
  <script src="https://unpkg.com/swagger-ui-dist@5.32.15/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "${swaggerJsonUrl}",
        dom_id: "#swagger-ui",
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: "BaseLayout",
        deepLinking: true,
        persistAuthorization: false,
        displayRequestDuration: true,
        docExpansion: "none",
        operationsSorter: "alpha",
        tagsSorter: "alpha"
      });
    };
  </script>
</body>
</html>`;
}

function setupSwagger(app: INestApplication, config: AppConfigService): void {
  if (!config.swaggerEnabled) {
    console.info('[swagger]', {
      enabled: false,
      reason: 'SWAGGER_ENABLED=false',
    });
    return;
  }

  const builder = new DocumentBuilder()
    .setTitle('NovelOS API')
    .setDescription(
      'Central NovelOS API for story workflow, authentication, publishing, credits, and reader services',
    )
    .setVersion(`v${config.apiVersion}`)
    .addServer(`/${config.apiPrefix}/v${config.apiVersion}`)
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Supabase access token',
      },
      'bearer',
    );

  const document = SwaggerModule.createDocument(app, builder.build());
  const expressApp = app.getHttpAdapter().getInstance() as Express;
  const uiPath = `/${config.swaggerPath}`;
  const jsonPath = `/${config.swaggerJsonPath}`;

  expressApp.get(uiPath, (_request: Request, response: Response) => {
    response.type('text/html').send(
      buildSwaggerUiHtml({
        title: 'NovelOS API Docs',
        swaggerJsonPath: config.swaggerJsonPath,
      }),
    );
  });
  expressApp.get(`${uiPath}/`, (_request: Request, response: Response) => {
    response.redirect(uiPath);
  });
  expressApp.get(jsonPath, (_request: Request, response: Response) => {
    response.json(document);
  });

  console.info('[swagger]', {
    enabled: true,
    uiPath,
    jsonPath,
    mode: 'cdn-ui',
  });
}

function setupRootRedirect(
  expressApp: Express,
  config: AppConfigService,
): void {
  expressApp.get('/', (_request: Request, response: Response) => {
    response.redirect(302, config.webBaseUrl);
  });
}

function setupMcpOAuthMetadata(
  expressApp: Express,
  config: AppConfigService,
): void {
  expressApp.get(
    [
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/api/v1/mcp',
    ],
    (request: Request, response: Response) =>
      response.json(
        buildAuthorMcpProtectedResourceMetadata(
          config,
          resolveAuthorMcpRequestBaseUrl(request),
        ),
      ),
  );
}

function setupOpenAiAppsDomainVerification(
  expressApp: Express,
  config: AppConfigService,
): void {
  expressApp.get(
    '/.well-known/openai-apps-challenge',
    (_request: Request, response: Response) => {
      if (!config.openAiAppsDomainVerificationToken) {
        response.sendStatus(404);
        return;
      }
      response
        .type('text/plain')
        .send(config.openAiAppsDomainVerificationToken);
    },
  );
}

async function bootstrap() {
  loadServerEnvFiles();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    cors: false,
    rawBody: true,
  });
  const config = app.get(AppConfigService);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          connectSrc: ["'self'"],
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
        },
      },
      strictTransportSecurity: config.isProduction
        ? { includeSubDomains: true, maxAge: 31_536_000 }
        : false,
    }),
  );
  configureRequestBodyParsing(app, config.httpJsonBodyLimitBytes, {
    path: `/${config.apiPrefix}/v${config.apiVersion}/mcp`,
    jsonBodyLimitBytes: config.mcpJsonBodyLimitBytes,
  });
  const expressApp = app.getHttpAdapter().getInstance();
  if (config.trustProxyHops > 0) {
    expressApp.set('trust proxy', config.trustProxyHops);
  }
  expressApp.disable('x-powered-by');
  config.assertRequiredRuntimeEnv();
  setupRootRedirect(expressApp, config);
  setupMcpOAuthMetadata(expressApp, config);
  setupOpenAiAppsDomainVerification(expressApp, config);

  app.setGlobalPrefix(config.apiPrefix);
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: config.apiVersion,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());
  const allowedOrigins = toOriginSet(config.corsAllowedOrigins);
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (
        isCorsOriginAllowed({
          allowedOrigins,
          isProduction: config.isProduction,
          origin,
        })
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Idempotency-Key',
      'Mcp-Session-Id',
      'MCP-Protocol-Version',
      'Last-Event-ID',
      'x-request-id',
      'x-registration-site',
    ],
    exposedHeaders: [
      'Content-Disposition',
      'Content-Type',
      'Mcp-Session-Id',
      'MCP-Protocol-Version',
      'WWW-Authenticate',
    ],
    credentials: true,
  });

  setupSwagger(app, config);

  await app.listen(config.port);
  console.info('[server-bootstrap]', {
    port: config.port,
    apiPrefix: `/${config.apiPrefix}/v${config.apiVersion}`,
    nodeEnv: config.nodeEnv,
  });
}

void bootstrap();
