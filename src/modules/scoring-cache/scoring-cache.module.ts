import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { ScoringCacheController } from './scoring-cache.controller.js';
import { ScoringCacheService } from './scoring-cache.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ScoringCacheController],
  providers: [ScoringCacheService],
  exports: [ScoringCacheService],
})
export class ScoringCacheModule {}
