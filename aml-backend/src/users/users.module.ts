import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { User } from './user.entity';
import { AnalysisSession } from '../analyses/entities/analysis-session.entity';
import { AnalysisResult } from '../analyses/entities/analysis-result.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, AnalysisSession, AnalysisResult])],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}

