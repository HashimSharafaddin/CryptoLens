import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

export interface JsonErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const result = this.normalize(exception);
    this.logger.warn(
      `${request.method} ${request.url} -> ${result.statusCode} ${JSON.stringify(result.body)}`,
    );

    response
      .status(result.statusCode)
      .setHeader('Content-Type', 'application/json')
      .json(result.body);
  }

  private normalize(exception: unknown): { statusCode: number; body: JsonErrorResponse } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      const body: JsonErrorResponse =
        typeof exceptionResponse === 'object' && exceptionResponse !== null
          ? (exceptionResponse as JsonErrorResponse)
          : { statusCode: status, message: (exceptionResponse as string) || exception.message };
      if (typeof body.message === 'string' && !body.statusCode) {
        body.statusCode = status;
      }
      return {
        statusCode: status,
        body: {
          statusCode: body.statusCode ?? status,
          message: body.message ?? exception.message,
          ...(body.error != null && { error: body.error }),
        },
      };
    }

    const message =
      exception instanceof Error ? exception.message : 'Internal server error';
    this.logger.error(message, exception instanceof Error ? exception.stack : undefined);
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
        error: message,
      },
    };
  }
}
