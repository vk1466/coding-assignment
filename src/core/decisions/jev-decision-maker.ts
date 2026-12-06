import type { AiGatewayClient } from "@/lib/clients/ai-gateway";

import {
  answerabilityApplies,
  applyAnswerabilityPolicy,
  applyIntentPolicy,
} from "./policy";
import type {
  AnswerabilityDecision,
  DecisionInput,
  DecisionMaker,
  DecisionSheet,
  IntentDecision,
} from "./types";

const MAX_SHEETS = 20;
const MAX_COLUMNS = 30;
const MAX_LABEL = 80;

const INTENT_CRITERIA = {
  spreadsheet_question:
    "Asks for numbers, rows, lists, or comparisons from the workspace spreadsheets. A filter word that may not be a column still counts.",
  schedule_message:
    "Asks to send a one-time reminder or a one-time spreadsheet answer at a future time.",
  manage_schedules:
    "Asks to list, show, or cancel scheduled messages. Not a new schedule.",
  unsupported:
    "A concrete request this assistant must refuse: a repeating schedule, editing or writing spreadsheet data, forecasting or predicting a future value, writing an essay or other content that is not a spreadsheet answer, a file type other than CSV or XLSX, live web or real-time information, or search by meaning.",
  small_talk_or_help:
    "A greeting, thanks, or a question about what this assistant can do.",
  unclear:
    "The message does not say what to look up, what to schedule, or what to change, and recentTurns do not resolve it. A short reply such as 'B', 'option B', or a restatement of an earlier option continues that earlier request.",
} as const;

const QUESTIONS = {
  intent: {
    type: "choice" as const,
    instructions:
      "What is this user turn asking for? Pick the closest option. Use recentTurns to resolve a short reply such as a letter, 'option B', or a restatement of an earlier option. Recurring schedules, editing data, forecasting, essays, other file types, and live web information are unsupported.",
    criteria: INTENT_CRITERIA,
  },
  answerable: {
    type: "boolean" as const,
    instructions:
      "The listed sheets contain the columns needed to answer. False when a needed measure is not a listed column, including profit, cost, or margin when the sheets only list amounts. True when the question can be answered from the listed columns, including when a filter word such as 'local' is not itself a column — values can be checked and the missing marker reported.",
    criteria: {
      true: "The question can be answered from the listed columns, even if a filter word is not a column name.",
      false: "A needed measure is absent, or there are no sheets.",
    },
  },
  dataPrompt: {
    type: "boolean" as const,
    instructions:
      "The user wants a spreadsheet question answered now, or answered later when a scheduled message is sent. False for a plain reminder, listing or canceling schedules, small talk, or an unsupported request.",
  },
};

interface RawDecision {
  intent: IntentDecision;
  answerability: AnswerabilityDecision;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimLabel(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= MAX_LABEL) return trimmed;
  return trimmed.slice(0, MAX_LABEL);
}

function trimSheets(sheets: DecisionSheet[]): DecisionSheet[] {
  return sheets.slice(0, MAX_SHEETS).map((sheet) => ({
    sheetName: trimLabel(sheet.sheetName),
    rowCount: sheet.rowCount,
    columns: sheet.columns.slice(0, MAX_COLUMNS).map((column) => ({
      name: trimLabel(column.name),
      type: trimLabel(column.type),
    })),
  }));
}

/**
 * TypeSafe confidence for a choice question.
 * Shape: providerMetadata.typesafe.confidence[questionId], a number in [0, 1].
 * When that field is missing, the selected option's probability is the fallback.
 */
export function readChoiceConfidence(
  providerMetadata: unknown,
  questionId: string,
  choice: string,
  probabilities: Record<string, number> | undefined,
): number {
  if (isRecord(providerMetadata) && isRecord(providerMetadata.typesafe)) {
    const confidence = providerMetadata.typesafe.confidence;
    if (isRecord(confidence)) {
      const value = confidence[questionId];
      if (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 1
      ) {
        return value;
      }
    }
  }
  const selected = probabilities?.[choice];
  if (typeof selected === "number" && Number.isFinite(selected))
    return selected;
  return 0;
}

export class JevDecisionMaker implements DecisionMaker {
  private readonly pending = new WeakMap<DecisionInput, Promise<RawDecision>>();

  constructor(
    private readonly client: Pick<AiGatewayClient, "decide">,
    private readonly loadSheets: (
      workspaceId: string,
    ) => Promise<DecisionSheet[]>,
  ) {}

  routeIntent(input: DecisionInput): Promise<IntentDecision> {
    return this.load(input).then((decision) => decision.intent);
  }

  checkAnswerable(input: DecisionInput): Promise<AnswerabilityDecision> {
    return this.load(input).then((decision) => decision.answerability);
  }

  private load(input: DecisionInput): Promise<RawDecision> {
    const existing = this.pending.get(input);
    if (existing) return existing;
    const promise = this.decide(input);
    this.pending.set(input, promise);
    return promise;
  }

  private async decide(input: DecisionInput): Promise<RawDecision> {
    const sheets = trimSheets(await this.loadSheets(input.workspaceId));
    const result = await this.client.decide({
      state: {
        latestUserMessage: input.latestUserMessage,
        recentTurns: input.recentTurns,
        hasSheets: sheets.length > 0,
        sheets,
      },
      questions: QUESTIONS,
      requestId: input.requestId,
      ...(input.abortSignal ? { abortSignal: input.abortSignal } : {}),
      // One try. Retries would blow the chat deadline, and failure falls through.
      maxRetries: 0,
    });

    const intentAnswer = result.answers.intent;
    const confidence = readChoiceConfidence(
      result.providerMetadata,
      "intent",
      intentAnswer.choice,
      intentAnswer.probabilities,
    );
    const routed = applyIntentPolicy(intentAnswer.choice, confidence);
    const intent: IntentDecision = {
      passThrough: false,
      intent: routed.intent,
      confidence: routed.confidence,
      sheets,
    };

    const applies = answerabilityApplies(
      routed.intent,
      result.answers.dataPrompt.probability,
    );
    const answerability: AnswerabilityDecision = applies
      ? {
          applies: true,
          status: applyAnswerabilityPolicy(
            result.answers.answerable.probability,
          ),
          probability: result.answers.answerable.probability,
        }
      : { applies: false };

    return { intent, answerability };
  }
}
