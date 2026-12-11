export interface AiScoringCriterion {
  id: string;
  name: string;
  /** Fraction (0-1), e.g. 0.25 for 25%. */
  weight: number;
  focus: string;
}

export type AiScoringRubric = Record<string, Record<number, string>>;

export interface AiScoringEvidence {
  page: number;
  text: string;
}

export interface AiScoringCriteriaResult {
  id: string;
  level: number;
  reasoning: string;
  evidence: AiScoringEvidence[];
  level_score?: number;
}

export interface AiScoringResult {
  scoring_hash: string;
  criteria: AiScoringCriteriaResult[];
  final_score: number;
  overall_feedback: string;
}

export interface AiScoringVisualContent {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}

export interface ExtractedDocument {
  text: string;
  visual: AiScoringVisualContent[];
  pages: number;
}
