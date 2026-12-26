import {
  readRootDB,
  writeRootDB,
  createId,
  getAuthUser,
  createDefaultRules,
  SESSION_TTL_MS,
} from '../data/store.js';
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

function pruneExpiredSessions(root) {
  if (!root.sessions || typeof root.sessions !== 'object') {
    root.sessions = {};
    return;
  }
  const now = Date.now();
  for (const [k, s] of Object.entries(root.sessions)) {
    const t = Date.parse(s?.createdAt || '');
    if (!Number.isFinite(t) || now - t > SESSION_TTL_MS) {
      delete root.sessions[k];
    }
  }
}

function getCookieOptions(req) {
  const isSecure = Boolean(req?.secure || req?.headers?.['x-forwarded-proto'] === 'https');
  const opts = {
    httpOnly: true,
    sameSite: isSecure ? 'none' : 'lax',
    secure: isSecure,
    path: '/',
  };
  if (isSecure) {
    opts.partitioned = true;
  }
  return opts;
}

function setSessionCookie(req, res, token) {
  res.cookie('nn_session', token, {
    ...getCookieOptions(req),
    maxAge: SESSION_TTL_MS,
  });
}

export function getMe(req, res) {
  const root = readRootDB();
  const user = getAuthUser(root, req);
  res.json({ user: sanitizeUser(user) });
}

export function registerAccount(req, res) {
  const root = readRootDB();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const rawUsername = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const fullName = String(req.body?.fullName || '').trim();
  const initialClassName = String(req.body?.className || '').trim();
  const schoolYear = String(req.body?.schoolYear || DEFAULT_SETTINGS.schoolYear).trim();

  if (!fullName) {
    return res.status(400).json({ error: 'Vui lòng nhập họ và tên giáo viên.' });
  }
  if (!email && !rawUsername) {
    return res.status(400).json({ error: 'Vui lòng nhập email hoặc tên đăng nhập.' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Email không hợp lệ.' });
  }
  const username = rawUsername || email;
  if (rawUsername && !/^[a-z0-9_.-]{3,32}$/.test(rawUsername)) {
    return res.status(400).json({
      error: 'Tên đăng nhập gồm 3-32 ký tự chữ thường không dấu, số hoặc dấu . _ -',
    });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
  }

  const exists = root.users.some(
    (u) =>
      (email && String(u.email || '').toLowerCase() === email) ||
      String(u.username || '').toLowerCase() === username
  );
  if (exists) {
    return res.status(409).json({
      error: email
        ? `Email "${email}" đã được đăng ký.`
        : `Tên đăng nhập "${username}" đã được sử dụng.`,
    });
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
        schoolYear: schoolYear || DEFAULT_SETTINGS.schoolYear,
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

  pruneExpiredSessions(root);
  const token = generateSessionToken();
  root.sessions[hashSessionToken(token)] = {
    userId: user.id,
    createdAt: new Date().toISOString(),
  };
  writeRootDB(root);
  setSessionCookie(req, res, token);

  res.status(201).json({
    user: sanitizeUser(user),
    token,
    createdClassId: createdClass ? createdClass.id : null,
    createdClass: createdClass
      ? {
          id: createdClass.id,
          className: createdClass.settings.className,
          schoolYear: createdClass.settings.schoolYear,
          teacherName: createdClass.settings.teacherName,
        }
      : null,
  });
}

export function loginAccount(req, res) {
  const root = readRootDB();
  const identifier = String(req.body?.email || req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập email/tên đăng nhập và mật khẩu.' });
  }

  const user = root.users.find(
    (u) =>
      String(u.username || '').toLowerCase() === identifier ||
      (u.email && String(u.email || '').toLowerCase() === identifier)
  );
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Sai email/tên đăng nhập hoặc mật khẩu.' });
  }

  pruneExpiredSessions(root);
  const token = generateSessionToken();
  root.sessions[hashSessionToken(token)] = {
    userId: user.id,
    createdAt: new Date().toISOString(),
  };
  writeRootDB(root);
  setSessionCookie(req, res, token);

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
  res.clearCookie('nn_session', getCookieOptions(req));
  res.json({ ok: true });
}
