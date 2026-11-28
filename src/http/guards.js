import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function optionalUser(request, tokenOptions) {
  const auth = request.headers.authorization;
  if (!auth) return undefined;
  const [scheme, token] = auth.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new DomainError('UNAUTHENTICATED', 'Invalid Authorization header');
  }
  const claims = verifyToken(token, tokenOptions);
  return { id: claims.sub, email: claims.email, role: claims.role };
}

export function requireUser(request, tokenOptions) {
  const user = optionalUser(request, tokenOptions);
  if (!user) throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  return user;
}

export function requireRole(user, ...allowedRoles) {
  if (!user) throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  if (!allowedRoles.includes(user.role)) {
    throw new DomainError('FORBIDDEN', 'You do not have permission to perform this action');
  }
  return user;
}
