import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateSubmissionDto {
  @ApiProperty({ example: 'My Awesome Project' })
  @IsString()
  title!: string;

  @ApiPropertyOptional({ example: 'Description of project' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'QmXyz...',
    description:
      'IPFS document reference: raw CID, ipfs://<cid>, gateway URL (http(s)://host/ipfs/<cid>), or any direct http(s) document URL.',
  })
  @IsString()
  document_cid!: string;
}
