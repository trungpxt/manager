/**
 * RESTful API client for "Quản Lý Nề Nếp Lớp Học".
 * All communication with the Express backend lives here.
 */

const API_BASE = import.meta.env?.VITE_API_URL || '';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  let response;
  try {
    response = await fetch(url, { ...options, headers });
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

  // Export URLs (for direct download)
  getTemplateDownloadUrl: () => `${API_BASE}/api/export/template`,
  getReportDownloadUrl: (period = 'week') =>
    `${API_BASE}/api/export/report${buildQuery({ period })}`,
};
