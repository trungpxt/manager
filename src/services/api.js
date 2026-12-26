/**
 * RESTful API client for "Quản Lý Nề Nếp Lớp Học".
 * All communication with the Express backend lives here.
 */

const API_BASE = import.meta.env?.VITE_API_URL || '';

// Kept strictly in module memory (never localStorage) for safety
let authToken = '';
let activeClassId = '';

export function setApiAuthToken(token) {
  authToken = token || '';
}

export function setApiActiveClassId(classId) {
  activeClassId = classId || '';
}

export function getApiActiveClassId() {
  return activeClassId;
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  if (activeClassId) {
    headers['X-Class-Id'] = activeClassId;
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new Error('Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng hoặc khởi động lại backend.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    if (contentType.includes('application/json')) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Yêu cầu thất bại (mã ${response.status}).`);
    }
    throw new Error(`Yêu cầu thất bại (mã ${response.status}).`);
  }

  if (contentType.includes('application/json')) {
    return response.json();
  }
  return response;
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const api = {
  // Auth
  getMe: () => request('/api/auth/me'),
  register: (data) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // Classes
  getClasses: () => request('/api/classes'),
  createClass: (data) =>
    request('/api/classes', { method: 'POST', body: JSON.stringify(data) }),
  updateClass: (id, data) =>
    request(`/api/classes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteClass: (id) =>
    request(`/api/classes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Unified Smart Import (PDF / Image / Excel / CSV / Word)
  smartPreviewImport: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request('/api/import/preview', { method: 'POST', body: formData });
  },
  smartCommitImport: (payload) =>
    request('/api/import/commit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Students
  getStudents: (params) => request(`/api/students${buildQuery(params)}`),
  createStudent: (data) =>
    request('/api/students', { method: 'POST', body: JSON.stringify(data) }),
  updateStudent: (id, data) =>
    request(`/api/students/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteStudent: (id) =>
    request(`/api/students/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  bulkDeleteStudents: (ids) =>
    request('/api/students/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  bulkUpdateTeam: (ids, team) =>
    request('/api/students/bulk-team', {
      method: 'POST',
      body: JSON.stringify({ ids, team }),
    }),
  previewExcelFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request('/api/students/preview-excel', { method: 'POST', body: formData });
  },
  importStudentsBulk: (rows, mode = 'skip') =>
    request('/api/students/import', {
      method: 'POST',
      body: JSON.stringify({ rows, mode }),
    }),

  // Rules & settings
  getRules: () => request('/api/rules'),
  createRule: (data) =>
    request('/api/rules', { method: 'POST', body: JSON.stringify(data) }),
  updateRule: (id, data) =>
    request(`/api/rules/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteRule: (id) =>
    request(`/api/rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateSettings: (data) =>
    request('/api/rules/settings', { method: 'PUT', body: JSON.stringify(data) }),

  // Records
  getRecords: (params) => request(`/api/records${buildQuery(params)}`),
  createRecords: (data) =>
    request('/api/records', { method: 'POST', body: JSON.stringify(data) }),
  parseQuickInput: (text) =>
    request('/api/records/parse', { method: 'POST', body: JSON.stringify({ text }) }),
  updateRecord: (id, data) =>
    request(`/api/records/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteRecord: (id) =>
    request(`/api/records/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  bulkDeleteRecords: (ids) =>
    request('/api/records/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  undoBatchRecords: (ids) =>
    request('/api/records/undo-batch', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  // Stats & Zalo
  getStats: (period = 'week') => request(`/api/stats${buildQuery({ period })}`),
  getZaloSummary: (period = 'week') => request(`/api/stats/zalo${buildQuery({ period })}`),

  // Demo data
  clearDemoData: () => request('/api/demo', { method: 'DELETE' }),
  restoreDemoData: () => request('/api/demo/restore', { method: 'POST' }),

  // Export URLs (include activeClassId so direct download exports the right class)
  getTemplateDownloadUrl: () => `${API_BASE}/api/export/template`,
  getReportDownloadUrl: (period = 'week') =>
    `${API_BASE}/api/export/report${buildQuery({ period, classId: activeClassId || undefined })}`,
};
