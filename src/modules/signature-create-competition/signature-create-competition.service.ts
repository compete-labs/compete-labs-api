import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ulid } from 'ulid';
import { getAddress, isAddress } from 'viem';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type CreateCompetitionPaymentStruct,
  type CreateCompetitionStruct,
  type CreateCompetitionWinnerStruct,
  getCompetitionContractAddress,
  hashCreateCompetition,
  resolveCompetitionContractAddress,
  signHashWithSigner,
} from '../../common/utils/certificate-signature.util.js';
import {
  CreateSignatureCreateCompetitionDto,
  type EvaluationCriteriaInputDto,
  type RubricLevelInputDto,
} from './dto/create-signature-create-competition.dto.js';
import { SaveAiScoringMetadataDto } from './dto/save-ai-scoring-metadata.dto.js';

const ZERO_ADDRESS =
  '0x0000000000000000000000000000000000000000' as `0x${string}`;

@Injectable()
export class SignatureCreateCompetitionService {
  private readonly logger = new Logger(SignatureCreateCompetitionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async generate(
    dto: CreateSignatureCreateCompetitionDto,
    callerUserId: string,
    chainIdParam?: number,
  ) {
    if (!callerUserId) {
      throw new UnauthorizedException('A valid session is required');
    }

    const caller: any = await (this.prisma as any).user.findFirst({
      where: { id: callerUserId, deleted_at: null },
      include: {
        organizations: {
          where: { deleted_at: null },
          orderBy: { created_at: 'desc' },
        },
      } as any,
    });
    if (!caller) {
      throw new UnauthorizedException('User not found');
    }

    const organizations: any[] = Array.isArray(caller.organizations)
      ? caller.organizations
      : [];
    const validOrganization = organizations.find(
      (org) =>
        org &&
        typeof org.name === 'string' &&
        org.name.trim() !== '' &&
        typeof org.description === 'string' &&
        org.description.trim() !== '',
    );
    if (!validOrganization) {
      throw new ForbiddenException('silahkan update organization profile');
    }

    const resolvedChainId =
      chainIdParam !== undefined && Number.isFinite(chainIdParam)
        ? chainIdParam
        : dto.chain_id !== undefined && dto.chain_id !== null && String(dto.chain_id).trim() !== ''
          ? Number(dto.chain_id)
          : undefined;

    if (resolvedChainId !== undefined && !Number.isFinite(resolvedChainId)) {
      throw new BadRequestException('Invalid chain_id');
    }

    let dbCompetitionId: string | null = null;
    let indexerStateId: string | null = null;
    let contractChecksum: `0x${string}`;

    if (dto.competition_id && String(dto.competition_id).trim() !== '') {
      const compIdInput = String(dto.competition_id).trim();
      const competition: any = await this.prisma.competition.findFirst({
        where: {
          OR: [{ id: compIdInput }, { competition_id: compIdInput }],
          deleted_at: null,
          ...(resolvedChainId !== undefined
            ? { indexer_state: { chain_id: resolvedChainId } }
            : {}),
        } as any,
        include: { indexer_state: true } as any,
      });
      if (!competition) {
        throw new NotFoundException(
          `Competition ${compIdInput} not found${resolvedChainId !== undefined ? ` on chain ${resolvedChainId}` : ''}`,
        );
      }
      dbCompetitionId = competition.id;
      indexerStateId =
        competition.indexer_state_id ?? competition.indexer_state?.id ?? null;
      try {
        contractChecksum = resolveCompetitionContractAddress(competition);
      } catch (e: any) {
        throw new BadRequestException(
          e?.message || 'Invalid COMPETITION_CONTRACT',
        );
      }
    } else {
      let defaultContract: `0x${string}`;
      try {
        defaultContract = getCompetitionContractAddress();
      } catch (e: any) {
        throw new BadRequestException(
          e?.message || 'Invalid COMPETITION_CONTRACT',
        );
      }

      if (resolvedChainId !== undefined) {
        const states: any[] = await (this.prisma as any).indexerState.findMany({
          where: { chain_id: resolvedChainId },
          orderBy: { updated_at: 'desc' },
        });
        const matchedState =
          states.find(
            (s) =>
              typeof s.contract_address === 'string' &&
              s.contract_address.toLowerCase() === defaultContract.toLowerCase(),
          ) ?? states[0];

        if (matchedState) {
          indexerStateId = matchedState.id;
          if (
            matchedState.contract_address &&
            isAddress(matchedState.contract_address)
          ) {
            contractChecksum = getAddress(matchedState.contract_address);
          } else {
            contractChecksum = defaultContract;
          }
        } else {
          contractChecksum = defaultContract;
        }
      } else {
        contractChecksum = defaultContract;
        const matchedState: any = await (
          this.prisma as any
        ).indexerState.findFirst({
          where: {
            contract_address: {
              equals: defaultContract,
              mode: 'insensitive',
            },
          },
          orderBy: { updated_at: 'desc' },
        });
        if (matchedState) {
          indexerStateId = matchedState.id;
        }
      }
    }

    if (!dto.competition) {
      return {
        data: {
          signature: null,
          chain_id: resolvedChainId ?? null,
          contract_address: contractChecksum,
        },
        message: 'Organization profile verified for competition creation',
        errors: null,
      };
    }

    const rawTopPayment = dto.payment ?? dto.competition.payment;
    if (!rawTopPayment) {
      throw new BadRequestException(
        'payment (or competition.payment) is required',
      );
    }

    const paymentStruct = this.parsePaymentStruct(rawTopPayment, 'payment');
    const compPaymentStruct = dto.competition.payment
      ? this.parsePaymentStruct(dto.competition.payment, 'competition.payment')
      : paymentStruct;

    const compIdBigInt = this.parseUint256(
      dto.competition.id ?? 0,
      'competition.id',
    );
    const cid = String(dto.competition.cid ?? '').trim();
    if (!cid) {
      throw new BadRequestException('competition.cid is required');
    }

    const formation = String(dto.competition.formation ?? '').trim();
    if (formation !== '1-3 member' && formation !== '1-5 member') {
      throw new BadRequestException(
        'Invalid competition.formation: must be "1-3 member" or "1-5 member"',
      );
    }

    let organizationAddress: `0x${string}`;
    const rawOrg = String(dto.competition.organization ?? '').trim();
    if (!rawOrg) {
      if (!caller.wallet_address || !isAddress(caller.wallet_address)) {
        throw new BadRequestException(
          'Authenticated user does not have a valid wallet_address',
        );
      }
      organizationAddress = getAddress(caller.wallet_address);
    } else {
      if (!isAddress(rawOrg)) {
        throw new BadRequestException(
          `Invalid competition.organization address: ${rawOrg}`,
        );
      }
      organizationAddress = getAddress(rawOrg);
    }

    const rawPrizeClaim =
      dto.competition.prizeCertificateClaim ??
      dto.competition.prize_certificate_claim;
    if (rawPrizeClaim === undefined || rawPrizeClaim === null || String(rawPrizeClaim).trim() === '') {
      throw new BadRequestException(
        'competition.prizeCertificateClaim is required',
      );
    }
    const prizeCertificateClaim = this.parseUint256(
      rawPrizeClaim,
      'competition.prizeCertificateClaim',
    );
    if (prizeCertificateClaim <= 0n) {
      throw new BadRequestException(
        'competition.prizeCertificateClaim must be > 0',
      );
    }

    const rawCategoryId =
      dto.category_id ??
      dto.categoryId ??
      dto.competition.category_id ??
      dto.competition.categoryId;

    if (!rawCategoryId || String(rawCategoryId).trim() === '') {
      throw new BadRequestException('category_id is required');
    }
    const categoryId = String(rawCategoryId).trim();

    const category = await this.prisma.categoryCompetition.findFirst({
      where: {
        id: categoryId,
        deleted_at: null,
      },
    });

    if (!category) {
      throw new NotFoundException(
        `Category competition with id '${categoryId}' not found`,
      );
    }

    const certificateCID = String(
      dto.competition.certificateCID ?? dto.competition.certificate_cid ?? '',
    ).trim();

    const competitionStruct: CreateCompetitionStruct = {
      id: compIdBigInt,
      cid,
      organization: organizationAddress,
      certificateCID,
      payment: compPaymentStruct,
    };

    if (!Array.isArray(dto.winners) || dto.winners.length === 0) {
      throw new BadRequestException('winners must be a non-empty array');
    }

    const winnersStruct: CreateCompetitionWinnerStruct[] = dto.winners.map(
      (w, idx) => {
        const wId = this.parseUint256(w.id ?? 0, `winners[${idx}].id`);
        const wCompId = this.parseUint256(
          w.competitionId ?? w.competition_id ?? 0,
          `winners[${idx}].competitionId`,
        );
        const rawPrizeToken = String(
          w.prizeToken ?? w.prize_token ?? ZERO_ADDRESS,
        ).trim();
        if (!isAddress(rawPrizeToken)) {
          throw new BadRequestException(
            `Invalid winners[${idx}].prizeToken address: ${rawPrizeToken}`,
          );
        }
        const prizeToken = getAddress(rawPrizeToken);

        const rawPrizeAmount = w.prizeAmount ?? w.prize_amount;
        if (
          rawPrizeAmount === undefined ||
          rawPrizeAmount === null ||
          String(rawPrizeAmount).trim() === ''
        ) {
          throw new BadRequestException(
            `winners[${idx}].prizeAmount is required`,
          );
        }
        const prizeAmount = this.parseUint256(
          rawPrizeAmount,
          `winners[${idx}].prizeAmount`,
        );
        if (prizeAmount <= 0n) {
          throw new BadRequestException(
            `winners[${idx}].prizeAmount must be > 0`,
          );
        }

        const wCertCid = String(
          w.certificateCID ?? w.certificate_cid ?? '',
        ).trim();

        return {
          id: wId,
          competitionId: wCompId,
          prizeToken,
          prizeAmount,
          certificateCID: wCertCid,
        };
      },
    );

    const firstPrizeToken = winnersStruct[0].prizeToken;
    for (let i = 1; i < winnersStruct.length; i++) {
      if (winnersStruct[i].prizeToken !== firstPrizeToken) {
        throw new BadRequestException(
          `winners[${i}].prizeToken (${winnersStruct[i].prizeToken}) does not match winners[0].prizeToken (${firstPrizeToken})`,
        );
      }
    }

    const rawFeeId =
      dto.priceCompetitionFeeId ?? dto.price_competition_fee_id;
    if (rawFeeId === undefined || rawFeeId === null || String(rawFeeId).trim() === '') {
      throw new BadRequestException('priceCompetitionFeeId is required');
    }
    const priceCompetitionFeeId = this.parseUint256(
      rawFeeId,
      'priceCompetitionFeeId',
    );
    if (priceCompetitionFeeId <= 0n) {
      throw new BadRequestException('priceCompetitionFeeId must be > 0');
    }

    const msgHash = hashCreateCompetition(
      contractChecksum,
      competitionStruct,
      paymentStruct,
      winnersStruct,
      priceCompetitionFeeId,
    );

    const aiCases = this.normalizeCases(dto.cases);
    const aiEvaluationCriteria = this.normalizeEvaluationCriteria(
      dto.evaluationCriteria ?? dto.evaluation_criteria,
    );

    let signature: `0x${string}`;
    try {
      signature = await signHashWithSigner(msgHash);
    } catch (e: any) {
      this.logger.error(
        'Failed to sign createCompetition hash: ' + (e?.message || e),
      );
      throw new BadRequestException(
        'Failed to generate createCompetition signature — check PRIVATE_KEY_SIGNER',
      );
    }

    let row: any;
    const delegate = (this.prisma as any).signatureCreateCompetition;
    if (delegate && typeof delegate.create === 'function') {
      row = await delegate.create({
        data: {
          signature,
          ...(dbCompetitionId ? { competition_id: dbCompetitionId } : {}),
          ...(indexerStateId ? { indexer_state_id: indexerStateId } : {}),
        } as any,
      });
    } else {
      const id = ulid();
      const inserted: any[] = await this.prisma.$queryRaw`
        INSERT INTO signature_create_competition (id, signature, competition_id, indexer_state_id)
        VALUES (${id}, ${signature}, ${dbCompetitionId}, ${indexerStateId})
        RETURNING id, signature, competition_id, indexer_state_id, created_at, updated_at, deleted_at
      `;
      row = inserted[0];
    }

    if (dbCompetitionId && (aiCases.length > 0 || aiEvaluationCriteria.length > 0)) {
      await this.persistAiScoringMetadata(
        dbCompetitionId,
        aiCases,
        aiEvaluationCriteria,
      );
    }

    return {
      data: {
        ...row,
        hash: msgHash,
        contract_address: contractChecksum,
        chain_id: resolvedChainId ?? null,
        category_id: category.id,
        category: {
          id: category.id,
          title: category.title,
        },
        // AI scoring payload (off-chain) — dapat dipakai caller untuk menyusun
        // metadata JSON yang di-pin ke IPFS (dibaca indexer ke tabel terkait).
        cases: aiCases,
        evaluationCriteria: aiEvaluationCriteria,
        competition: {
          id: competitionStruct.id.toString(),
          category_id: category.id,
          cid: competitionStruct.cid,
          formation,
          organization: competitionStruct.organization,
          prizeCertificateClaim: prizeCertificateClaim.toString(),
          certificateCID: competitionStruct.certificateCID,
          payment: {
            tokenAddress: competitionStruct.payment.tokenAddress,
            fee: competitionStruct.payment.fee.toString(),
          },
        },
        payment: {
          tokenAddress: paymentStruct.tokenAddress,
          fee: paymentStruct.fee.toString(),
        },
        winners: winnersStruct.map((w) => ({
          id: w.id.toString(),
          competitionId: w.competitionId.toString(),
          prizeToken: w.prizeToken,
          prizeAmount: w.prizeAmount.toString(),
          certificateCID: w.certificateCID,
        })),
        priceCompetitionFeeId: priceCompetitionFeeId.toString(),
      },
      message: 'Signature create competition generated successfully',
      errors: null,
    };
  }

  /**
   * Simpan AI scoring (cases + evaluation criteria + rubric level) untuk
   * competition yang sudah ter-index. Dipanggil setelah tx create competition
   * dikonfirmasi (tx_hash) atau saat competition_id sudah diketahui.
   */
  async saveAiScoringMetadata(
    chainId: number,
    dto: SaveAiScoringMetadataDto,
  ) {
    const cases = this.normalizeCases(dto.cases);
    const evaluationCriteria = this.normalizeEvaluationCriteria(
      dto.evaluationCriteria ?? dto.evaluation_criteria,
    );

    if (cases.length === 0 && evaluationCriteria.length === 0) {
      throw new BadRequestException(
        'cases or evaluationCriteria is required',
      );
    }

    let competition: { id: string; competition_id: string } | null = null;

    if (dto.tx_hash && dto.tx_hash.trim() !== '') {
      competition = await this.prisma.competition.findFirst({
        where: {
          tx_hash: { equals: dto.tx_hash.trim(), mode: 'insensitive' },
          deleted_at: null,
        },
        select: { id: true, competition_id: true },
      });
    }

    if (!competition && dto.competition_id && dto.competition_id.trim() !== '') {
      const key = dto.competition_id.trim();
      competition = await this.prisma.competition.findFirst({
        where: {
          OR: [{ id: key }, { competition_id: key }],
          deleted_at: null,
          indexer_state: { chain_id: chainId },
        },
        select: { id: true, competition_id: true },
      });
    }

    if (!competition && dto.cid && dto.cid.trim() !== '') {
      competition = await this.prisma.competition.findFirst({
        where: {
          guidebook_cid: dto.cid.trim(),
          deleted_at: null,
        },
        select: { id: true, competition_id: true },
      });
    }

    if (!competition) {
      throw new NotFoundException(
        'Competition not found for provided tx_hash/competition_id/cid (pastikan indexer sudah memproses event CompetitionCreated)',
      );
    }

    await this.persistAiScoringMetadata(
      competition.id,
      cases,
      evaluationCriteria,
    );

    return {
      data: {
        competition_id: competition.id,
        competition_onchain_id: competition.competition_id,
        cases_saved: cases.length,
        evaluation_criteria_saved: evaluationCriteria.length,
        rubric_levels_saved: evaluationCriteria.reduce(
          (total, item) => total + item.rubricLevels.length,
          0,
        ),
      },
      message: 'AI scoring metadata saved successfully',
      errors: null,
    };
  }

  private normalizeCases(raw?: string[] | null): string[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }

  private normalizeEvaluationCriteria(
    raw?: EvaluationCriteriaInputDto[] | null,
  ): Array<{
    criteria: string;
    instruction: string;
    weight: string;
    rubricLevels: Array<{ level: number; criteria: string }>;
  }> {
    if (!Array.isArray(raw)) return [];

    return raw.map((item, index) => {
      const criteria = String(item?.criteria ?? '').trim();
      if (!criteria) {
        throw new BadRequestException(
          `evaluationCriteria[${index}].criteria is required`,
        );
      }

      const weightRaw = item?.weight;
      let weight = '0';
      if (weightRaw !== undefined && weightRaw !== null && String(weightRaw).trim() !== '') {
        const numeric = Number(String(weightRaw).replace('%', '').trim());
        if (!Number.isFinite(numeric) || numeric < 0) {
          throw new BadRequestException(
            `Invalid evaluationCriteria[${index}].weight: ${weightRaw}`,
          );
        }
        weight = String(weightRaw).replace('%', '').trim();
      }

      const levelsRaw = item?.rubricLevels ?? item?.rubric_levels ?? [];
      if (levelsRaw !== undefined && !Array.isArray(levelsRaw)) {
        throw new BadRequestException(
          `evaluationCriteria[${index}].rubricLevels must be an array`,
        );
      }

      const levels = (levelsRaw ?? []).map((level: RubricLevelInputDto, levelIndex: number) => {
        const text = String(level?.criteria ?? '').trim();
        if (!text) {
          throw new BadRequestException(
            `evaluationCriteria[${index}].rubricLevels[${levelIndex}].criteria is required`,
          );
        }
        const levelNumber = Number(level?.level ?? levelIndex);
        if (!Number.isInteger(levelNumber) || levelNumber < 0 || levelNumber > 4) {
          throw new BadRequestException(
            `Invalid evaluationCriteria[${index}].rubricLevels[${levelIndex}].level`,
          );
        }
        return { level: levelNumber, criteria: text };
      });

      levels.sort((a, b) => a.level - b.level);
      const rubricLevels = levels.map((level, levelIndex) => ({
        level: levelIndex,
        criteria: level.criteria,
      }));

      return {
        criteria,
        instruction: String(item?.instruction ?? '').trim(),
        weight,
        rubricLevels,
      };
    });
  }

  private async persistAiScoringMetadata(
    competitionId: string,
    cases: string[],
    evaluationCriteria: Array<{
      criteria: string;
      instruction: string;
      weight: string;
      rubricLevels: Array<{ level: number; criteria: string }>;
    }>,
  ): Promise<void> {
    try {
      await (this.prisma as any).$transaction(async (tx: any) => {
        const existingCriteria = await tx.evaluationCriteria.findMany({
          where: { competition_id: competitionId },
          select: { id: true },
        });
        if (existingCriteria.length > 0) {
          await tx.rubricLevel.deleteMany({
            where: {
              evaluation_criteria_id: {
                in: existingCriteria.map((row: any) => row.id),
              },
            },
          });
          await tx.evaluationCriteria.deleteMany({
            where: { competition_id: competitionId },
          });
        }
        await tx.caseSubmission.deleteMany({
          where: { competition_id: competitionId },
        });

        if (cases.length > 0) {
          await tx.caseSubmission.createMany({
            data: cases.map((text) => ({
              case: text,
              competition_id: competitionId,
            })),
          });
        }

        for (const criterion of evaluationCriteria) {
          const created = await tx.evaluationCriteria.create({
            data: {
              criteria: criterion.criteria,
              instruction: criterion.instruction,
              weight: criterion.weight,
              competition_id: competitionId,
            },
            select: { id: true },
          });
          if (criterion.rubricLevels.length > 0) {
            await tx.rubricLevel.createMany({
              data: criterion.rubricLevels.map((level) => ({
                level: level.level,
                criteria: level.criteria,
                evaluation_criteria_id: created.id,
              })),
            });
          }
        }
      });
    } catch (error: any) {
      this.logger.warn(
        `Failed to persist AI scoring metadata for competition ${competitionId}: ${error?.message || error}`,
      );
    }
  }

  private parsePaymentStruct(
    input: {
      tokenAddress?: string;
      token_address?: string;
      fee?: string | number;
    },
    fieldPrefix: string,
  ): CreateCompetitionPaymentStruct {
    const rawToken = String(
      input.tokenAddress ?? input.token_address ?? ZERO_ADDRESS,
    ).trim();
    if (!isAddress(rawToken)) {
      throw new BadRequestException(
        `Invalid ${fieldPrefix}.tokenAddress: ${rawToken}`,
      );
    }
    const fee = this.parseUint256(input.fee ?? 0, `${fieldPrefix}.fee`);
    return {
      tokenAddress: getAddress(rawToken),
      fee,
    };
  }

  private parseUint256(value: string | number | bigint, fieldName: string): bigint {
    try {
      const n = typeof value === 'bigint' ? value : BigInt(String(value).trim());
      if (n < 0n) {
        throw new Error('negative');
      }
      return n;
    } catch {
      throw new BadRequestException(
        `Invalid uint256 value for ${fieldName}: ${String(value)}`,
      );
    }
  }
}
