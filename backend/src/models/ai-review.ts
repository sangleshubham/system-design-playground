/**
 * Zod schemas + TS types for the AI design review feature (data-model.md,
 * contracts/api.md). `AiReviewPayloadSchema` validates the model's own JSON output;
 * `AiReview` is the persisted record; the error-code union drives the HTTP error
 * mapping in ai-review.route.ts.
 */
import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Model output payload                                                */
/* ------------------------------------------------------------------ */

const advice = z.string().trim().min(1).max(600);
export const AiReviewPayloadSchema = z.object({
  nextStep: advice,
  why: advice,
});
export const DeepReviewPayloadSchema = AiReviewPayloadSchema.extend({
  findings: z.array(advice).length(3),
  tradeoffs: z.array(advice).min(2).max(3),
  test: advice,
});
export type AiReviewPayload =
  z.infer<typeof AiReviewPayloadSchema> | z.infer<typeof DeepReviewPayloadSchema>;

/* ------------------------------------------------------------------ */
/* Persisted record                                                    */
/* ------------------------------------------------------------------ */

export interface AiReviewUsage {
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}

export interface AiReview {
  id: string;
  levelId: string;
  designHash: string;
  model: string;
  reasoningEffort: 'none' | 'low' | 'high' | 'max';
  payload: AiReviewPayload;
  usage: AiReviewUsage;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Request/response contracts                                          */
/* ------------------------------------------------------------------ */

export const AiReviewRequestSchema = z.object({
  force: z.boolean().optional(),
  deep: z.boolean().optional(),
});
export type AiReviewRequest = z.infer<typeof AiReviewRequestSchema>;

export interface AiReviewPostResponse {
  review: AiReview;
  cached: boolean;
}

export interface AiReviewGetResponse {
  available: boolean;
  models: { default: string; deep: string };
  review: AiReview | null;
  stale: boolean;
}

/* ------------------------------------------------------------------ */
/* Error codes (contracts/api.md)                                      */
/* ------------------------------------------------------------------ */

export const AI_REVIEW_ERROR_CODES = [
  'level_not_found',
  'design_empty',
  'design_too_large',
  'ai_review_in_flight',
  'ai_not_configured',
  'ai_rate_limited',
  'ai_auth_failed',
  'ai_out_of_credit',
  'ai_upstream_error',
  'ai_malformed_output',
  'ai_timeout',
] as const;
export type AiReviewErrorCode = (typeof AI_REVIEW_ERROR_CODES)[number];
