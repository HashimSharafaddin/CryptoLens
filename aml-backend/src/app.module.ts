import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AmlAiModule } from './aml-ai/aml-ai.module';
import { AnalysesModule } from './analyses/analyses.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WatchlistsModule } from './watchlists/watchlists.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST ?? 'localhost',
      port: parseInt(process.env.DB_PORT ?? '5432', 10),
      username: process.env.DB_USERNAME ?? 'root',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME ?? 'aml_proj_db',
      autoLoadEntities: true,
      synchronize: process.env.DB_SYNCHRONIZE !== 'false',

      // type: 'mysql',
      // host: process.env.DB_HOST ?? 'localhost',
      // port: parseInt(process.env.DB_PORT ?? '3306', 10),
      // username: process.env.DB_USERNAME ?? 'root',
      // password: process.env.DB_PASSWORD ?? '',
      // database: process.env.DB_NAME ?? 'aml_proj_db',
      // autoLoadEntities: true,
      // synchronize: process.env.DB_SYNCHRONIZE !== 'false',
    }),

    AuthModule,
    UsersModule,
    AmlAiModule,
    AnalysesModule,
    WatchlistsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
