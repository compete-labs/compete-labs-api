import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LangchainService } from './langchain.service.js';
import { HuggingFaceEmbeddings } from './huggingface-embeddings.js';

describe('LangchainService', () => {
  let service: LangchainService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LangchainService,
        {
          provide: ConfigService,
          useValue: {
            get: vi.fn((key: string) => {
              if (key === 'SPLITTER_CHUNK_SIZE') return 300;
              if (key === 'SPLITTER_CHUNK_OVERLAP') return 50;
              return null;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<LangchainService>(LangchainService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should initialize splitter with chunk_size 300 and chunk_overlap 50', () => {
    const splitter = service.getSplitter();
    expect(splitter).toBeDefined();
    expect(splitter.chunkSize).toBe(300);
    expect(splitter.chunkOverlap).toBe(50);
  });

  it('should split text into chunks based on configured sizes', async () => {
    const longText = 'word '.repeat(100);
    const chunks = await service.splitText(longText);
    expect(Array.isArray(chunks)).toBe(true);
    expect(chunks.length).toBeGreaterThan(1);
  });

  it('should allow creating a custom splitter', () => {
    const custom = service.createSplitter({
      chunkSize: 500,
      chunkOverlap: 100,
    });
    expect(custom.chunkSize).toBe(500);
    expect(custom.chunkOverlap).toBe(100);
  });

  it('should initialize HuggingFaceEmbeddings with MiniLM model', () => {
    const embeddings = service.getEmbeddings() as HuggingFaceEmbeddings;
    expect(embeddings).toBeDefined();
    expect(embeddings.modelName).toBe('sentence-transformers/all-MiniLM-L6-v2');
  });

  it('should embed text using embeddings mock', async () => {
    const mockVector = [0.1, 0.2, 0.3];
    vi.spyOn(service.embeddings, 'embedQuery').mockResolvedValue(mockVector);

    const result = await service.embedQuery('test search query');
    expect(result).toEqual(mockVector);
  });

  it('should embed documents using embeddings mock', async () => {
    const mockVectors = [
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ];
    vi.spyOn(service.embeddings, 'embedDocuments').mockResolvedValue(
      mockVectors,
    );

    const result = await service.embedDocuments(['chunk 1', 'chunk 2']);
    expect(result).toEqual(mockVectors);
  });
});

