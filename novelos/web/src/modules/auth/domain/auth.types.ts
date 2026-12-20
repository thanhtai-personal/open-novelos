export type AuthUser = {
  id: string;
  email: string | null;
  username?: string | null;
  role: "reader" | "editor" | "admin";
  status: "active" | "locked" | "disabled";
  displayName: string | null;
  avatarUrl: string | null;
  vietnameseAuthorConversationEnabled?: boolean | null;
};

export type UpdateProfileInput = {
  displayName?: string;
  avatarUrl?: string;
  vietnameseAuthorConversationEnabled?: boolean;
};

export type BrowserAuthSession = {
  authenticated: true;
  user: AuthUser;
  userId: string;
  email: string | null;
  expiresAt: number;
  csrfToken: string;
};

export type BrowserAuthSnapshot =
  | { status: "checking"; session: null; error: null }
  | { status: "authenticated"; session: BrowserAuthSession; error: null }
  | { status: "anonymous"; session: null; error: null }
  | { status: "denied"; session: null; error: string };

export type AuthResult = {
  session: BrowserAuthSession | null;
  user: AuthUser | null;
  verificationRequired: boolean;
};
