import crypto from 'crypto';
import Razorpay from 'razorpay';

const keyId = process.env.RAZORPAY_KEY_ID || '';
const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';

let razorpayInstance = null;

export const getRazorpayClient = () => {
  const activeKeyId = process.env.RAZORPAY_KEY_ID || keyId;
  const activeKeySecret = process.env.RAZORPAY_KEY_SECRET || keySecret;
  if (!activeKeyId || !activeKeySecret) {
    throw new Error('Razorpay credentials are not configured.');
  }
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: activeKeyId,
      key_secret: activeKeySecret,
    });
  }
  return razorpayInstance;
};

export const verifyPaymentSignature = ({ orderId, paymentId, signature }) => {
  const activeKeySecret = process.env.RAZORPAY_KEY_SECRET || keySecret;
  if (!activeKeySecret || !orderId || !paymentId || !signature) {
    return false;
  }
  const body = `${orderId}|${paymentId}`;
  const expected = crypto
    .createHmac('sha256', activeKeySecret)
    .update(body)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
};

export const verifyWebhookSignature = (rawBody, signature) => {
  const activeWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || webhookSecret;
  if (!activeWebhookSecret || !rawBody || !signature) {
    return false;
  }
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expected = crypto
    .createHmac('sha256', activeWebhookSecret)
    .update(payload)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
};

export default {
  getRazorpayClient,
  verifyPaymentSignature,
  verifyWebhookSignature,
};
