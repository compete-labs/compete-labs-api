import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AiScoringService } from './ai-scoring.service.js';

@Module({
  imports: [PrismaModule],
  providers: [AiScoringService],
  exports: [AiScoringService],
})
export class AiScoringModule {}
