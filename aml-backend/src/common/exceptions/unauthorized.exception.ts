import { HttpException, HttpStatus } from '@nestjs/common';

// Custom exception that ensures a JSON response with statusCode and message.
export class UnauthorizedJsonException extends HttpException {
  constructor(message: string = 'Unauthorized') {
    super(
      {
        statusCode: HttpStatus.UNAUTHORIZED,
        message,
        error: 'Unauthorized',
      },
      HttpStatus.UNAUTHORIZED,
    );
  }
}
