import { HttpException, HttpStatus } from '@nestjs/common';

// Custom exception that ensures a JSON response with statusCode and message.
export class ConflictJsonException extends HttpException {
  constructor(message: string = 'Conflict') {
    super(
      {
        statusCode: HttpStatus.CONFLICT,
        message,
        error: 'Conflict',
      },
      HttpStatus.CONFLICT,
    );
  }
}
