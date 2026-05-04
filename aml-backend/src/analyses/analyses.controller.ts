import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Get,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Req,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SkipThrottle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { AnalysesService } from './analyses.service';
import { ScanTxidDto } from './dto/scan-txid.dto';
import type { UploadedMemoryFile } from './types/uploaded-file.type';

@Controller('analyses')
@UseGuards(AuthGuard('jwt'))
export class AnalysesController {
  constructor(private readonly analyses: AnalysesService) {}

  /** Single TXID — body JSON; forwards to Python /analyze-transaction. */
  @Post('scan')
  async scan(@Body() dto: ScanTxidDto, @Req() req: any) {
    return this.analyses.scanTxid(dto, req.user.id);
    // return null;
  }

  /** Batch file upload — multipart form; forwards to Python /analyze-transactions-file. */
  @SkipThrottle()
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async uploadTransactions(
    @UploadedFile() file: UploadedMemoryFile | undefined,
    @Req() req: any,
    @Query('threshold') threshold: 'std' | 'adj' = 'std',
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException(
        'Missing file field "file" or empty upload.',
      );
    }
    if (threshold !== 'std' && threshold !== 'adj') {
      throw new BadRequestException('threshold must be std or adj');
    }
    // return null;

    return this.analyses.uploadTransactionsFile(file, threshold, req.user.id);
  }

  @Get('history')
  async getHistory(
    @Req() req: any,
    @Query('page') page: string = '1',
    @Query('pageSize') pageSize: string = '50',
  ) {
    // return null;

    return this.analyses.getHistory(req.user.id, Number(page), Number(pageSize));
  }
}
