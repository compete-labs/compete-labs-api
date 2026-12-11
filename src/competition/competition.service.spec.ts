import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { CompetitionService } from './competition.service.js';

describe('CompetitionService', () => {
  let service: CompetitionService;

  const mockCompetition = {
    id: '01J8Z9X0000000000000000001',
    tx_hash: '0x1234567890abcdef',
    name: 'Cobalt Hackathon 2026',
    category: 'Web3',
    description: 'Hackathon description',
    requirement: 'Requirements',
    formation: '1-3 member',
    format: 'Online',
    registration_window: new Date('2026-10-01'),
    competition_window: new Date('2026-10-15'),
    submission_deadline: new Date('2026-11-01'),
    judging_review: new Date('2026-11-05'),
    result_announcement: new Date('2026-11-10'),
    pirze_certificate_claim: new Date('2026-11-15'),
    certificate_cid: 'Qm123',
    guidebook_cid: 'Qm456',
    created_at: new Date('2026-09-23'),
    updated_at: null,
    deleted_at: null,
    prize_winners: [],
  };

  const mockPrismaService: any = {
    competition: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    listingToken: {
      findMany: vi.fn(),
    },
    prizeWinner: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    prizeDeposited: {
      findMany: vi.fn(),
    },
    winner: {
      findFirst: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
    },
    organization: {
      findMany: vi.fn(),
    },
    team: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    teamRole: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    participantWinner: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    submissionProject: {
      findFirst: vi.fn(),
    },
    signatureCertificateParticipant: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    signatureCertificateWinner: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    certificateParticipantWinnerMinted: {
      findMany: vi.fn(),
    },
  };

  const mockJwtService = {
    verifyAsync: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockPrismaService.teamRole.findFirst.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CompetitionService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<CompetitionService>(CompetitionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all competitions when no auth header is provided', async () => {
      mockPrismaService.competition.findMany.mockResolvedValue([
        mockCompetition,
      ]);

      const result = await service.findAll();

      expect(mockPrismaService.competition.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: {
          prize_winners: {
            where: { deleted_at: null },
          },
        },
        orderBy: { created_at: 'desc' },
      });
      expect(result).toEqual({
        data: [mockCompetition],
        message: 'Competitions retrieved successfully',
        errors: null,
      });
    });

    it('should return user competitions when valid auth header is provided', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-123' });
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.competition.findMany.mockResolvedValue([
        mockCompetition,
      ]);

      const result = await service.findAll('Bearer valid-token');

      expect(mockJwtService.verifyAsync).toHaveBeenCalledWith('valid-token');
      expect(mockPrismaService.competition.findMany).toHaveBeenCalled();
      expect(result).toEqual({
        data: [mockCompetition],
        message: 'Competitions retrieved successfully',
        errors: null,
      });
    });

    it('should throw UnauthorizedException when auth header format is invalid', async () => {
      await expect(service.findAll('InvalidHeader')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when token is invalid or expired', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('Jwt expired'));

      await expect(service.findAll('Bearer invalid-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw NotFoundException when no competitions found', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-123' });
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.competition.findMany.mockResolvedValue([]);

      await expect(service.findAll('Bearer valid-token')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findOrganizationCompetitions', () => {
    it('should throw UnauthorizedException when no auth header is provided', async () => {
      await expect(service.findOrganizationCompetitions('')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when auth header format is invalid', async () => {
      await expect(
        service.findOrganizationCompetitions('InvalidHeader'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when token is invalid or expired', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('Jwt expired'));

      await expect(
        service.findOrganizationCompetitions('Bearer invalid-token'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should return organization competitions when valid token provided', async () => {
      const mockUser = { id: 'user-123', wallet_address: '0x123' };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-123' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findMany.mockResolvedValue([
        mockCompetition,
      ]);

      const result =
        await service.findOrganizationCompetitions('Bearer valid-token');

      expect(mockJwtService.verifyAsync).toHaveBeenCalledWith('valid-token');
      expect(mockPrismaService.user.findFirst).toHaveBeenCalled();
      expect(mockPrismaService.competition.findMany).toHaveBeenCalled();
      expect(result).toEqual({
        data: [mockCompetition],
        message: 'Organization competitions retrieved successfully',
        errors: null,
      });
    });

    it('should throw NotFoundException when no organization competitions found', async () => {
      const mockUser = { id: 'user-123', wallet_address: '0x123' };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-123' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findMany.mockResolvedValue([]);

      await expect(
        service.findOrganizationCompetitions('Bearer valid-token'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findOne', () => {
    it('should return a competition by id', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(
        mockCompetition,
      );

      const result = await service.findOne('01J8Z9X0000000000000000001');

      expect(mockPrismaService.competition.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { id: '01J8Z9X0000000000000000001' },
            { competition_id: '01J8Z9X0000000000000000001' },
          ],
          deleted_at: null,
        },
        include: {
          prize_winners: {
            where: { deleted_at: null },
          },
        },
      });
      expect(result).toEqual({
        data: mockCompetition,
        message: 'Competition retrieved successfully',
        errors: null,
      });
    });

    it('should throw NotFoundException when competition not found', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(service.findOne('invalid-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findPrizeWinners', () => {
    it('should return prize winners for a valid competition ID', async () => {
      const mockPrizeWinners = [
        {
          id: '01J8Z9X0000000000000000002',
          winner_id: 1n,
          category: '1st Place',
          amount: '1000',
          certificate_cid: 'QmWinnerCert123',
          competition_id: '01J8Z9X0000000000000000001',
          created_at: new Date('2026-09-23'),
          updated_at: null,
          deleted_at: null,
        },
      ];

      mockPrismaService.competition.findFirst.mockResolvedValue(
        mockCompetition,
      );
      mockPrismaService.prizeWinner.findMany.mockResolvedValue(
        mockPrizeWinners,
      );

      const result = await service.findPrizeWinners(
        '01J8Z9X0000000000000000001',
      );

      expect(mockPrismaService.competition.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { id: '01J8Z9X0000000000000000001' },
            { competition_id: '01J8Z9X0000000000000000001' },
          ],
          deleted_at: null,
        },
      });
      expect(result).toEqual({
        data: mockPrizeWinners,
        message: 'Prize winners retrieved successfully',
        errors: null,
      });
    });

    it('should throw NotFoundException when competition is not found', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(service.findPrizeWinners('invalid-id')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException when no prize winners found for competition', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(
        mockCompetition,
      );
      mockPrismaService.prizeWinner.findMany.mockResolvedValue([]);

      await expect(
        service.findPrizeWinners('01J8Z9X0000000000000000001'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getTokenPrizeByCompetitionId', () => {
    it('should return total prize and token address for competition from prize_deposited', async () => {
      const mockComp = {
        id: '01J8Z9X0000000000000000001',
        competition_id: '1',
        token_address: '0x1234567890123456789012345678901234567890',
      };
      const mockDeposits = [
        {
          token_address: '0x1234567890123456789012345678901234567890',
          amount: '1000',
        },
        {
          token_address: '0x1234567890123456789012345678901234567890',
          amount: '500',
        },
      ];

      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.prizeDeposited.findMany.mockResolvedValue(mockDeposits);

      const result = await service.getTokenPrizeByCompetitionId(
        '01J8Z9X0000000000000000001',
      );

      expect(mockPrismaService.prizeDeposited.findMany).toHaveBeenCalledWith({
        where: {
          competition_id: mockComp.id,
          deleted_at: null,
        },
        select: {
          token_address: true,
          amount: true,
        },
      });
      expect(result).toEqual({
        data: {
          competition_id: mockComp.id,
          onchain_competition_id: mockComp.competition_id,
          token_address: mockComp.token_address,
          total_prize: '1500',
          prize_deposits_count: 2,
        },
        message: 'Token prize retrieved successfully',
        errors: null,
      });
    });

    it('should throw NotFoundException when competition is not found', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(
        service.getTokenPrizeByCompetitionId('invalid-id'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findListingTokenPrizes', () => {
    it('should return listing tokens', async () => {
      const mockListingTokens = [
        {
          id: '01J8Z9X0000000000000000001',
          tx_hash: '0x1234567890abcdef',
          listing_token_id: 1n,
          token_address: '0x1234567890123456789012345678901234567890',
          is_active: true,
          created_at: new Date('2026-09-23'),
          updated_at: null,
          deleted_at: null,
        },
      ];

      mockPrismaService.listingToken.findMany.mockResolvedValue(
        mockListingTokens,
      );

      const result = await service.findListingTokenPrizes();

      expect(mockPrismaService.listingToken.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: { created_at: 'desc' },
      });
      expect(result).toEqual({
        data: mockListingTokens,
        message: 'Listing tokens retrieved successfully',
        errors: null,
      });
    });

    it('should throw NotFoundException when no listing tokens found', async () => {
      mockPrismaService.listingToken.findMany.mockResolvedValue([]);

      await expect(service.findListingTokenPrizes()).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findMyTeamByCompetitionId', () => {
    it('should throw UnauthorizedException when no auth header is provided', async () => {
      await expect(
        service.findMyTeamByCompetitionId('comp-1', undefined),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw NotFoundException when competition is not found', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue({ id: 'user-1' });
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(
        service.findMyTeamByCompetitionId('comp-1', 'Bearer valid-token'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should return user team for competition when found', async () => {
      const mockUser = { id: 'user-1', wallet_address: '0x123' };
      const mockCompetition = { id: 'comp-1', competition_id: 'comp-1' };
      const mockTeam = {
        id: 'team-1',
        name: 'Cyber Warriors',
        competition_id: 'comp-1',
        user_id: 'user-1',
      };

      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(
        mockCompetition,
      );
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);

      const result = await service.findMyTeamByCompetitionId(
        'comp-1',
        'Bearer valid-token',
      );

      expect(result).toEqual({
        data: mockTeam,
        message: 'Team retrieved successfully',
        errors: null,
      });
    });
  });

  describe('findTeamsByCompetitionId', () => {
    it('should throw NotFoundException if competition is not found', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(
        service.findTeamsByCompetitionId('non-existent-comp'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should return list of teams filtered by visibility true', async () => {
      const mockComp = { id: 'comp-1', name: 'Hackathon 2026' };
      const mockTeams = [
        {
          id: 'team-1',
          name: 'Public Team 1',
          visibility: true,
          competition_id: 'comp-1',
          user_id: 'user-1',
        },
      ];

      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findMany.mockResolvedValue(mockTeams);

      const result = await service.findTeamsByCompetitionId('comp-1');

      expect(mockPrismaService.competition.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ id: 'comp-1' }, { competition_id: 'comp-1' }],
          deleted_at: null,
        },
      });

      expect(mockPrismaService.team.findMany).toHaveBeenCalledWith({
        where: {
          competition_id: 'comp-1',
          visibility: true,
          deleted_at: null,
        },
        include: expect.any(Object),
        orderBy: { created_at: 'desc' },
      });

      expect(result).toEqual({
        data: mockTeams,
        message: 'Teams retrieved successfully',
        errors: null,
      });
    });
  });

  describe('findSignatureCertificateParticipant', () => {
    it('should throw BadRequestException if teamId is missing', async () => {
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          '' as any,
          'Bearer token',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw UnauthorizedException if authHeader is missing', async () => {
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          undefined as any,
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if authHeader format is invalid', async () => {
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Basic token',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if token payload is invalid', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({});
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if user is not found', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(null);

      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw NotFoundException if competition is not found', async () => {
      const mockUser = { id: 'user-1' };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if user has no valid wallet_address', async () => {
      const mockUser = { id: 'user-1', wallet_address: null };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        certificate_cid: 'Qm123',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if user has no team for competition', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        certificate_cid: 'Qm123',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(null);
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if submission_project is empty (400)', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        name: 'Hackathon 2026',
        description: 'Desc',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'user-1',
        team_roles: [],
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(null);
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should live re-sign and create signature when not existing', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        name: 'Hackathon 2026',
        description: 'Desc',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'user-1',
      };
      const mockSubmission = {
        id: 'sub-1',
        title: 'My Project',
        description: 'My desc',
        document_cid: 'QmDoc123',
        team_id: 'team-1',
      };
      const mockCreated = {
        id: 'sig-1',
        signature: '0x' + 'a'.repeat(130),
        user_id: 'user-1',
        competition_id: 'comp-1',
        team_id: 'team-1',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(
        mockSubmission,
      );
      mockPrismaService.signatureCertificateParticipant.findFirst.mockResolvedValue(
        null,
      );
      mockPrismaService.signatureCertificateParticipant.create.mockResolvedValue(
        mockCreated,
      );
      const result = await service.findSignatureCertificateParticipant(
        'comp-1',
        'team-1',
        'Bearer token',
      );
      expect(
        mockPrismaService.submissionProject.findFirst,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ team_id: 'team-1' }),
        }),
      );
      expect(
        mockPrismaService.signatureCertificateParticipant.create,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            user_id: 'user-1',
            team_id: 'team-1',
            competition_id: 'comp-1',
            signature: expect.stringMatching(/^0x[a-fA-F0-9]{130}$/),
          }),
        }),
      );
      expect(result.data.signature).toMatch(/^0x[a-fA-F0-9]{130}$/);
      expect(result.data.cid).toBeDefined();
      expect(result.data.uri).toMatch(/^ipfs:\/\//);
      expect(result.data.metadata).toMatchObject({
        title: 'Hackathon 2026',
        project: expect.objectContaining({
          title: 'My Project',
          document_cid: 'QmDoc123',
        }),
      });
      expect(result.data.metadata.project.id).toBeUndefined();
      expect(result.data.metadata.team.id).toBeUndefined();
    });

    it('should live re-sign and update signature when existing differs', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        name: 'Hackathon 2026',
        description: 'Desc',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'user-1',
      };
      const mockSubmission = {
        id: 'sub-1',
        title: 'My Project',
        description: 'My desc',
        document_cid: 'QmDoc123',
        team_id: 'team-1',
      };
      const existing = {
        id: 'sig-1',
        signature: '0xdeadbeef',
        team_id: 'old-team',
        user_id: 'user-1',
        competition_id: 'comp-1',
      };
      const updated = {
        ...existing,
        signature: '0x' + 'b'.repeat(130),
        team_id: 'team-1',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(
        mockSubmission,
      );
      mockPrismaService.signatureCertificateParticipant.findFirst.mockResolvedValue(
        existing,
      );
      mockPrismaService.signatureCertificateParticipant.update.mockResolvedValue(
        updated,
      );
      const result = await service.findSignatureCertificateParticipant(
        'comp-1',
        'team-1',
        'Bearer token',
      );
      expect(
        mockPrismaService.signatureCertificateParticipant.update,
      ).toHaveBeenCalledWith({
        where: { id: 'sig-1' },
        data: {
          signature: expect.stringMatching(/^0x[a-fA-F0-9]{130}$/),
          team_id: 'team-1',
        },
      });
      expect(result.message).toBe(
        'Signature certificate participant retrieved successfully',
      );
      expect(result.data.cid).toBeDefined();
    });

    it('should succeed with explicit teamId when user is owner', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        name: 'Hackathon 2026',
        description: 'Desc',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'user-1',
        team_roles: [],
      };
      const mockSubmission = {
        id: 'sub-1',
        title: 'My Project',
        description: 'My desc',
        document_cid: 'QmDoc123',
        team_id: 'team-1',
      };
      const mockCreated = {
        id: 'sig-1',
        signature: '0x' + 'a'.repeat(130),
        user_id: 'user-1',
        competition_id: 'comp-1',
        team_id: 'team-1',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(
        mockSubmission,
      );
      mockPrismaService.signatureCertificateParticipant.findFirst.mockResolvedValue(
        null,
      );
      mockPrismaService.signatureCertificateParticipant.create.mockResolvedValue(
        mockCreated,
      );
      const result = await service.findSignatureCertificateParticipant(
        'comp-1',
        'team-1',
        'Bearer token',
      );
      expect(mockPrismaService.team.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: 'team-1',
            competition_id: 'comp-1',
          }),
        }),
      );
      expect(result.data.signature).toMatch(/^0x[a-fA-F0-9]{130}$/);
    });

    it('should succeed with explicit teamId when user is member via team_roles', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        name: 'Hackathon 2026',
        description: 'Desc',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'other-user',
        team_roles: [{ user_id: 'user-1', team_id: 'team-1' }],
      };
      const mockSubmission = {
        id: 'sub-1',
        title: 'My Project',
        description: 'My desc',
        document_cid: 'QmDoc123',
        team_id: 'team-1',
      };
      const mockCreated = {
        id: 'sig-1',
        signature: '0x' + 'a'.repeat(130),
        user_id: 'user-1',
        competition_id: 'comp-1',
        team_id: 'team-1',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(
        mockSubmission,
      );
      mockPrismaService.signatureCertificateParticipant.findFirst.mockResolvedValue(
        null,
      );
      mockPrismaService.signatureCertificateParticipant.create.mockResolvedValue(
        mockCreated,
      );
      const result = await service.findSignatureCertificateParticipant(
        'comp-1',
        'team-1',
        'Bearer token',
      );
      expect(result.data.team_id).toBe('team-1');
    });

    it('should throw NotFoundException if explicit teamId does not belong to competition', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        certificate_cid: 'Qm123',
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst.mockResolvedValue(null);
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-unknown',
          'Bearer token',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if explicit teamId exists but user is not member', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'other-user',
        team_roles: [],
      };
      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.team.findFirst
        .mockResolvedValueOnce(mockTeam)
        .mockResolvedValueOnce(null);
      await expect(
        service.findSignatureCertificateParticipant(
          'comp-1',
          'team-1',
          'Bearer token',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findSignatureCertificateWinner', () => {
    it('should live re-sign and create winner signature with title_winner in metadata', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        name: 'Hackathon 2026',
        description: 'Desc',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'user-1',
      };
      const mockPrizeWinner = {
        id: 'pw-1',
        winner_id: 1n,
        category: '1st Place',
        certificate_cid: 'QmWinnerCert',
        competition_id: 'comp-1',
      };
      const mockParticipantWinner = {
        id: 'pw-part-1',
        team_id: 'team-1',
        competition_id: 'comp-1',
        prize_winner_id: 1n,
        prize_winner: mockPrizeWinner,
        team: mockTeam,
      };
      const mockSubmission = {
        id: 'sub-1',
        title: 'Winning Project',
        description: 'Best project',
        document_cid: 'QmDoc123',
        team_id: 'team-1',
      };
      const mockCreated = {
        id: 'sig-win-1',
        signature: '0x' + 'c'.repeat(130),
        user_id: 'user-1',
        competition_id: 'comp-1',
        team_id: 'team-1',
      };

      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.teamRole.findMany.mockResolvedValue([{ team_id: 'team-1' }]);
      mockPrismaService.participantWinner.findMany.mockResolvedValue([mockParticipantWinner]);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.prizeWinner.findFirst.mockResolvedValue(mockPrizeWinner);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(mockSubmission);
      mockPrismaService.signatureCertificateWinner.findFirst.mockResolvedValue(null);
      mockPrismaService.signatureCertificateWinner.create.mockResolvedValue(mockCreated);

      const result = await service.findSignatureCertificateWinner(
        'comp-1',
        '1',
        'Bearer token',
      );

      expect(result).toBeDefined();
      expect(result.data.winner_id).toBe('1');
      expect(result.data.cid).toBeDefined();
      expect(result.data.metadata).toMatchObject({
        title: 'Hackathon 2026',
        title_winner: '1st Place',
        image: 'ipfs://QmWinnerCert',
      });
      expect(result.data.metadata.project).toMatchObject({
        title: 'Winning Project',
      });
    });

    it('should throw ForbiddenException if user has no team in team_role', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
      };

      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.teamRole.findMany.mockResolvedValue([]);

      await expect(
        service.findSignatureCertificateWinner('comp-1', '1', 'Bearer token'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if participant_winner query returns empty', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
      };

      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.teamRole.findMany.mockResolvedValue([{ team_id: 'team-1' }]);
      mockPrismaService.participantWinner.findMany.mockResolvedValue([]);

      await expect(
        service.findSignatureCertificateWinner('comp-1', '1', 'Bearer token'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if team has no submission project', async () => {
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
        certificate_cid: 'Qm123',
      };
      const mockTeam = {
        id: 'team-1',
        competition_id: 'comp-1',
        user_id: 'user-1',
      };
      const mockPrizeWinner = {
        id: 'pw-1',
        winner_id: 1n,
        category: '1st Place',
        competition_id: 'comp-1',
      };
      const mockParticipantWinner = {
        id: 'pw-part-1',
        team_id: 'team-1',
        competition_id: 'comp-1',
        prize_winner_id: 1n,
        prize_winner: mockPrizeWinner,
        team: mockTeam,
      };

      mockJwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' });
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.teamRole.findMany.mockResolvedValue([{ team_id: 'team-1' }]);
      mockPrismaService.participantWinner.findMany.mockResolvedValue([mockParticipantWinner]);
      mockPrismaService.team.findFirst.mockResolvedValue(mockTeam);
      mockPrismaService.prizeWinner.findFirst.mockResolvedValue(mockPrizeWinner);
      mockPrismaService.submissionProject.findFirst.mockResolvedValue(null);

      await expect(
        service.findSignatureCertificateWinner('comp-1', '1', 'Bearer token'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findMyWinnerMinted', () => {
    it('should return winner minted certificates for authenticated user', async () => {
      const mockComp = {
        id: 'comp-1',
        competition_id: '1',
      };
      const mockUser = {
        id: 'user-1',
        wallet_address: '0x1234567890123456789012345678901234567890',
      };
      const mockRows = [
        {
          id: 'mint-1',
          tx_hash: '0xabc',
          token_id: 10n,
          winner_id: 1n,
          competition_id: 'comp-1',
          user_id: 'user-1',
          uri: 'ipfs://QmWinner',
        },
      ];

      mockPrismaService.competition.findFirst.mockResolvedValue(mockComp);
      mockPrismaService.user.findFirst.mockResolvedValue(mockUser);
      mockPrismaService.certificateParticipantWinnerMinted.findMany.mockResolvedValue(
        mockRows,
      );

      const result = await service.findMyWinnerMinted('user-1', 'comp-1');

      expect(result).toBeDefined();
      expect(result.data).toHaveLength(1);
      expect(result.data[0].token_id).toBe('10');
      expect(result.data[0].winner_id).toBe('1');
      expect(result.message).toBe(
        'Certificate participant winner minted retrieved successfully',
      );
    });

    it('should throw NotFoundException if competition is not found', async () => {
      mockPrismaService.competition.findFirst.mockResolvedValue(null);

      await expect(
        service.findMyWinnerMinted('user-1', 'comp-unknown'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw UnauthorizedException if userId is empty', async () => {
      await expect(
        service.findMyWinnerMinted('', 'comp-1'),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
