import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../modules/users/schemas/user.schema.js';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
