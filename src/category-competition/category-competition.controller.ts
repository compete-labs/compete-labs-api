import { Controller, Get, HttpCode, HttpStatus, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CategoryCompetitionService } from './category-competition.service.js';

@ApiTags('Category Competitions')
@Controller('category-competitions')
export class CategoryCompetitionController {
  constructor(
    private readonly categoryCompetitionService: CategoryCompetitionService,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all category competitions',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Filter categories by title search keyword',
  })
  @ApiResponse({
    status: 200,
    description: 'Categories retrieved successfully',
  })
  async findAll(@Query('search') search?: string) {
    return this.categoryCompetitionService.findAll(search);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get category competition by ID',
  })
  @ApiParam({
    name: 'id',
    description: 'Category competition ID (ULID)',
    type: String,
    example: '01JB0000000000000000000001',
  })
  @ApiResponse({
    status: 200,
    description: 'Category retrieved successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Category competition not found',
  })
  async findOne(@Param('id') id: string) {
    return this.categoryCompetitionService.findOne(id);
  }
}
