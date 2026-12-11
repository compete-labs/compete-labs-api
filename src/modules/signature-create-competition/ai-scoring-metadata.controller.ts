import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthSessionGuard } from '../../auth/auth-session.guard.js';
import { SaveAiScoringMetadataDto } from './dto/save-ai-scoring-metadata.dto.js';
import { SignatureCreateCompetitionService } from './signature-create-competition.service.js';

@ApiTags('AI Scoring Metadata')
@Controller('chains/:chain_id/competitions')
@UseGuards(AuthSessionGuard)
@ApiBearerAuth()
export class AiScoringMetadataController {
  constructor(private readonly service: SignatureCreateCompetitionService) {}

  @Post('ai-scoring')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Save AI scoring metadata for an indexed competition',
    description:
      'Menyimpan `cases` ke tabel case_submission serta `evaluationCriteria` (criteria, instruction, weight, rubric level 0-4) ke tabel evaluation_criteria + rubric_level. Competition di-resolve dari `tx_hash`, `competition_id` (ULID/on-chain), atau `cid` (guidebook_cid). Dipakai setelah transaksi createCompetition terkonfirmasi dan indexer sudah membuat baris competition.',
  })
  @ApiParam({ name: 'chain_id', required: true, type: Number })
  @ApiBody({ type: SaveAiScoringMetadataDto })
  @ApiResponse({ status: 201, description: 'AI scoring metadata saved' })
  @ApiResponse({ status: 400, description: 'Invalid payload' })
  @ApiResponse({ status: 404, description: 'Competition not found yet' })
  async save(
    @Param('chain_id', ParseIntPipe) chainId: number,
    @Body() dto: SaveAiScoringMetadataDto,
  ) {
    return this.service.saveAiScoringMetadata(chainId, dto);
  }
}
