import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { QueryScoringCacheDto } from './dto/query-scoring-cache.dto.js';

const SUBMISSION_SELECT = {
  id: true,
  title: true,
  description: true,
  document_cid: true,
  team_id: true,
  created_at: true,
  team: { select: { id: true, name: true, competition_id: true } },
} as const;

@Injectable()
export class ScoringCacheService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryScoringCacheDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? Math.min(query.limit, 100) : 20;
    const skip = (page - 1) * limit;

    const where: any = { deleted_at: null };

    if (query.submission_project_id) {
      where.submission_project_id = query.submission_project_id.trim();
    }
    if (query.competition_id) {
      const competitionKey = query.competition_id.trim();
      const competition = await this.prisma.competition.findFirst({
        where: {
          OR: [{ id: competitionKey }, { competition_id: competitionKey }],
          deleted_at: null,
        },
        select: { id: true },
      });
      where.submission_project = {
        team: { competition_id: competition ? competition.id : competitionKey },
      };
    }
    if (query.scoring_hash) {
      where.scoring_hash = query.scoring_hash.trim();
    }
    if (query.search && query.search.trim() !== '') {
      const search = query.search.trim();
      where.OR = [
        { scoring_hash: { contains: search, mode: 'insensitive' } },
        { submission_project_id: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.scoringCache.count({ where }),
      this.prisma.scoringCache.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: { submission_project: { select: SUBMISSION_SELECT } },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      data: rows,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      message: 'Scoring caches retrieved successfully',
      errors: null,
    };
  }

  async findOne(id: string) {
    const row = await this.prisma.scoringCache.findFirst({
      where: { id, deleted_at: null },
      include: { submission_project: { select: SUBMISSION_SELECT } },
    });

    if (!row) {
      throw new NotFoundException(`Scoring cache with id '${id}' not found`);
    }

    return {
      data: row,
      message: 'Scoring cache retrieved successfully',
      errors: null,
    };
  }

  async findBySubmissionProjectId(submissionProjectId: string) {
    const row = await this.prisma.scoringCache.findFirst({
      where: { submission_project_id: submissionProjectId, deleted_at: null },
      include: { submission_project: { select: SUBMISSION_SELECT } },
    });

    if (!row) {
      throw new NotFoundException(
        `Scoring cache for submission project '${submissionProjectId}' not found`,
      );
    }

    return {
      data: row,
      message: 'Scoring cache retrieved successfully',
      errors: null,
    };
  }
}
