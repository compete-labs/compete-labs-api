import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  RecursiveCharacterTextSplitter,
  type RecursiveCharacterTextSplitterParams,
} from '@langchain/textsplitters';
import type { Embeddings } from '@langchain/core/embeddings';
import { OpenAIEmbeddings } from '@langchain/openai';
import { HuggingFaceEmbeddings } from './huggingface-embeddings.js';

@Injectable()
export class LangchainService {
  private readonly logger = new Logger(LangchainService.name);
  public readonly embeddings: Embeddings;
  public readonly splitter: RecursiveCharacterTextSplitter;

  constructor(private readonly configService?: ConfigService) {
    const openaiApiKey =
      this.configService?.get<string>('OPENAI_API_KEY') ??
      process.env.OPENAI_API_KEY;

    if (openaiApiKey) {
      this.logger.log('Initiating OpenAIEmbeddings...');
      this.embeddings = new OpenAIEmbeddings({
        openAIApiKey: openaiApiKey,
        modelName:
          this.configService?.get<string>('OPENAI_EMBEDDING_MODEL') ??
          'text-embedding-3-small',
      });
    } else {
      const hfModel =
        this.configService?.get<string>('HF_EMBEDDING_MODEL') ??
        'sentence-transformers/all-MiniLM-L6-v2';
      const hfApiKey =
        this.configService?.get<string>('HUGGINGFACEHUB_API_TOKEN') ??
        this.configService?.get<string>('HF_TOKEN') ??
        process.env.HUGGINGFACEHUB_API_TOKEN ??
        process.env.HF_TOKEN;

      this.logger.log(
        `Initiating HuggingFaceEmbeddings with model: ${hfModel}...`,
      );
      this.embeddings = new HuggingFaceEmbeddings({
        modelName: hfModel,
        apiKey: hfApiKey,
      });
    }

    // Default configuration from RAG pipeline: chunk_size=300, chunk_overlap=50
    const chunkSize = Number(
      this.configService?.get<number>('SPLITTER_CHUNK_SIZE') ?? 300,
    );
    const chunkOverlap = Number(
      this.configService?.get<number>('SPLITTER_CHUNK_OVERLAP') ?? 50,
    );

    this.logger.log(
      `Initiating RecursiveCharacterTextSplitter with chunkSize: ${chunkSize}, chunkOverlap: ${chunkOverlap}...`,
    );
    this.splitter = new RecursiveCharacterTextSplitter({
      chunkSize,
      chunkOverlap,
    });
  }

  getEmbeddings(): Embeddings {
    return this.embeddings;
  }

  getSplitter(): RecursiveCharacterTextSplitter {
    return this.splitter;
  }

  createSplitter(
    options?: Partial<RecursiveCharacterTextSplitterParams>,
  ): RecursiveCharacterTextSplitter {
    return new RecursiveCharacterTextSplitter({
      chunkSize: 300,
      chunkOverlap: 50,
      ...options,
    });
  }

  async splitText(
    text: string,
    options?: Partial<RecursiveCharacterTextSplitterParams>,
  ): Promise<string[]> {
    const splitter = options ? this.createSplitter(options) : this.splitter;
    return splitter.splitText(text);
  }

  async embedQuery(text: string): Promise<number[]> {
    return this.embeddings.embedQuery(text);
  }

  async embedDocuments(documents: string[]): Promise<number[][]> {
    return this.embeddings.embedDocuments(documents);
  }
}

