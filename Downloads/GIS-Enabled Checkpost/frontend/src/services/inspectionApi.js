import api, { fetchAuthorizedBlob } from './api';

const cleanParams = (params = {}) => {
  const out = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') out[k] = v;
  });
  return out;
};

export const inspectionApi = {
  // Districts & Check Posts
  async listDistricts() {
    const { data } = await api.get('/checkposts/districts');
    return data.data.districts || [];
  },

  async listCheckPosts(params = {}) {
    const { data } = await api.get('/checkposts', {
      params: cleanParams({ limit: 100, ...params }),
    });
    return data.data.checkPosts || [];
  },

  async createCheckPost(payload) {
    const { data } = await api.post('/checkposts', payload);
    return data.data.checkPost;
  },

  async updateCheckPost(id, payload) {
    const { data } = await api.patch(`/checkposts/${id}`, payload);
    return data.data.checkPost;
  },

  async updateCheckPostStatus(id, operationalStatus) {
    const { data } = await api.patch(`/checkposts/${id}/status`, { operationalStatus });
    return data.data.checkPost;
  },

  async getCheckPostOfficers(id, includeHistory = false) {
    const { data } = await api.get(`/checkposts/${id}/officers`, {
      params: { includeHistory: includeHistory ? 'true' : 'false' },
    });
    return data.data.assignments || [];
  },

  async assignOfficerToCheckPost(checkPostId, payload) {
    const { data } = await api.post(`/checkposts/${checkPostId}/officers`, payload);
    return data.data.assignment;
  },

  async removeOfficerAssignment(checkPostId, assignmentId) {
    const { data } = await api.delete(`/checkposts/${checkPostId}/officers/${assignmentId}`);
    return data.data.assignment;
  },

  // Inspections (Module 2)
  async createInspection(payload) {
    const { data } = await api.post('/inspections', payload);
    return data.data.inspection;
  },

  async listInspections(params = {}) {
    const { data } = await api.get('/inspections', {
      params: cleanParams(params),
    });
    return data.data;
  },

  async getInspectionById(id) {
    const { data } = await api.get(`/inspections/${id}`);
    return data.data.inspection;
  },

  // Documents (Module 3)
  async listDocuments(params = {}) {
    const { data } = await api.get('/documents', {
      params: cleanParams(params),
    });
    return data.data.documents || [];
  },

  async submitDocument(formData) {
    const { data } = await api.post('/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.document;
  },

  async verifyDocument(id, payload) {
    const { data } = await api.patch(`/documents/${id}/verify`, payload);
    return data.data.document;
  },

  fetchDocumentBlob(docId) {
    return fetchAuthorizedBlob(`/documents/${docId}/file`);
  },

  // Cash & Goods (Module 4)
  async listCashInspections(params = {}) {
    const { data } = await api.get('/cash-goods/cash', { params: cleanParams(params) });
    return data.data.cashInspections || [];
  },

  async createCashInspection(payload) {
    const { data } = await api.post('/cash-goods/cash', payload);
    return data.data.cashInspection;
  },

  async listGoodsInspections(params = {}) {
    const { data } = await api.get('/cash-goods/goods', { params: cleanParams(params) });
    return data.data.goodsInspections || [];
  },

  async createGoodsInspection(payload) {
    const { data } = await api.post('/cash-goods/goods', payload);
    return data.data.goodsInspection;
  },

  // Evidence (Module 5)
  async listEvidence(params = {}) {
    const { data } = await api.get('/evidence', { params: cleanParams(params) });
    return data.data.evidence || [];
  },

  async uploadGoodsPhoto({
    file,
    inspectionId,
    checkPostId,
    violationId,
    incidentId,
    latitude,
    longitude,
    captureTimestamp,
    description,
  }) {
    const fd = new FormData();
    fd.append('file', file);
    if (inspectionId) fd.append('inspectionId', inspectionId);
    if (checkPostId) fd.append('checkPostId', checkPostId);
    if (violationId) fd.append('violationId', violationId);
    if (incidentId) fd.append('incidentId', incidentId);
    if (latitude !== undefined && latitude !== null && latitude !== '') {
      fd.append('latitude', String(latitude));
    }
    if (longitude !== undefined && longitude !== null && longitude !== '') {
      fd.append('longitude', String(longitude));
    }
    if (captureTimestamp) fd.append('captureTimestamp', captureTimestamp);
    if (description) fd.append('description', description);
    const { data } = await api.post('/evidence', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data.evidence;
  },

  fetchEvidenceBlob(evidenceId) {
    return fetchAuthorizedBlob(`/evidence/${evidenceId}/file`);
  },

  // Violations & Incidents (Module 6)
  async listViolations(params = {}) {
    const { data } = await api.get('/violations', { params: cleanParams(params) });
    return data.data.violations || [];
  },

  async createViolation(payload) {
    const { data } = await api.post('/violations', payload);
    return data.data.violation;
  },

  async updateViolation(id, payload) {
    const { data } = await api.patch(`/violations/${id}`, payload);
    return data.data.violation;
  },

  async listIncidents(params = {}) {
    const { data } = await api.get('/incidents', { params: cleanParams(params) });
    return data.data.incidents || [];
  },

  async createIncident(payload) {
    const { data } = await api.post('/incidents', payload);
    return data.data.incident;
  },

  async updateIncidentStatus(id, payload) {
    const { data } = await api.patch(`/incidents/${id}/status`, payload);
    return data.data.incident;
  },

  async assignIncident(id, payload) {
    const { data } = await api.patch(`/incidents/${id}/assign`, payload);
    return data.data.incident;
  },

  async linkIncidentEvidence(id, evidenceIds) {
    const { data } = await api.post(`/incidents/${id}/evidence`, { evidenceIds });
    return data.data;
  },

  // Monitoring & Coordination (Module 7)
  async getMonitoring(limit = 20) {
    const { data } = await api.get('/dashboard/monitoring', { params: { limit } });
    return data.data;
  },

  async listUsers(params = {}) {
    const { data } = await api.get('/users', { params: cleanParams(params) });
    return data.data.users || [];
  },

  async listNotifications(params = {}) {
    const { data } = await api.get('/notifications', { params: cleanParams(params) });
    return data.data;
  },

  async createNotification(payload) {
    const { data } = await api.post('/notifications', payload);
    return data.data.notification;
  },

  // Dashboard & Reports (Module 8)
  async getDashboardSummary() {
    const { data } = await api.get('/dashboard/summary');
    return data.data;
  },

  async getReport(reportType, params = {}) {
    const { data } = await api.get(`/reports/${reportType}`, {
      params: cleanParams(params),
    });
    return data.data;
  },

  async exportReportCsv(reportType, params = {}) {
    const response = await api.get(`/reports/${reportType}`, {
      params: cleanParams({ ...params, format: 'csv' }),
      responseType: 'blob',
    });
    return response.data;
  },
};
