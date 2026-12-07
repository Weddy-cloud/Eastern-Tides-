import type { UserRole } from "./user";

declare global {
  /**
   * Claims added by the Clerk session-token template `{"role": "{{user.public_metadata.role}}"}`.
   * The backend mirrors the MongoDB role into public_metadata; the API still enforces the DB role.
   */
  interface CustomJwtSessionClaims {
    role?: UserRole;
  }
}

export {};
