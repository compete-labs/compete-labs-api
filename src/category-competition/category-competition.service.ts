import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CategoryCompetitionService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(search?: string) {
    const where: any = {
      deleted_at: null,
    };

    if (search && search.trim() !== '') {
      where.title = {
        contains: search.trim(),
        mode: 'insensitive',
      };
    }

    const categories = await this.prisma.categoryCompetition.findMany({
      where,
      orderBy: {
        title: 'asc',
      },
    });

    return {
      data: categories,
      message: 'Categories retrieved successfully',
      errors: null,
    };
  }

  async findOne(id: string) {
    const category = await this.prisma.categoryCompetition.findFirst({
      where: {
        id,
        deleted_at: null,
      },
    });

    if (!category) {
      throw new NotFoundException(`Category competition with id '${id}' not found`);
    }

    return {
      data: category,
      message: 'Category retrieved successfully',
      errors: null,
    };
  }
}
