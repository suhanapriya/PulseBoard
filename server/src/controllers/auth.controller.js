import { registerUser, loginUser, signToken } from '../services/authService.js';
import { setAuthCookie, clearAuthCookie } from '../utils/authCookie.js';

export async function register(req, res) {
  const user = await registerUser(req.body);
  setAuthCookie(res, signToken(user._id));
  res.status(201).json({ success: true, data: { user } });
}

export async function login(req, res) {
  const user = await loginUser(req.body);
  setAuthCookie(res, signToken(user._id));
  res.json({ success: true, data: { user } });
}

export function logout(req, res) {
  clearAuthCookie(res);
  res.json({ success: true, data: null });
}

export function me(req, res) {
  res.json({ success: true, data: { user: req.user } });
}
