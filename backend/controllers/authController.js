import { readRootDB, writeRootDB, createId, getAuthUser, createDefaultRules } from '../data/store.js';
import {
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
  extractTokenFromRequest,
} from '../utils/auth.js';
import { DEFAULT_SETTINGS } from '../utils/logic.js';

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email || '',
    createdAt: user.createdAt,
  };
}

function setSessionCookie(res, token) {
  res.cookie('nn_session', token, {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 14,
  });
}

export function getMe(req, res) {
  const root = readRootDB();
  const user = getAuthUser(root, req);
  res.json({ user: sanitizeUser(user) });
}

export function registerAccount(req, res) {
  const root = readRootDB();
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const initialClassName = String(req.body?.className || '').trim();

  if (!fullName) {
    return res.status(400).json({ error: 'Vui lòng nhập họ và tên giáo viên.' });
  }
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    return res.status(400).json({
      error: 'Tên đăng nhập gồm 3-32 ký tự chữ thường không dấu, số hoặc dấu . _ -',
    });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
  }

  const exists = root.users.some((u) => u.username === username);
  if (exists) {
    return res.status(409).json({ error: `Tên đăng nhập "${username}" đã được sử dụng.` });
  }

  const user = {
    id: createId('usr'),
    username,
    fullName,
    email,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  root.users.push(user);

  // Optionally create the teacher's first class right upon registration
  let createdClass = null;
  if (initialClassName) {
    createdClass = {
      id: createId('cls'),
      ownerId: user.id,
      settings: {
        ...DEFAULT_SETTINGS,
        className: initialClassName,
        teacherName: fullName,
      },
      hasDemoData: false,
      students: [],
      rules: createDefaultRules(),
      records: [],
      createdAt: new Date().toISOString(),
    };
    root.classes.push(createdClass);
  }

  const token = generateSessionToken();
  root.sessions[hashSessionToken(token)] = {
    userId: user.id,
    createdAt: new Date().toISOString(),
  };
  writeRootDB(root);
  setSessionCookie(res, token);

  res.status(201).json({
    user: sanitizeUser(user),
    token,
    createdClassId: createdClass ? createdClass.id : null,
  });
}

export function loginAccount(req, res) {
  const root = readRootDB();
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }

  const user = root.users.find((u) => u.username === username);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
  }

  const token = generateSessionToken();
  root.sessions[hashSessionToken(token)] = {
    userId: user.id,
    createdAt: new Date().toISOString(),
  };
  writeRootDB(root);
  setSessionCookie(res, token);

  res.json({ user: sanitizeUser(user), token });
}

export function logoutAccount(req, res) {
  const root = readRootDB();
  const token = extractTokenFromRequest(req);
  if (token) {
    const hashed = hashSessionToken(token);
    if (root.sessions?.[hashed]) {
      delete root.sessions[hashed];
      writeRootDB(root);
    }
  }
  res.clearCookie('nn_session', { path: '/', sameSite: 'none', secure: true });
  res.json({ ok: true });
}
