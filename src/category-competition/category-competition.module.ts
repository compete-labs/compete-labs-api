import { Module } from '@nestjs/common';
import { CategoryCompetitionController } from './category-competition.controller.js';
import { CategoryCompetitionService } from './category-competition.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [CategoryCompetitionController],
  providers: [CategoryCompetitionService],
  exports: [CategoryCompetitionService],
})
export class CategoryCompetitionModule {}
