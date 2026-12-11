import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AuthSessionGuard } from '../auth/auth-session.guard.js';
import { CompetitionController } from './competition.controller.js';
import { CompetitionService } from './competition.service.js';

describe('CompetitionController', () => {
  let controller: CompetitionController;

  const mockCompetitionResponse = {
    data: [
      {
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
      },
    ],
    message: 'Competitions retrieved successfully',
    errors: null,
  };

  const mockCompetitionService = {
    findAll: vi.fn(),
    findListingTokenPrizes: vi.fn(),
    findMyTeamByCompetitionId: vi.fn(),
    findTeamsByCompetitionId: vi.fn(),
    findOne: vi.fn(),
    findPrizeWinners: vi.fn(),
    getTokenPrizeByCompetitionId: vi.fn(),
    findSignatureCertificateParticipant: vi.fn(),
    findMyWinnerMinted: vi.fn(),
    findOrganizationCompetitions: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CompetitionController],
      providers: [
        { provide: CompetitionService, useValue: mockCompetitionService },
      ],
    })
      .overrideGuard(AuthSessionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<CompetitionController>(CompetitionController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return list of competitions without auth header', async () => {
      mockCompetitionService.findAll.mockResolvedValue(mockCompetitionResponse);

      const result = await controller.findAll();

      expect(mockCompetitionService.findAll).toHaveBeenCalledWith(undefined);
      expect(result).toEqual(mockCompetitionResponse);
    });

    it('should return list of competitions with auth header', async () => {
      mockCompetitionService.findAll.mockResolvedValue(mockCompetitionResponse);

      const result = await controller.findAll('Bearer sample-token');

      expect(mockCompetitionService.findAll).toHaveBeenCalledWith(
        'Bearer sample-token',
      );
      expect(result).toEqual(mockCompetitionResponse);
    });

    it('should throw NotFoundException if service throws NotFoundException', async () => {
      mockCompetitionService.findAll.mockRejectedValue(
        new NotFoundException('No competitions found'),
      );

      await expect(controller.findAll('Bearer sample-token')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findOrganizationCompetitions', () => {
    it('should return organization competitions when given valid auth header', async () => {
      const mockOrgResponse = {
        data: mockCompetitionResponse.data,
        message: 'Organization competitions retrieved successfully',
        errors: null,
      };
      mockCompetitionService.findOrganizationCompetitions = vi
        .fn()
        .mockResolvedValue(mockOrgResponse);

      const result =
        await controller.findOrganizationCompetitions('Bearer valid-token');

      expect(
        mockCompetitionService.findOrganizationCompetitions,
      ).toHaveBeenCalledWith('Bearer valid-token');
      expect(result).toEqual(mockOrgResponse);
    });

    it('should throw UnauthorizedException when auth header is missing or invalid', async () => {
      mockCompetitionService.findOrganizationCompetitions = vi
        .fn()
        .mockRejectedValue(
          new UnauthorizedException('Missing authorization header'),
        );

      await expect(controller.findOrganizationCompetitions('')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('findOne', () => {
    it('should return competition by id', async () => {
      const mockSingleResponse = {
        data: mockCompetitionResponse.data[0],
        message: 'Competition retrieved successfully',
        errors: null,
      };
      mockCompetitionService.findOne.mockResolvedValue(mockSingleResponse);

      const result = await controller.findOne('01J8Z9X0000000000000000001');

      expect(mockCompetitionService.findOne).toHaveBeenCalledWith(
        '01J8Z9X0000000000000000001',
      );
      expect(result).toEqual(mockSingleResponse);
    });

    it('should throw NotFoundException if service throws NotFoundException', async () => {
      mockCompetitionService.findOne.mockRejectedValue(
        new NotFoundException('Competition not found'),
      );

      await expect(controller.findOne('invalid-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getTokenPrizeByCompetitionId', () => {
    it('should return token prize by competition id', async () => {
      const mockTokenPrizeResponse = {
        data: {
          competition_id: '01J8Z9X0000000000000000001',
          onchain_competition_id: '1',
          token_address: '0x1234567890123456789012345678901234567890',
          total_prize: '1500',
          prize_winners_count: 2,
        },
        message: 'Token prize retrieved successfully',
        errors: null,
      };
      mockCompetitionService.getTokenPrizeByCompetitionId.mockResolvedValue(
        mockTokenPrizeResponse,
      );

      const result = await controller.getTokenPrizeByCompetitionId(
        '01J8Z9X0000000000000000001',
      );

      expect(
        mockCompetitionService.getTokenPrizeByCompetitionId,
      ).toHaveBeenCalledWith('01J8Z9X0000000000000000001');
      expect(result).toEqual(mockTokenPrizeResponse);
    });
  });

  describe('findListingTokenPrizes', () => {
    it('should return list of listing tokens', async () => {
      const mockListingTokensResponse = {
        data: [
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
        ],
        message: 'Listing tokens retrieved successfully',
        errors: null,
      };
      mockCompetitionService.findListingTokenPrizes.mockResolvedValue(
        mockListingTokensResponse,
      );

      const result = await controller.findListingTokenPrizes();

      expect(mockCompetitionService.findListingTokenPrizes).toHaveBeenCalled();
      expect(result).toEqual(mockListingTokensResponse);
    });

    it('should throw NotFoundException if service throws NotFoundException', async () => {
      mockCompetitionService.findListingTokenPrizes.mockRejectedValue(
        new NotFoundException('No listing tokens found'),
      );

      await expect(controller.findListingTokenPrizes()).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findMyTeamByCompetitionId', () => {
    it('should return team for competition for the authenticated user', async () => {
      const mockTeamResponse = {
        data: {
          id: 'team-1',
          name: 'Cyber Warriors',
          visibility: true,
          user_id: 'user-1',
          competition_id: 'comp-1',
        },
        message: 'Team retrieved successfully',
        errors: null,
      };
      mockCompetitionService.findMyTeamByCompetitionId.mockResolvedValue(
        mockTeamResponse,
      );

      const result = await controller.findMyTeamByCompetitionId(
        'comp-1',
        'Bearer valid-token',
      );

      expect(
        mockCompetitionService.findMyTeamByCompetitionId,
      ).toHaveBeenCalledWith('comp-1', 'Bearer valid-token');
      expect(result).toEqual(mockTeamResponse);
    });
  });


  describe('findSignatureCertificateParticipant', () => {
    it('should return signature certificate participant record with explicit teamId', async () => {
      const mockSigResponse = {
        data: {
          id: 'sig-1',
          signature: '0x123',
          user_id: 'user-1',
          competition_id: 'comp-1',
          team_id: 'team-1',
          created_at: new Date(),
          updated_at: null,
          deleted_at: null,
        },
        message: 'Signature certificate participant retrieved successfully',
        errors: null,
      };
      mockCompetitionService.findSignatureCertificateParticipant.mockResolvedValue(
        mockSigResponse,
      );

      const result = await controller.findSignatureCertificateParticipant(
        'comp-1',
        'team-1',
        'Bearer token',
      );

      expect(
        mockCompetitionService.findSignatureCertificateParticipant,
      ).toHaveBeenCalledWith('comp-1', 'team-1', 'Bearer token');
      expect(result).toEqual(mockSigResponse);
    });
  });

  describe('findMyWinnerMinted', () => {
    it('should return winner minted certificates for authenticated user', async () => {
      const mockResult = {
        data: [
          {
            id: 'mint-1',
            token_id: '1',
            winner_id: '1',
            competition_id: 'comp-1',
          },
        ],
        message: 'Certificate participant winner minted retrieved successfully',
        errors: null,
      };

      mockCompetitionService.findMyWinnerMinted.mockResolvedValue(mockResult);

      const mockReq: any = { userId: 'user-1' };
      const result = await controller.findMyWinnerMinted('comp-1', mockReq);

      expect(mockCompetitionService.findMyWinnerMinted).toHaveBeenCalledWith(
        'user-1',
        'comp-1',
      );
      expect(result).toEqual(mockResult);
    });
  });
});
