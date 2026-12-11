import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  DEFAULT_RUBRIC,
  DEFAULT_SCORING_CRITERIA,
  DEFAULT_SCORING_QUESTION,
  LEVEL_SCORE,
  RUBRIC_VERSION,
} from './ai-scoring.constants.js';
import {
  fetchIpfsDocument,
  isSupportedMime,
} from './ipfs-document.util.js';
import { extractPdfText, MAX_DOCUMENT_CHARS } from './pdf-text.util.js';
import {
  extractPdfTextWithPoppler,
  renderPdfPages,
} from './pdf-binary.util.js';
import type {
  AiScoringCriterion,
  AiScoringCriteriaResult,
  AiScoringResult,
  AiScoringRubric,
  AiScoringVisualContent,
  ExtractedDocument,
} from './ai-scoring.types.js';

interface ChutesModel {
  model: string;
  input_price_per_1m?: number | null;
  output_price_per_1m?: number | null;
}

@Injectable()
export class AiScoringService {
  private readonly logger = new Logger(AiScoringService.name);
  private modelId?: string;

  constructor(private readonly prisma: PrismaService) {}

  private get baseUrl(): string {
    return (process.env.CHUTES_BASE_URL || 'https://llm.chutes.ai/v1').replace(
      /\/$/,
      '',
    );
  }

  private get apiKey(): string {
    const key = process.env.CHUTES_API_KEY;
    if (!key) {
      throw new Error('Missing CHUTES_API_KEY for AI scoring.');
    }
    return key;
  }

  private get headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  // ------------------------------------------------------------- model choice
  private async getAvailableModels(): Promise<ChutesModel[]> {
    const response = await fetch(`${this.baseUrl}/models`, {
      headers: this.headers,
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`Failed to list Chutes models (HTTP ${response.status})`);
    }

    const payload: any = await response.json();
    const models: ChutesModel[] = [];
    for (const item of payload?.data ?? []) {
      const model = item?.id;
      if (!model) continue;
      const features: unknown[] = item?.supported_features ?? [];
      if (features.some((f) => String(f).toLowerCase().includes('embed'))) {
        continue;
      }
      models.push({
        model,
        input_price_per_1m: item?.pricing?.prompt ?? null,
        output_price_per_1m: item?.pricing?.completion ?? null,
      });
    }
    return models;
  }

  private async isModelHealthy(model: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.headers,
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Reply with OK.' }],
          max_tokens: 8,
          temperature: 0,
          stream: false,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) return false;
      const payload: any = await response.json();
      const content = payload?.choices?.[0]?.message?.content;
      return typeof content === 'string' && content.trim().length > 0;
    } catch {
      return false;
    }
  }

  private async findFirstHealthyModel(): Promise<string> {
    const models = await this.getAvailableModels();
    if (models.length === 0) {
      throw new Error('No candidate Chutes models found.');
    }

    models.sort((a, b) => {
      const pa =
        Number(a.input_price_per_1m ?? Infinity) +
        Number(a.output_price_per_1m ?? Infinity);
      const pb =
        Number(b.input_price_per_1m ?? Infinity) +
        Number(b.output_price_per_1m ?? Infinity);
      return pa - pb;
    });

    for (const item of models) {
      if (await this.isModelHealthy(item.model)) {
        this.modelId = item.model;
        return item.model;
      }
    }

    throw new Error('No healthy Chutes LLM model found.');
  }

  private async ensureModel(): Promise<string> {
    if (process.env.AI_SCORING_MODEL) return process.env.AI_SCORING_MODEL;
    if (!this.modelId) await this.findFirstHealthyModel();
    return this.modelId as string;
  }

  private static looksReadable(text: string): boolean {
    if (!text) return false;
    const words = text.match(/[A-Za-z]{3,}/g) ?? [];
    return words.length >= 20;
  }

  // --------------------------------------------------------- document extract
  async extractDocument(
    buffer: Buffer,
    mime: string,
  ): Promise<ExtractedDocument> {
    if (!isSupportedMime(mime)) {
      throw new Error(
        `Unsupported document type '${mime}'. Expected PDF, PNG, JPG, JPEG, or WEBP.`,
      );
    }

    if (mime === 'application/pdf') {
      const maxPages = Number(process.env.AI_SCORING_MAX_PAGES || 8);

      // Prioritaskan pdftotext (poppler) — jauh lebih akurat daripada parser
      // internal untuk PDF dengan font custom / terkompresi.
      const poppler = await extractPdfTextWithPoppler(buffer);
      const fallback = poppler ? null : extractPdfText(buffer);

      let text = poppler?.text ?? fallback?.text ?? '';
      if (text.length > MAX_DOCUMENT_CHARS) {
        text = `${text.slice(0, MAX_DOCUMENT_CHARS)}\n\n[... dokumen dipotong ...]`;
      }

      const pages = poppler?.pages ?? fallback?.pages ?? 1;
      const readable = AiScoringService.looksReadable(text);

      // Render halaman ke gambar agar model vision tetap bisa menilai PDF
      // hasil scan / font yang tidak terekstrak (seperti ai_scoring.py).
      const pageImages = await renderPdfPages(buffer, maxPages);
      const visual: AiScoringVisualContent[] = [];
      pageImages.forEach((url, index) => {
        visual.push({ type: 'text', text: `Visual halaman ${index + 1}:` });
        visual.push({ type: 'image_url', image_url: { url } });
      });

      return {
        text: readable
          ? text
          : 'Tidak ada teks yang berhasil diekstrak. ' +
            'Gunakan gambar untuk membaca dokumen.',
        visual,
        pages,
      };
    }

    const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
    const visual: AiScoringVisualContent[] = [
      { type: 'text', text: 'Visual halaman 1:' },
      { type: 'image_url', image_url: { url: dataUrl } },
    ];

    return {
      text:
        'Tidak ada teks yang berhasil diekstrak. ' +
        'Gunakan gambar untuk membaca dokumen.',
      visual,
      pages: 1,
    };
  }

  // -------------------------------------------------------- prompt & scoring
  generateScoringPrompt(
    question: string,
    documentText: string,
    criteria?: AiScoringCriterion[],
    rubric?: AiScoringRubric,
  ): string {
    const usedCriteria = criteria?.length ? criteria : DEFAULT_SCORING_CRITERIA;
    const usedRubric = rubric && Object.keys(rubric).length ? rubric : DEFAULT_RUBRIC;

    return `
Kamu adalah AI evaluator profesional untuk kompetisi nasional.

TUGAS:
${question}

KRITERIA PENILAIAN:
${JSON.stringify(usedCriteria, null, 4)}

RUBRIC PENILAIAN:
${JSON.stringify(usedRubric, null, 4)}

ISI DOKUMEN:
${documentText}

ATURAN PENILAIAN:

1. Evaluasi seluruh kriteria secara independen.

2. Setiap kriteria hanya boleh mendapatkan level
   integer 0, 1, 2, 3, atau 4.

3. Gunakan RUBRIC sebagai standar penilaian.

4. Jangan memberikan nilai berdasarkan intuisi,
   preferensi pribadi, atau asumsi.

5. Setiap level harus didukung evidence dari dokumen.

6. Jika bukti tidak ditemukan, jangan mengasumsikan
   bahwa informasi tersebut tersedia.

7. Bedakan antara:
   - Rencana.
   - Implementasi.
   - Hasil yang sudah terbukti.

8. Jangan memberikan level tinggi hanya karena
   proposal menggunakan banyak teknologi.

9. Jika bukti berada di antara dua level,
   pilih level yang lebih rendah.

10. Jangan menghitung weighted score.

11. Jangan mengubah standar RUBRIC berdasarkan
    kualitas submission lainnya.

12. Jangan mengarang kutipan atau nomor halaman.

13. Evidence harus benar-benar berasal dari dokumen.

ATURAN OUTPUT:

- Semua kriteria wajib muncul.
- Setiap ID hanya muncul satu kali.
- Level harus integer 0 sampai 4.
- Reasoning harus spesifik.
- Evidence harus berupa array.

FORMAT OUTPUT WAJIB JSON:

{
    "criteria": [
        {
            "id": "theme_relevance",
            "level": 3,
            "reasoning": "Alasan penilaian",
            "evidence": [
                {
                    "page": 1,
                    "text": "Bukti dari dokumen"
                }
            ]
        }
    ],
    "overall_feedback": "Evaluasi keseluruhan proposal"
}

Jangan gunakan Markdown code block.
Jangan memberikan teks di luar JSON.
`;
  }

  async analyzeDocument(
    buffer: Buffer,
    mime: string,
    question: string,
    criteria?: AiScoringCriterion[],
    rubric?: AiScoringRubric,
  ): Promise<string> {
    const model = await this.ensureModel();
    const extracted = await this.extractDocument(buffer, mime);
    const prompt = this.generateScoringPrompt(
      question,
      extracted.text,
      criteria,
      rubric,
    );

    const userContent: any[] = [{ type: 'text', text: prompt }];
    userContent.push(...extracted.visual);

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              'Kamu adalah AI evaluator kompetisi profesional. ' +
              'Nilai submission berdasarkan rubric yang diberikan. ' +
              'Gunakan evidence tekstual dan visual. ' +
              'Jangan mengarang informasi. ' +
              'Keluarkan JSON valid.',
          },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
        temperature: 0,
        max_tokens: 4000,
        stream: false,
      }),
      signal: AbortSignal.timeout(Number(process.env.AI_SCORING_TIMEOUT_MS || 180_000)),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `AI scoring request failed (HTTP ${response.status}): ${errorText}`,
      );
    }

    const payload: any = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') {
      throw new Error('AI scoring returned an empty response.');
    }
    return content;
  }

  // ------------------------------------------------- validation & weighting
  validateResult(
    aiResult: any,
    criteria?: AiScoringCriterion[],
  ): asserts aiResult is {
    criteria: AiScoringCriteriaResult[];
    overall_feedback: string;
  } {
    const usedCriteria = criteria?.length ? criteria : DEFAULT_SCORING_CRITERIA;
    const expectedIds = new Set(usedCriteria.map((item) => item.id));

    const resultCriteria = aiResult?.criteria;
    if (!Array.isArray(resultCriteria)) {
      throw new Error('Format criteria tidak valid.');
    }

    const receivedIds = resultCriteria
      .filter((item: any) => item && typeof item === 'object')
      .map((item: any) => item.id);

    if (receivedIds.length !== resultCriteria.length) {
      throw new Error('Format item criteria tidak valid.');
    }
    if (new Set(receivedIds).size !== receivedIds.length) {
      throw new Error('Terdapat kriteria duplikat.');
    }
    if (
      new Set(receivedIds).size !== expectedIds.size ||
      receivedIds.some((id: string) => !expectedIds.has(id))
    ) {
      throw new Error('Kriteria tidak lengkap.');
    }

    for (const item of resultCriteria) {
      const level = item?.level;
      if (
        typeof level !== 'number' ||
        !Number.isInteger(level) ||
        LEVEL_SCORE[level] === undefined
      ) {
        throw new Error(`Level ${item?.id} tidak valid.`);
      }
      if (typeof item?.reasoning !== 'string') {
        throw new Error('Reasoning tidak valid.');
      }
      if (!Array.isArray(item?.evidence)) {
        throw new Error('Evidence tidak valid.');
      }
      for (const evidence of item.evidence) {
        if (!evidence || typeof evidence !== 'object') {
          throw new Error('Format evidence tidak valid.');
        }
        if (typeof evidence.text !== 'string') {
          throw new Error('Evidence text tidak valid.');
        }
        if (
          typeof evidence.page !== 'number' ||
          !Number.isInteger(evidence.page) ||
          evidence.page < 1
        ) {
          throw new Error('Evidence page tidak valid.');
        }
      }
    }

    if (typeof aiResult?.overall_feedback !== 'string') {
      throw new Error('Overall feedback tidak valid.');
    }
  }

  computeFinalScore(
    aiResult: { criteria: AiScoringCriteriaResult[] },
    criteria?: AiScoringCriterion[],
  ): number {
    const usedCriteria = criteria?.length ? criteria : DEFAULT_SCORING_CRITERIA;
    const scores = new Map<string, number>(
      aiResult.criteria.map((item) => [item.id, LEVEL_SCORE[item.level]]),
    );

    let total = 0;
    for (const criterion of usedCriteria) {
      total += (scores.get(criterion.id) ?? 0) * criterion.weight;
    }
    return Math.round(total * 100) / 100;
  }


  // --------------------------------------------------------------- pipeline
  generateScoringHash(
    documentBytes: Buffer,
    question: string,
    model: string | undefined,
    criteria?: AiScoringCriterion[],
    rubric?: AiScoringRubric,
  ): string {
    const documentHash = createHash('sha256')
      .update(documentBytes)
      .digest('hex');

    const config = {
      document_hash: documentHash,
      question,
      model: model ?? null,
      criteria: criteria?.length ? criteria : DEFAULT_SCORING_CRITERIA,
      rubric: rubric && Object.keys(rubric).length ? rubric : DEFAULT_RUBRIC,
      rubric_version: RUBRIC_VERSION,
    };

    return createHash('sha256').update(JSON.stringify(config)).digest('hex');
  }

  // ------------------------------------------------------------ competition
  private static parseWeight(raw: string): number {
    const cleaned = String(raw ?? '').replace('%', '').trim();
    const value = Number(cleaned);
    if (!Number.isFinite(value) || value <= 0) return 0;
    return value > 1 ? value / 100 : value;
  }

  /**
   * Ambil cases, evaluation criteria, dan rubric dari tabel hasil indexer
   * (case_submission, evaluation_criteria, rubric_level) untuk competition.
   * Jika kosong, fallback ke default ai_scoring.py.
   */
  private async loadScoringConfig(competitionId?: string): Promise<{
    question: string;
    criteria?: AiScoringCriterion[];
    rubric?: AiScoringRubric;
  }> {
    if (!competitionId) {
      return { question: DEFAULT_SCORING_QUESTION };
    }

    try {
      const cases = await (this.prisma as any).caseSubmission?.findMany?.({
        where: { competition_id: competitionId, deleted_at: null },
        orderBy: { created_at: 'asc' },
      });

      const criteriaRows = await (this.prisma as any).evaluationCriteria?.findMany?.({
        where: { competition_id: competitionId, deleted_at: null },
        include: {
          rubric_levels: {
            where: { deleted_at: null },
            orderBy: { level: 'asc' },
          },
        },
        orderBy: { created_at: 'asc' },
      });

      let question = DEFAULT_SCORING_QUESTION;
      if (Array.isArray(cases) && cases.length > 0) {
        const caseBlock = cases
          .map((row: any, index: number) => `Case ${index + 1}: ${row.case}`)
          .join('\n\n');
        question = [
          'Lakukan penilaian submission berdasarkan seluruh',
          'kriteria dan rubric yang telah diberikan.',
          '',
          'Tema kompetisi:',
          '',
          caseBlock,
          '',
          'Tentukan case yang paling sesuai dengan proposal.',
        ].join('\n');
      }

      if (!Array.isArray(criteriaRows) || criteriaRows.length === 0) {
        return { question };
      }

      const criteria: AiScoringCriterion[] = criteriaRows.map((row: any) => ({
        id: String(row.id),
        name: String(row.criteria ?? ''),
        weight: AiScoringService.parseWeight(row.weight),
        focus: String(row.instruction ?? ''),
      }));

      const rubric: AiScoringRubric = {};
      for (const row of criteriaRows) {
        const levels: Record<number, string> = {};
        for (const levelRow of row.rubric_levels ?? []) {
          levels[Number(levelRow.level)] = String(levelRow.criteria ?? '');
        }
        rubric[String(row.id)] = levels;
      }

      return { question, criteria, rubric };
    } catch (error: any) {
      this.logger.warn(
        `Failed to load scoring config for competition ${competitionId}: ${error?.message || error}`,
      );
      return { question: DEFAULT_SCORING_QUESTION };
    }
  }

  private async getCachedScore(
    scoringHash: string,
  ): Promise<AiScoringResult | null> {
    try {
      const row = await this.prisma.scoringCache.findFirst({
        where: { scoring_hash: scoringHash },
      });
      if (!row?.result) return null;
      return row.result as unknown as AiScoringResult;
    } catch (error: any) {
      this.logger.warn(
        `Scoring cache lookup failed: ${error?.message || error}`,
      );
      return null;
    }
  }

  private scoringCacheTableReady = false;

  /** Pastikan tabel scoring_cache ada (DB bisa belum dibuatkan tabel oleh indexer). */
  private async ensureScoringCacheTable(): Promise<void> {
    if (this.scoringCacheTableReady) return;
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "scoring_cache" (
        "id" VARCHAR NOT NULL,
        "scoring_hash" VARCHAR NOT NULL,
        "result" JSONB NOT NULL,
        "submission_project_id" VARCHAR NOT NULL,
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
        "deleted_at" TIMESTAMPTZ(6),
        CONSTRAINT "scoring_cache_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "scoring_cache_submission_project_id_key" UNIQUE ("submission_project_id")
      )
    `);
    await this.prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "ix_scoring_cache_scoring_hash" ON "scoring_cache" ("scoring_hash")`,
    );
    this.scoringCacheTableReady = true;
  }

  private async saveCachedScore(
    scoringHash: string,
    submissionProjectId: string,
    result: AiScoringResult,
  ): Promise<void> {
    await this.ensureScoringCacheTable();
    await this.prisma.scoringCache.upsert({
      where: { submission_project_id: submissionProjectId },
      create: {
        scoring_hash: scoringHash,
        submission_project_id: submissionProjectId,
        result: result as any,
      },
      update: { scoring_hash: scoringHash, result: result as any },
    });
    this.logger.log(
      `Saved scoring result to scoring_cache (submission_project_id: ${submissionProjectId}, final_score: ${result.final_score})`,
    );
  }



  /**
   * Scoring dokumen submission dari `document_cid` IPFS (CID mentah / ipfs://).
   * Response JSON mengikuti ai_scoring.py:
   * { scoring_hash, criteria, final_score, overall_feedback }.
   */
  async scoreSubmissionByCid(
    documentCid: string,
    options: {
      submissionProjectId?: string;
      competitionId?: string;
      question?: string;
      criteria?: AiScoringCriterion[];
      rubric?: AiScoringRubric;
    } = {},
  ): Promise<AiScoringResult> {
    const { buffer, mime } = await fetchIpfsDocument(documentCid);

    if (!isSupportedMime(mime)) {
      throw new Error(
        `Unsupported document type '${mime}' for document_cid ${documentCid}. ` +
          'Expected PDF, PNG, JPG, JPEG, or WEBP.',
      );
    }

    const competitionConfig = await this.loadScoringConfig(
      options.competitionId,
    );
    const question =
      options.question || competitionConfig.question || DEFAULT_SCORING_QUESTION;
    const criteria = options.criteria ?? competitionConfig.criteria;
    const rubric = options.rubric ?? competitionConfig.rubric;
    const model = await this.ensureModel();

    const scoringHash = this.generateScoringHash(
      buffer,
      question,
      model,
      criteria,
      rubric,
    );

    const cached = await this.getCachedScore(scoringHash);
    if (cached) {
      // Tetap tautkan hasil cache ke submission_project ini agar row scoring_cache
      // untuk submission baru tetap ter-insert (cache lookup berbasis scoring_hash).
      if (options.submissionProjectId) {
        await this.saveCachedScore(
          scoringHash,
          options.submissionProjectId,
          cached,
        );
      }
      return cached;
    }

    const raw = await this.analyzeDocument(
      buffer,
      mime,
      question,
      criteria,
      rubric,
    );

    const aiResult = JSON.parse(raw);
    this.validateResult(aiResult, criteria);
    const finalScore = this.computeFinalScore(aiResult, criteria);

    const result: AiScoringResult = {
      scoring_hash: scoringHash,
      criteria: aiResult.criteria,
      final_score: finalScore,
      overall_feedback: aiResult.overall_feedback ?? '',
    };

    if (options.submissionProjectId) {
      await this.saveCachedScore(
        scoringHash,
        options.submissionProjectId,
        result,
      );
    }

    return result;
  }
}
