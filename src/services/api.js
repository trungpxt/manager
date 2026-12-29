/**
 * Unified API facade for "Quản Lý Nề Nếp Lớp Học".
 * - Signed-in teachers: persisted permanently in Firebase Firestore (cloudStore).
 * - Guest mode (no account): persisted locally in browser localStorage (guestStore).
 * - Smart file parsing (PDF/Word/Excel/Image): uses Express backend /api/import/preview.
 */
import { auth } from '../firebase.js';
import { cloudStore, clearCloudCache } from './cloudStore.js';
import { createGuestStore } from './guestStore.js';

const API_BASE = import.meta.env?.VITE_API_URL || '';
const guestStore = createGuestStore();

let activeClassId = '';

export function setApiAuthToken() {
  // Firebase Auth manages ID tokens and persistence automatically.
}

export function setApiActiveClassId(classId) {
  activeClassId = classId || '';
}

export function getApiActiveClassId() {
  return activeClassId;
}

export function isCloudAuthenticated() {
  return Boolean(auth.currentUser?.uid);
}

function getStore() {
  return auth.currentUser?.uid ? cloudStore : guestStore;
}

async function serverRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch {
    throw new Error('Không thể kết nối đến máy chủ đọc tệp. Vui lòng thử lại.');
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

export const api = {
  // Storage mode helper
  getActiveClassSnapshot: () => getStore().getActiveClassSnapshot(activeClassId),
  clearCache: () => clearCloudCache(),

  // Classes
  getClasses: () => getStore().getClasses(),
  createClass: (data) => getStore().createClass(data),
  updateClass: (id, data) => getStore().updateClass(id, data),
  deleteClass: (id) => getStore().deleteClass(id),
  persistActiveClass: async (classId) => {
    setApiActiveClassId(classId);
    if (auth.currentUser?.uid && classId) {
      await cloudStore.setActiveClass(classId).catch(() => {});
    }
  },

  // Unified Smart Import (server parses PDF / Image / Excel / CSV / Word; commit goes to active cloud/guest store)
  smartPreviewImport: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return serverRequest('/api/import/preview', { method: 'POST', body: formData });
  },
  smartCommitImport: (payload) => getStore().smartCommitImport(activeClassId, payload),

  // Students
  getStudents: (params) => getStore().getStudents(activeClassId, params),
  createStudent: (data) => getStore().createStudent(activeClassId, data),
  updateStudent: (id, data) => getStore().updateStudent(activeClassId, id, data),
  deleteStudent: (id) => getStore().deleteStudent(activeClassId, id),
  bulkDeleteStudents: (ids) => getStore().bulkDeleteStudents(activeClassId, ids),
  bulkUpdateTeam: (ids, team) => getStore().bulkUpdateTeam(activeClassId, ids, team),
  importStudentsBulk: (rows, mode = 'skip') => getStore().importStudentsBulk(activeClassId, rows, mode),

  // Rules & settings
  getRules: () => getStore().getRules(activeClassId),
  createRule: (data) => getStore().createRule(activeClassId, data),
  updateRule: (id, data) => getStore().updateRule(activeClassId, id, data),
  deleteRule: (id) => getStore().deleteRule(activeClassId, id),
  updateSettings: (data) => getStore().updateSettings(activeClassId, data),

  // Records
  getRecords: (params) => getStore().getRecords(activeClassId, params),
  createRecords: (data) => getStore().createRecords(activeClassId, data),
  parseQuickInput: (text) => getStore().parseQuickInput(activeClassId, text),
  updateRecord: (id, data) => getStore().updateRecord(activeClassId, id, data),
  deleteRecord: (id) => getStore().deleteRecord(activeClassId, id),
  bulkDeleteRecords: (ids) => getStore().bulkDeleteRecords(activeClassId, ids),
  undoBatchRecords: (ids) => getStore().undoBatchRecords(activeClassId, ids),

  // Stats & Zalo
  getStats: (period = 'week') => getStore().getStats(activeClassId, period),
  getZaloSummary: (period = 'week') => getStore().getZaloSummary(activeClassId, period),

  // Demo data
  clearDemoData: () => getStore().clearDemoData(activeClassId),
  restoreDemoData: () => getStore().restoreDemoData(activeClassId),

  // Export URLs kept for backward compatibility
  getTemplateDownloadUrl: () => `${API_BASE}/api/export/template`,
  getReportDownloadUrl: (period = 'week') =>
    `${API_BASE}/api/export/report?period=${encodeURIComponent(period)}&classId=${encodeURIComponent(
      activeClassId || ''
    )}`,
};
