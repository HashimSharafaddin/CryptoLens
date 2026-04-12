import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AmlAiController } from './aml-ai.controller';
import { AmlAiService } from './aml-ai.service';

@Module({
  imports: [AuthModule],
  controllers: [AmlAiController],
  providers: [AmlAiService],
  exports: [AmlAiService],
})
export class AmlAiModule {}
