import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class QueryScoringCacheDto {
  @ApiPropertyOptional({ example: 1, description: 'Page number (1-based)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, description: 'Items per page (max 100)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    example: '01M9JVK7Z6XZTN9P5VY5889M07',
    description:
      'Filter by competition (competition.id ULID atau on-chain competition_id)',
  })
  @IsOptional()
  @IsString()
  competition_id?: string;

  @ApiPropertyOptional({
    example: '01M9JXA0Q5EEW2XWR3C83ANBEV',
    description: 'Filter by submission_project_id (ULID)',
  })
  @IsOptional()
  @IsString()
  submission_project_id?: string;

  @ApiPropertyOptional({
    example: '849d5626d928...',
    description: 'Filter by scoring_hash (exact match)',
  })
  @IsOptional()
  @IsString()
  scoring_hash?: string;

  @ApiPropertyOptional({
    example: '01M9J',
    description: 'Search by partial submission_project_id or scoring_hash',
  })
  @IsOptional()
  @IsString()
  search?: string;
}
