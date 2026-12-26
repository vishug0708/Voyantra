import api from './api';

export const fetchCheckoutConfig = async (config = {}) => {
  const res = await api.get('/packages/checkout-config', config);
  return res.data?.data;
};

export const downloadPackageItineraryPdf = async (packageId, payload) => {
  const res = await api.post(`/packages/${encodeURIComponent(packageId)}/itinerary-pdf`, payload, {
    responseType: 'blob',
  });
  return res.data;
};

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

export const saveCheckoutTravellers = async (draftId, travellers) => {
  const res = await api.put(`/bookings/drafts/${encodeURIComponent(draftId)}/travellers`, {
    travellers,
  });
  return res.data?.data;
};

export const uploadCheckoutDocument = async (draftId, formData, config = {}) => {
  const res = await api.post(
    `/bookings/drafts/${encodeURIComponent(draftId)}/documents`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      ...config,
    }
  );
  return res.data?.data;
};

export const removeCheckoutDocument = async (draftId, travellerIndex, side = 'front') => {
  const res = await api.delete(
    `/bookings/drafts/${encodeURIComponent(draftId)}/documents/${encodeURIComponent(travellerIndex)}/${encodeURIComponent(side)}`
  );
  return res.data?.data;
};

export const applyCheckoutCoupon = async (draftId, couponCode) => {
  const res = await api.post(`/bookings/drafts/${encodeURIComponent(draftId)}/coupon`, {
    couponCode,
  });
  return res.data?.data;
};

export const acceptCheckoutTerms = async (draftId, accepted, policyVersion = '2026-v1') => {
  const res = await api.post(`/bookings/drafts/${encodeURIComponent(draftId)}/terms`, {
    accepted,
    policyVersion,
  });
  return res.data?.data;
};

export const createRazorpayOrder = async (draftId) => {
  const res = await api.post(`/bookings/drafts/${encodeURIComponent(draftId)}/payment/order`);
  return res.data?.data;
};

export const verifyRazorpayPayment = async (draftId, payload) => {
  const res = await api.post(
    `/bookings/drafts/${encodeURIComponent(draftId)}/payment/verify`,
    payload
  );
  return res.data?.data;
};

export const getCheckoutPaymentStatus = async (draftId) => {
  const res = await api.get(`/bookings/drafts/${encodeURIComponent(draftId)}/payment/status`);
  return res.data?.data;
};

export const fetchAdminBookings = async (params = {}) => {
  const res = await api.get('/bookings/admin/summary', { params });
  return res.data?.data;
};

export const assignBookingGuide = async (bookingId, payload) => {
  const res = await api.post(
    `/bookings/admin/${encodeURIComponent(bookingId)}/assign-guide`,
    payload
  );
  return res.data?.data;
};

export const cancelAdminBooking = async (bookingId, reason) => {
  const res = await api.post(
    `/bookings/admin/${encodeURIComponent(bookingId)}/cancel`,
    { reason }
  );
  return res.data?.data;
};
