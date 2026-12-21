import { AppError } from '../../errors/app-error.js';
import type { AuthUser } from '../../middleware/authenticate.js';

export const assertOwnerOrAdmin = (auth: AuthUser, ownerId: string) => {
  if (auth.role === 'admin' || auth.userId === ownerId) {
    return true;
  }
  throw new AppError(403, 'FORBIDDEN', 'Insufficient permissions');
};
