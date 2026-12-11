import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateDraftSubmissionDto {
  @ApiPropertyOptional({ example: 'My Awesome Project' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ example: 'Description of project' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'QmXyz...' })
  @IsOptional()
  @IsString()
  document_cid?: string;
}

