import { Test, TestingModule } from '@nestjs/testing';
import { CategoryCompetitionController } from './category-competition.controller.js';
import { CategoryCompetitionService } from './category-competition.service.js';

describe('CategoryCompetitionController', () => {
  let controller: CategoryCompetitionController;

  const mockCategory = {
    id: '01JB0000000000000000000001',
    title: 'Web3 & AI',
  };

  const mockCategoryCompetitionService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CategoryCompetitionController],
      providers: [
        {
          provide: CategoryCompetitionService,
          useValue: mockCategoryCompetitionService,
        },
      ],
    }).compile();

    controller = module.get<CategoryCompetitionController>(
      CategoryCompetitionController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all categories', async () => {
      const mockResult = {
        data: [mockCategory],
        message: 'Categories retrieved successfully',
        errors: null,
      };
      mockCategoryCompetitionService.findAll.mockResolvedValue(mockResult);

      const result = await controller.findAll('web3');

      expect(mockCategoryCompetitionService.findAll).toHaveBeenCalledWith('web3');
      expect(result).toEqual(mockResult);
    });
  });

  describe('findOne', () => {
    it('should return category by id', async () => {
      const mockResult = {
        data: mockCategory,
        message: 'Category retrieved successfully',
        errors: null,
      };
      mockCategoryCompetitionService.findOne.mockResolvedValue(mockResult);

      const result = await controller.findOne('01JB0000000000000000000001');

      expect(mockCategoryCompetitionService.findOne).toHaveBeenCalledWith(
        '01JB0000000000000000000001',
      );
      expect(result).toEqual(mockResult);
    });
  });
});
