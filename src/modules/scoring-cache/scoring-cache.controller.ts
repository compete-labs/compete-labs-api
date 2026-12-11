import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ScoringCacheService } from './scoring-cache.service.js';
import { QueryScoringCacheDto } from './dto/query-scoring-cache.dto.js';

@ApiTags('Scoring Cache')
@Controller('scoring-caches')
export class ScoringCacheController {
  constructor(private readonly scoringCacheService: ScoringCacheService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all scoring cache rows',
    description:
      'Query hasil AI scoring dari tabel scoring_cache (result JSON: scoring_hash, criteria, final_score, overall_feedback) beserta submission_project terkait.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({
    name: 'submission_project_id',
    required: false,
    type: String,
    description: 'Filter by submission_project_id (ULID)',
  })
  @ApiQuery({
    name: 'competition_id',
    required: false,
    type: String,
    description:
      'Filter by competition (competition.id ULID atau on-chain competition_id)',
  })
  @ApiQuery({
    name: 'scoring_hash',
    required: false,
    type: String,
    description: 'Filter by scoring_hash (exact match)',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Partial search on submission_project_id or scoring_hash',
  })
  @ApiResponse({
    status: 200,
    description: 'Scoring caches retrieved successfully',
  })
  async findAll(@Query() query: QueryScoringCacheDto) {
    return this.scoringCacheService.findAll(query);
  }

  @Get('submission/:submission_project_id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get scoring cache by submission project ID',
  })
  @ApiParam({
    name: 'submission_project_id',
    description: 'submission_project.id (ULID)',
    type: String,
    example: '01M9JXA0Q5EEW2XWR3C83ANBEV',
  })
  @ApiResponse({
    status: 200,
    description: 'Scoring cache retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Scoring cache not found' })
  async findBySubmissionProject(
    @Param('submission_project_id') submissionProjectId: string,
  ) {
    return this.scoringCacheService.findBySubmissionProjectId(
      submissionProjectId,
    );
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get scoring cache by ID',
  })
  @ApiParam({
    name: 'id',
    description: 'Scoring cache ID (ULID)',
    type: String,
    example: '01M9JZ6XN6QJMDFA124JCRDFZM',
  })
  @ApiResponse({
    status: 200,
    description: 'Scoring cache retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Scoring cache not found' })
  async findOne(@Param('id') id: string) {
    return this.scoringCacheService.findOne(id);
  }
}
