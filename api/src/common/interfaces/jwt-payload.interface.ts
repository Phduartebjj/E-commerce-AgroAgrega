import type { Request } from 'express';
import type { UserRole } from '../../modules/users/schemas/user.schema.js';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}
