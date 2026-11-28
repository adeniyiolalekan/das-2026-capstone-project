import { DomainError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { requireText } from '../domain/validation.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';

const VALID_ROLES = new Set(['attendee', 'organizer', 'staff']);

function sanitizeUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function normalizeEmail(email) {
  const cleaned = requireText(email, 'email').toLowerCase();
  if (!cleaned.includes('@') || !cleaned.includes('.')) {
    throw new DomainError('VALIDATION', 'Please enter a valid email address');
  }
  return cleaned;
}

export function createAuthService({ repository, tokenOptions = {} }) {
  return {
    async signup(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }
      const email = normalizeEmail(input.email);
      const password = typeof input.password === 'string' ? input.password : '';
      if (password.length < 8) {
        throw new DomainError('VALIDATION', 'Password must be at least 8 characters');
      }
      const role = input.role ?? 'attendee';
      if (!VALID_ROLES.has(role)) {
        throw new DomainError('VALIDATION', 'Role must be attendee, organizer, or staff');
      }
      if (await repository.findUserByEmail(email)) {
        throw new DomainError('EMAIL_TAKEN', 'That email is already registered');
      }
      const passwordHash = await hashPassword(password);
      const user = await repository.insertUser({
        id: newId(),
        name: input.name ? String(input.name).trim() : email.split('@')[0],
        email,
        passwordHash,
        role,
        createdAt: new Date().toISOString(),
      });
      const safeUser = sanitizeUser(user);
      const token = signToken({ sub: safeUser.id, email: safeUser.email, role: safeUser.role }, tokenOptions);
      return { user: safeUser, token };
    },

    async login(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }
      const email = normalizeEmail(input.email);
      const password = typeof input.password === 'string' ? input.password : '';
      const user = await repository.findUserByEmail(email);
      const valid = user ? await verifyPassword(password, user.passwordHash) : false;
      if (!user || !valid) {
        throw new DomainError('INVALID_CREDENTIALS', 'Invalid email or password');
      }
      const safeUser = sanitizeUser(user);
      const token = signToken({ sub: safeUser.id, email: safeUser.email, role: safeUser.role }, tokenOptions);
      return { user: safeUser, token };
    },

    async getProfile(userId) {
      const user = await repository.findUserById(userId);
      if (!user) throw new DomainError('UNAUTHENTICATED', 'User not found');
      return sanitizeUser(user);
    },
  };
}
