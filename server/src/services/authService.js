import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const SALT_ROUNDS = 10;

// Used when the email doesn't exist, so a login for an unknown email takes as long
// as one with a wrong password. Otherwise response time reveals which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', SALT_ROUNDS);

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// "Suhana Priya" -> "suhana-priya-3f9a". The random suffix keeps slugs unique
// without asking the user to pick one.
async function generateStatusSlug(name) {
  const base = slugify(name) || 'user';
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = `${base}-${crypto.randomBytes(2).toString('hex')}`;
    if (!(await User.exists({ statusSlug: slug }))) return slug;
  }
  throw new Error('Could not generate a unique status slug');
}

export async function registerUser({ name, email, password }) {
  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const statusSlug = await generateStatusSlug(name);

  return User.create({ name, email, passwordHash, statusSlug });
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  // Same message for both cases so the response doesn't reveal which emails exist.
  if (!user || !passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  return user;
}

export function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

// Returns the user id, or null if the token is missing, expired or tampered with.
export function verifyToken(token) {
  try {
    return jwt.verify(token, env.JWT_SECRET).sub;
  } catch {
    return null;
  }
}
