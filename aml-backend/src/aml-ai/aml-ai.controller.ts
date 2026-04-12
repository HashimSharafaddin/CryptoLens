import {
  Body,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { AmlAiService } from './aml-ai.service';
import { AnalyzeTransactionDto } from './dto/analyze-transaction.dto';

@Controller('aml-ai')
@UseGuards(AuthGuard('jwt'))
export class AmlAiController {
  constructor(private readonly amlAiService: AmlAiService) {}

  /** Proxies to FastAPI GET /health (no JWT required on Python side). */
  @Get('health')
  async health() {
    return this.amlAiService.health();
  }

  /** Proxies to FastAPI POST /analyze-transaction */
  @Post('analyze-transaction')
  async analyzeTransaction(@Body() dto: AnalyzeTransactionDto) {
    return this.amlAiService.analyzeTransaction(dto);
  }

  /** Proxies file upload to FastAPI POST /analyze-transactions-file */
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('threshold') threshold?: 'std' | 'adj',
  ) {
    return this.amlAiService.analyzeTransactionsFile(
      {
        buffer: file.buffer,
        originalname: file.originalname,
        mimetype: file.mimetype,
      },
      threshold || 'std',
    );
  }
}
