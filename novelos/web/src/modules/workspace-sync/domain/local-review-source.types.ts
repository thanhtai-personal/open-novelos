export type LocalReviewSource =
  | { status: "FOUND"; sourceRef: string; content: string; dirty: boolean }
  | { status: "NOT_LINKED" | "NOT_MAPPED" | "MISSING" | "PERMISSION_REQUIRED"; sourceRef?: string; workspaceName?: string }
  | { status: "UNAVAILABLE"; message: string };
