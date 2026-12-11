import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CategoryCompetitionService } from './category-competition.service.js';

describe('CategoryCompetitionService', () => {
  let service: CategoryCompetitionService;

  const mockCategoryCompetition = {
    id: '01JB0000000000000000000001',
    title: 'Web3 & AI',
    created_at: new Date('2026-09-23'),
    updated_at: null,
    deleted_at: null,
  };

  const mockPrismaService = {
    categoryCompetition: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryCompetitionService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<CategoryCompetitionService>(CategoryCompetitionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return list of categories', async () => {
      mockPrismaService.categoryCompetition.findMany.mockResolvedValue([
        mockCategoryCompetition,
      ]);

      const result = await service.findAll();

      expect(mockPrismaService.categoryCompetition.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: { title: 'asc' },
      });
      expect(result.data).toEqual([mockCategoryCompetition]);
      expect(result.message).toBe('Categories retrieved successfully');
    });

    it('should filter categories by search keyword when provided', async () => {
      mockPrismaService.categoryCompetition.findMany.mockResolvedValue([
        mockCategoryCompetition,
      ]);

      const result = await service.findAll('web3');

      expect(mockPrismaService.categoryCompetition.findMany).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          title: {
            contains: 'web3',
            mode: 'insensitive',
          },
        },
        orderBy: { title: 'asc' },
      });
      expect(result.data).toEqual([mockCategoryCompetition]);
    });
  });

  describe('findOne', () => {
    it('should return category when found', async () => {
      mockPrismaService.categoryCompetition.findFirst.mockResolvedValue(
        mockCategoryCompetition,
      );

      const result = await service.findOne('01JB0000000000000000000001');

      expect(mockPrismaService.categoryCompetition.findFirst).toHaveBeenCalledWith({
        where: {
          id: '01JB0000000000000000000001',
          deleted_at: null,
        },
      });
      expect(result.data).toEqual(mockCategoryCompetition);
    });

    it('should throw NotFoundException when category is not found', async () => {
      mockPrismaService.categoryCompetition.findFirst.mockResolvedValue(null);

      await expect(service.findOne('non-existent-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
