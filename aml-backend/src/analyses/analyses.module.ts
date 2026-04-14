import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AmlAiModule } from '../aml-ai/aml-ai.module';
import { AnalysesController } from './analyses.controller';
import { AnalysesService } from './analyses.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisSession } from './entities/analysis-session.entity';
import { AnalysisResult } from './entities/analysis-result.entity';

@Module({
  imports: [
    AuthModule, 
    AmlAiModule,
    TypeOrmModule.forFeature([AnalysisSession, AnalysisResult]),
  ],
  controllers: [AnalysesController],
  providers: [AnalysesService],
})
export class AnalysesModule {}
