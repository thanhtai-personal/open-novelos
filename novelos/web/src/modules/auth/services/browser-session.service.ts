import {
  ensureBrowserAuthSession,
  getBrowserAuthSnapshot,
  subscribeBrowserAuth,
} from "@/modules/auth/api/browser-session.api";

export const browserSessionService = {
  ensure: ensureBrowserAuthSession,
  getSnapshot: getBrowserAuthSnapshot,
  subscribe: subscribeBrowserAuth,
} as const;
