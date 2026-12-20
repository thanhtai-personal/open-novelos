export type AuthUser = {
  id: string;
  email: string | null;
  username?: string | null;
  role: 'reader' | 'editor' | 'admin';
  status: 'active' | 'locked' | 'disabled';
  displayName: string | null;
  avatarUrl: string | null;
  vietnameseAuthorConversationEnabled?: boolean | null;
};
