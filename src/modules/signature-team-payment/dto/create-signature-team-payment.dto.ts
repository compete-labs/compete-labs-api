import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateSignatureTeamPaymentDto {
  @ApiPropertyOptional({
    description:
      'Competition ID (database ULID `competition.id` or on-chain `competition.competition_id` uint256 string). Required if not passed in the URL path.',
    example: '1',
  })
  @IsOptional()
  competition_id?: string | number;

  @ApiPropertyOptional({
    description: 'CamelCase alias for competition_id',
    example: '1',
  })
  @IsOptional()
  competitionId?: string | number;

  @ApiPropertyOptional({
    description:
      'Solidity parameter alias for competition ID (_competitionId in paymentCreateTeam(_competitionId, cid, _signature))',
    example: '1',
  })
  @IsOptional()
  _competitionId?: string | number;

  @ApiPropertyOptional({
    description:
      'IPFS CID string for team metadata (used in paymentCreateTeam(_competitionId, cid, _signature))',
    example: 'QmTeamMetadataCID...',
  })
  @IsOptional()
  @IsString()
  cid?: string;

  @ApiPropertyOptional({
    description:
      'Caller wallet address (msg.sender) for paymentCreateTeam. Defaults to authenticated user wallet_address.',
    example: '0x1234567890123456789012345678901234567890',
  })
  @IsOptional()
  @IsString()
  wallet_address?: string;

  @ApiPropertyOptional({
    description: 'CamelCase alias for wallet_address',
    example: '0x1234567890123456789012345678901234567890',
  })
  @IsOptional()
  @IsString()
  walletAddress?: string;
}

