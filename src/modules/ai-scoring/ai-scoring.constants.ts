import type { AiScoringCriterion, AiScoringRubric } from './ai-scoring.types.js';

/** Rubric level 0-4 per criterion id (port of ai_scoring.py ScoringService.RUBRIC). */
export const DEFAULT_RUBRIC: AiScoringRubric = {
  theme_relevance: {
    0: 'Tidak ada hubungan dengan tema kompetisi.',
    1: 'Hubungan dengan tema sangat lemah dan hanya bersifat umum.',
    2: 'Solusi berhubungan dengan tema, tetapi belum menjawab tantangan spesifik.',
    3: 'Solusi menjawab tantangan tema dengan jelas dan relevan.',
    4: 'Solusi sangat tepat sasaran, menjawab tantangan spesifik, dan menunjukkan kesesuaian mendalam.',
  },
  problem_validity: {
    0: 'Tidak menjelaskan masalah.',
    1: 'Masalah hanya berupa asumsi tanpa penjelasan memadai.',
    2: 'Masalah dijelaskan, tetapi bukti dan validitas argumen terbatas.',
    3: 'Masalah jelas dan didukung observasi atau bukti yang relevan.',
    4: 'Masalah sangat terdefinisi, didukung bukti kuat, dan menunjukkan pemahaman mendalam terhadap akar masalah.',
  },
  innovation: {
    0: 'Tidak ada solusi atau inovasi yang dijelaskan.',
    1: 'Solusi sangat umum dan tidak menunjukkan keunggulan.',
    2: 'Solusi memiliki beberapa pembeda, tetapi inovasinya masih terbatas.',
    3: 'Solusi memiliki value proposition dan keunggulan yang jelas.',
    4: 'Solusi menawarkan pendekatan inovatif, pembeda kuat, dan integrasi teknologi yang relevan serta bernilai.',
  },
  technical_feasibility: {
    0: 'Tidak ada penjelasan implementasi teknis.',
    1: 'Implementasi teknis tidak realistis atau tidak jelas.',
    2: 'Ada rencana teknis, tetapi masih terdapat kekurangan signifikan.',
    3: 'Arsitektur dan rencana pengembangan realistis.',
    4: 'Arsitektur matang, pilihan teknologi tepat, dan rencana implementasi sangat realistis.',
  },
  impact_metrics: {
    0: 'Tidak menjelaskan dampak.',
    1: 'Dampak hanya berupa klaim umum tanpa target.',
    2: 'Dampak dijelaskan, tetapi metrik keberhasilan belum jelas.',
    3: 'Dampak dan metrik keberhasilan terdefinisi dengan baik.',
    4: 'Dampak terukur, memiliki target kuantitatif yang jelas, dan metode evaluasi yang kuat.',
  },
};

/** Default criteria + weight (port of ai_scoring.py ScoringService.SCORING_CRITERIA). */
export const DEFAULT_SCORING_CRITERIA: AiScoringCriterion[] = [
  {
    id: 'theme_relevance',
    name: 'Relevansi dan Kesesuaian Tema',
    weight: 0.25,
    focus:
      'Sejauh mana solusi menjawab tantangan spesifik dari tema kompetisi.',
  },
  {
    id: 'problem_validity',
    name: 'Kejelasan Masalah dan Validitas Argumen',
    weight: 0.2,
    focus: 'Seberapa kuat masalah didukung observasi atau bukti nyata.',
  },
  {
    id: 'innovation',
    name: 'Inovasi dan Keunggulan Solusi',
    weight: 0.25,
    focus: 'Keunikan value proposition dan integrasi teknologi.',
  },
  {
    id: 'technical_feasibility',
    name: 'Kelayakan Teknis dan Rencana Pengembangan',
    weight: 0.15,
    focus: 'Realisme tech stack dan rencana pengembangan.',
  },
  {
    id: 'impact_metrics',
    name: 'Dampak dan Metrik Keberhasilan',
    weight: 0.15,
    focus: 'Kejelasan target dan keterukuran manfaat.',
  },
];

export const LEVEL_SCORE: Record<number, number> = {
  0: 0,
  1: 25,
  2: 50,
  3: 75,
  4: 100,
};

export const RUBRIC_VERSION = '1.0';

/** Port of PERTANYAAN / DEFAULT_QUESTION in ai_scoring.py. */
export const DEFAULT_SCORING_QUESTION = `
Lakukan penilaian submission berdasarkan seluruh
kriteria dan rubric yang telah diberikan.

Tema kompetisi:

Case 1: Smarter Campus and Learning.

Berfokus pada solusi digital untuk membantu mahasiswa
belajar, berkolaborasi, dan mengakses peluang kampus.

Case 2: Stronger Communities and Everyday Services.

Berfokus pada peningkatan layanan nyata atau alur kerja
operasional agar lebih mudah diakses dan dikelola
oleh komunitas, usaha kecil, relawan, serta penyedia layanan.

Tentukan case yang paling sesuai dengan proposal.
`;
