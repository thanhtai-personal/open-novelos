export type AuthorAiEditorOperation = "none" | "replace_selection" | "replace_document" | "append";

export type AuthorAiEditorSuggestion = {
  message: string;
  operation: AuthorAiEditorOperation;
  text: string;
};

export type CorrectionLearningAnalysis = {
  summary: string;
  issueTypes: string[];
  lessons: string[];
};

export type CorrectionLearningChange = {
  type: string;
  location: string;
  before: string;
  after: string;
  reason: string;
};

export type CorrectionLearningCapture = {
  suggestion: AuthorAiEditorSuggestion;
  learning: {
    analysis: CorrectionLearningAnalysis;
    changes: CorrectionLearningChange[];
  } | null;
  learningStatus: "CAPTURED" | "MISSING" | "INVALID";
  isTruncated: boolean;
};

export const MAX_CORRECTION_LEARNING_CHANGES: number;
export const MAX_CORRECTION_LEARNING_ISSUE_TYPES: number;
export const MAX_CORRECTION_LEARNING_LESSONS: number;
export const MAX_CORRECTION_LEARNING_SUMMARY_LENGTH: number;
export const MAX_CORRECTION_LEARNING_ISSUE_TYPE_LENGTH: number;
export const MAX_CORRECTION_LEARNING_LESSON_LENGTH: number;
export const MAX_CORRECTION_LEARNING_CHANGE_TYPE_LENGTH: number;
export const MAX_CORRECTION_LEARNING_LOCATION_LENGTH: number;
export const MAX_CORRECTION_LEARNING_EXCERPT_LENGTH: number;
export const MAX_CORRECTION_LEARNING_REASON_LENGTH: number;
export const MAX_CORRECTION_LEARNING_ANALYSIS_BYTES: number;
export const MAX_CORRECTION_LEARNING_CHANGE_SET_BYTES: number;

export function isAuthorAiEditingRequest(message: string, hasSelection?: boolean): boolean;
export function parseAuthorAiResponse(value: string): CorrectionLearningCapture | null;
export function parseAuthorAiSuggestion(value: string): AuthorAiEditorSuggestion | null;
export function shouldRetryAuthorAiSuggestion(
  value: string,
  options?: { requiresDocumentChange?: boolean },
): boolean;
