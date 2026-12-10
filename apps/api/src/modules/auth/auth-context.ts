export interface AuthContext {
  /** Immutable Supabase Auth user UUID from the verified Auth response. */
  subject: string;
}

export interface AuthenticatedRequest {
  headers: { authorization?: string };
  auth?: AuthContext;
}
