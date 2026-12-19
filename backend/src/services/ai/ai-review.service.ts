/**
 * AI review orchestration (research R3/R4). Loads the saved design, builds the prompt,
 * calls the injected DeepSeek client, parses + validates the JSON output with exactly one
 * repair retry, and guards against concurrent per-level requests. The client is always
 * injected so no test hits the live API.
 *
 * Persistence + the design-hash cache (US2/T017): a successful review is upserted keyed by
 * `(levelId, designHash, model)`; an unchanged design (same key, no `force`) is served from
 * that row with `cached: true` and zero upstream spend (FR-006/FR-007). Failed calls persist
 * nothing (FR-010). `getStored` powers the GET endpoint — restore after reload, never
 * calling upstream.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AiConfig } from '../../config/ai.config.js';
import type { Component, Level } from '../../models/index.js';
import {
  AiReviewPayloadSchema,
  DeepReviewPayloadSchema,
  type AiReview,
  type AiReviewGetResponse,
  type AiReviewPayload,
} from '../../models/ai-review.js';
import type { DesignRepo } from '../../db/design.repo.js';
import type { AiReviewRepo } from '../../db/ai-review.repo.js';
import type { DeepSeekClient, ChatMessage } from './deepseek.client.js';
import { buildReviewPrompt, requiredEdit } from './review-prompt.js';
import { designHash } from './design-hash.js';
import {
  AiMalformedOutputError,
  AiNotConfiguredError,
  AiReviewInFlightError,
  DesignEmptyError,
} from './errors.js';

export interface ReviewOptions {
  /** Use the deep-review model (config.deepModel). */
  deep?: boolean;
  /** Bypass the design-hash cache and re-call the model, replacing the stored row. */
  force?: boolean;
  /** Caller cancel signal, passed through to the upstream client. */
  signal?: AbortSignal;
}

export interface ReviewResult {
  review: AiReview;
  cached: boolean;
}

export interface AiReviewService {
  review(workspaceId: string, level: Level, opts?: ReviewOptions): Promise<ReviewResult>;
  /** Latest stored review for the level's CURRENT saved design (GET endpoint; no upstream). */
  getStored(workspaceId: string, level: Level): AiReviewGetResponse;
}

export interface AiReviewServiceDeps {
  config: AiConfig;
  client: DeepSeekClient;
  designs: DesignRepo;
  reviews: AiReviewRepo;
  componentsById: Map<string, Component>;
}

/** Strip a leading/trailing markdown code fence if the model wrapped its JSON in one. */
function stripCodeFences(raw: string): string {
  const s = raw.trim();
  if (!s.startsWith('```')) return s;
  return s
    .replace(/^```[a-zA-Z]*\s*\n?/, '')
    .replace(/\n?```$/, '')
    .trim();
}

function formatZodError(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
}

type ParseOutcome = { ok: true; payload: AiReviewPayload } | { ok: false; error: string };

function parsePayload(content: string, deep = false, focus?: string): ParseOutcome {
  let json: unknown;
  try {
    json = JSON.parse(stripCodeFences(content));
    if (focus && json && typeof json === 'object') {
      // A model-generated direction can never override a missing mission edge.
      json = { ...json, nextStep: focus };
    }
  } catch (e) {
    return { ok: false, error: `not valid JSON (${(e as Error).message})` };
  }
  const result = (deep ? DeepReviewPayloadSchema : AiReviewPayloadSchema).safeParse(json);
  if (!result.success) return { ok: false, error: formatZodError(result.error) };
  return { ok: true, payload: result.data };
}

export function createAiReviewService(deps: AiReviewServiceDeps): AiReviewService {
  const { config, client, designs, reviews, componentsById } = deps;
  // Per-(workspace, level) in-flight guard (R4): at most one upstream call per level per
  // workspace, so one workspace's review never blocks another's (FR-010 independence).
  const inFlight = new Set<string>();

  return {
    async review(
      workspaceId: string,
      level: Level,
      opts: ReviewOptions = {},
    ): Promise<ReviewResult> {
      // Not-configured short-circuits before any hash/prompt work (FR-009; hardened in T021).
      if (!config.enabled) throw new AiNotConfiguredError();

      const guardKey = `${workspaceId}:${level.id}`;
      if (inFlight.has(guardKey)) throw new AiReviewInFlightError();
      inFlight.add(guardKey);
      try {
        const design = designs.getByLevelId(workspaceId, level.id);
        const nodes = design?.nodes ?? [];
        const edges = design?.edges ?? [];
        if (nodes.length === 0) throw new DesignEmptyError();

        const model = opts.deep ? config.deepModel : config.model;
        const reasoningEffort = opts.deep ? config.reasoningEffort : 'none';
        const hash = designHash(nodes, edges, { level, model, effort: reasoningEffort });

        // Cache (FR-007): an unchanged design reviewed by the same model is served from the
        // stored row — instant, zero upstream spend. `force` bypasses this to re-generate.
        if (!opts.force) {
          const hit = reviews.findByKey(workspaceId, level.id, hash, model);
          if (hit) return { review: hit, cached: true };
        }

        // buildReviewPrompt throws DesignTooLargeError above the 200-node cap.
        const prompt = { level, nodes, edges, componentsById, deep: opts.deep };
        const focus = requiredEdit(prompt);
        const messages = buildReviewPrompt(prompt, focus);

        // First attempt.
        let result = await client.complete({
          model,
          messages,
          reasoningEffort,
          signal: opts.signal,
        });
        const usage = { ...result.usage, latencyMs: result.latencyMs };
        let parsed = parsePayload(result.content, opts.deep, focus);

        // Exactly one repair retry echoing the error and demanding conformant JSON (FR-011).
        if (!parsed.ok) {
          const repairMessages: ChatMessage[] = [
            ...messages,
            {
              role: 'user',
              content: `Your previous response was ${parsed.error}. Respond again with a SINGLE valid JSON object that matches the required schema exactly — no markdown, no code fences, no text before or after.`,
            },
          ];
          result = await client.complete({
            model,
            messages: repairMessages,
            reasoningEffort,
            signal: opts.signal,
          });
          usage.promptTokens += result.usage.promptTokens;
          usage.completionTokens += result.usage.completionTokens;
          usage.latencyMs += result.latencyMs;
          parsed = parsePayload(result.content, opts.deep, focus);
          if (!parsed.ok) throw new AiMalformedOutputError();
        }

        const review: AiReview = {
          id: randomUUID(),
          levelId: level.id,
          designHash: hash,
          model,
          reasoningEffort,
          payload: parsed.payload,
          usage,
          createdAt: new Date().toISOString(),
        };

        // Persist only after a successful, validated call (FR-010); a forced re-run overwrites
        // the row for this exact key (FR-006). Flash and deep reviews use different keys, so
        // they coexist as separate rows (R5).
        reviews.upsertReview(workspaceId, review);

        return { review, cached: false };
      } finally {
        inFlight.delete(guardKey);
      }
    },

    getStored(workspaceId: string, level: Level): AiReviewGetResponse {
      const models = { default: config.model, deep: config.deepModel };
      const design = designs.getByLevelId(workspaceId, level.id);
      const nodes = design?.nodes ?? [];
      const edges = design?.edges ?? [];

      // Newest row matching the CURRENT design's hash across both models (default + deep
      // coexist; newest wins). No current review ⇒ stale when older reviews exist for other
      // hashes, i.e. the design changed since it was last reviewed (contracts/api.md § GET).
      const review =
        nodes.length > 0
          ? reviews.findLatestForHashes(
              workspaceId,
              level.id,
              designHash(nodes, edges, { level, model: config.model, effort: 'none' }),
              designHash(nodes, edges, {
                level,
                model: config.deepModel,
                effort: config.reasoningEffort,
              }),
            )
          : null;
      const stale = review === null && reviews.hasAnyForLevel(workspaceId, level.id);

      // `available` mirrors whether AI review is configured (FR-009): a disabled config
      // reports false so the UI hides the feature without ever calling upstream.
      return { available: config.enabled, models, review, stale };
    },
  };
}
