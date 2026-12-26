import api from './api';

export const fetchPackageById = async (packageId, config = {}) => {
  const res = await api.get(`/packages/${encodeURIComponent(packageId)}`, config);
  return res.data;
};

export const fetchPackageAiDetails = async (packageId, config = {}) => {
  const res = await api.get(`/packages/${encodeURIComponent(packageId)}/ai-details`, config);
  return res.data;
};

export const requestPreviewQuote = async (packageId, payload, config = {}) => {
  const res = await api.post(`/packages/${encodeURIComponent(packageId)}/preview-quote`, payload, config);
  return res.data;
};

export const requestPackageQuote = async (packageId, payload) => {
  const res = await api.post(`/packages/${encodeURIComponent(packageId)}/quote`, payload);
  return res.data?.data;
};

export const fetchSavedPackageCustomization = async (packageId) => {
  const res = await api.get(`/packages/${encodeURIComponent(packageId)}/customization`);
  return res.data?.data;
};

export const persistPackageCustomization = async (packageId, payload) => {
  const res = await api.put(`/packages/${encodeURIComponent(packageId)}/customization`, payload);
  return res.data?.data;
};

export const createServerBookingDraft = async (payload) => {
  const res = await api.post('/packages/booking-drafts/create', payload);
  return res.data?.data;
};

export const fetchServerBookingDraft = async (draftId) => {
  const res = await api.get(`/packages/booking-drafts/${encodeURIComponent(draftId)}`);
  return res.data?.data;
};
