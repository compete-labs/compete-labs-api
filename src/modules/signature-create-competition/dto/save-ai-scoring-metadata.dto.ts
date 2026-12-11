import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { EvaluationCriteriaInputDto } from './create-signature-create-competition.dto.js';

export class SaveAiScoringMetadataDto {
  @ApiPropertyOptional({
    description: 'tx_hash competition yang sudah ter-index (cara paling akurat)',
    example: '0x8d05a12e...',
  })
  @IsOptional()
  @IsString()
  tx_hash?: string;

  @ApiPropertyOptional({
    description: 'competition.id (ULID) atau on-chain competition_id',
    example: '01M9JVK7Z6XZTN9P5VY5889M07',
  })
  @IsOptional()
  @IsString()
  competition_id?: string;

  @ApiPropertyOptional({
    description: 'IPFS CID metadata kompetisi (fallback: guidebook_cid)',
    example: 'QmYuZ37dLm3z9kLwQsxYhgTk6z99pXWp3CmTBJ4MXMbqco',
  })
  @IsOptional()
  @IsString()
  cid?: string;

  @ApiPropertyOptional({
    description: 'AI scoring theme cases',
    type: [String],
    example: ['Case 1: Smarter Campus and Learning.'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cases?: string[];

  @ApiPropertyOptional({
    description: 'AI scoring evaluation criteria + rubric level 0-4',
    type: () => [EvaluationCriteriaInputDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvaluationCriteriaInputDto)
  evaluationCriteria?: EvaluationCriteriaInputDto[];

  @ApiPropertyOptional({ description: 'Snake_case alias untuk evaluationCriteria' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvaluationCriteriaInputDto)
  evaluation_criteria?: EvaluationCriteriaInputDto[];
}
