import { requireSession, authenticatedUserId } from '../services/sessionAuth.js';

/** Legacy usage/video handler compatibility. Invalid or absent auth never grants dev identity. */
export function authMiddleware(req: any, res: any, next: any) {
  return requireSession(req, res, () => {
    req.userId = authenticatedUserId(req);
    req.user = { sub: req.userId };
    next();
  });
}
