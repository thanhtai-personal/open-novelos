import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { resolveEndpointGroup } from '@server/root/common/http/endpoint-group.util';
import {
  isSafeRequestId,
  normalizeRequestId,
} from '@server/root/common/http/request-id.util';

interface HttpExceptionLike {
  getResponse: () => object | string;
  getStatus: () => number;
}

function requestPathWithoutQuery(request: Request): string {
  const candidate = request.path || request.originalUrl || request.url || '/';
  const queryIndex = candidate.indexOf('?');
  return queryIndex >= 0 ? candidate.slice(0, queryIndex) || '/' : candidate;
}

function statusFromParserError(exception: unknown): number | null {
  if (!(exception instanceof Error) || !('status' in exception)) return null;
  const status = Number(exception.status);
  return Number.isInteger(status) && status >= 400 && status <= 599
    ? status
    : null;
}

function isHttpExceptionLike(
  exception: unknown,
): exception is HttpExceptionLike {
  if (exception instanceof HttpException) return true;
  if (!exception || typeof exception !== 'object') return false;

  const candidate = exception as Partial<HttpExceptionLike>;
  return (
    typeof candidate.getStatus === 'function' &&
    typeof candidate.getResponse === 'function'
  );
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttpException = isHttpExceptionLike(exception);
    const status = isHttpException
      ? exception.getStatus()
      : (statusFromParserError(exception) ?? HttpStatus.INTERNAL_SERVER_ERROR);

    const errorResponse = isHttpException ? exception.getResponse() : undefined;

    const normalized = this.normalizeErrorPayload(
      errorResponse,
      exception,
      status,
    );
    const requestId = this.resolveRequestId(request, response);
    const path = requestPathWithoutQuery(request);
    const endpointGroup = resolveEndpointGroup(path);
    this.logException({
      endpointGroup,
      exception,
      method: request.method,
      path,
      requestId,
      status,
      normalized,
    });

    response.status(status).json({
      ...normalized,
      statusCode: status,
      path,
      requestId,
      timestamp: new Date().toISOString(),
    });
  }

  private resolveRequestId(request: Request, response: Response): string {
    const existing = response.getHeader('x-request-id');
    if (typeof existing === 'string' && isSafeRequestId(existing.trim())) {
      return existing.trim();
    }

    const headerValue = request.headers['x-request-id'];
    const fromHeader =
      typeof headerValue === 'string'
        ? headerValue.trim()
        : Array.isArray(headerValue)
          ? (headerValue[0] ?? '').trim()
          : '';
    const requestId = normalizeRequestId(fromHeader);
    response.setHeader('x-request-id', requestId);
    return requestId;
  }

  private logException(input: {
    endpointGroup: string;
    exception: unknown;
    method: string;
    normalized: Record<string, unknown>;
    path: string;
    requestId: string;
    status: number;
  }): void {
    const {
      endpointGroup,
      exception,
      method,
      normalized,
      path,
      requestId,
      status,
    } = input;
    const statusFamily = `${Math.floor(status / 100)}xx`;
    const rawError = status >= 500 ? 'Internal Server Error' : normalized.error;
    const rawCode = normalized.code;
    const payload: Record<string, unknown> = {
      requestId,
      method,
      path,
      endpointGroup,
      status,
      statusFamily,
      errorCode: typeof rawCode === 'string' ? rawCode : null,
      error:
        typeof rawError === 'string'
          ? rawError
          : Array.isArray(rawError)
            ? rawError.join('; ')
            : (rawError ?? 'Request failed'),
      exceptionType:
        exception instanceof Error && exception.name
          ? exception.name
          : 'UnknownError',
    };

    if (
      status < 500 &&
      process.env.NODE_ENV !== 'production' &&
      exception instanceof Error
    ) {
      payload.stack = exception.stack ?? null;
    }

    if (status >= 500) {
      console.warn('[api-error]', payload);
      return;
    }

    console.info('[api-error]', payload);
  }

  private normalizeErrorPayload(
    errorResponse: string | object | undefined,
    exception: unknown,
    status: number,
  ): Record<string, unknown> {
    if (status >= 500) {
      return { error: 'Internal Server Error' };
    }

    if (typeof errorResponse === 'string') {
      return { error: errorResponse };
    }

    if (errorResponse && typeof errorResponse === 'object') {
      const payload = { ...(errorResponse as Record<string, unknown>) };
      if (!('error' in payload) && 'message' in payload) {
        payload.error = payload.message;
      }
      return payload;
    }

    if (exception instanceof Error) {
      return { error: exception.message };
    }

    return {
      error: status === 500 ? 'Internal Server Error' : 'Request failed',
    };
  }
}
