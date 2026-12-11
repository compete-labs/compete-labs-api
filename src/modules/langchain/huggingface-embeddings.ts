import { Embeddings, type EmbeddingsParams } from '@langchain/core/embeddings';

export interface HuggingFaceEmbeddingsParams extends EmbeddingsParams {
  modelName?: string;
  apiKey?: string;
  endpointUrl?: string;
  stripNewLines?: boolean;
}

export class HuggingFaceEmbeddings extends Embeddings {
  modelName: string;
  apiKey?: string;
  endpointUrl?: string;
  stripNewLines: boolean;

  constructor(fields?: HuggingFaceEmbeddingsParams) {
    super(fields ?? {});
    this.modelName = fields?.modelName ?? 'sentence-transformers/all-MiniLM-L6-v2';
    this.apiKey =
      fields?.apiKey ??
      process.env.HUGGINGFACEHUB_API_TOKEN ??
      process.env.HF_TOKEN;
    this.endpointUrl = fields?.endpointUrl;
    this.stripNewLines = fields?.stripNewLines ?? true;
  }

  private getUrl(): string {
    if (this.endpointUrl) {
      return this.endpointUrl;
    }
    return `https://router.huggingface.co/hf-inference/models/${this.modelName}`;
  }

  async embedDocuments(documents: string[]): Promise<number[][]> {
    const texts = this.stripNewLines
      ? documents.map((t) => t.replace(/\n/g, ' '))
      : documents;

    if (texts.length === 0) {
      return [];
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    const response = await fetch(this.getUrl(), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        inputs: texts,
        options: {
          wait_for_model: true,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `HuggingFace embedding request failed with status ${response.status}: ${errorText}`,
      );
    }

    const data = (await response.json()) as any;
    if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0])) {
      return data as number[][];
    }

    if (Array.isArray(data) && typeof data[0] === 'number') {
      return [data as number[]];
    }

    throw new Error('Unexpected response format from Hugging Face embedding API');
  }

  async embedQuery(document: string): Promise<number[]> {
    const res = await this.embedDocuments([document]);
    return res[0];
  }
}

