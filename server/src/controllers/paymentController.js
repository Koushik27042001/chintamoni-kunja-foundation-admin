const crypto = require('crypto');
const Razorpay = require('razorpay');
const Donation = require('../models/Donation');
const Member = require('../models/Member');
const { numberToWords } = require('../utils/numberToWords');

function createReceiptNumber() {
  return `CKF-ONL-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function matchesCapture(donation, payment) {
  return payment?.status === 'captured' && Boolean(payment.id) &&
    payment.order_id === donation.razorpayOrderId &&
    payment.amount === Math.round(donation.amount * 100) &&
    payment.currency === donation.currency;
}

async function completeDonation(donation, paymentId, signature) {
  const updates = {
    status: 'Completed',
    settlementStatus: 'Settled',
    razorpayPaymentId: paymentId,
    transactionId: paymentId,
    date: new Date(),
  };
  if (signature) updates.razorpaySignature = signature;

  const completedDonation = await Donation.findOneAndUpdate(
    { _id: donation._id, status: { $in: ['Pending', 'Failed'] } },
    { $set: updates },
    { new: true }
  );

  const cleanMobile = (donation.mobile || '').trim();
  if (completedDonation && cleanMobile.length >= 10) {
    try {
      await Member.updateOne(
        { $or: [{ mobile1: cleanMobile }, { mobile2: cleanMobile }] },
        { $inc: { totalDonations: donation.amount } }
      );
    } catch (err) {
      console.error('⚠️ [Member donation update skipped]:', err.message);
    }
  }

  return completedDonation || Donation.findById(donation._id);
}

/**
 * Safely read and trim Razorpay credentials from environment
 */
function getRazorpayCredentials() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const mode = keyId.startsWith('rzp_live_')
    ? 'live'
    : keyId.startsWith('rzp_test_')
    ? 'test'
    : 'unconfigured';

  return { keyId, keySecret, webhookSecret, mode };
}

/**
 * Timing-safe hex HMAC SHA-256 signature verification
 */
function verifyHmacSignature(payloadString, signature, secret) {
  if (!payloadString || !signature || !secret) return false;
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(payloadString)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'utf-8');
  const actualBuf = Buffer.from(String(signature).trim(), 'utf-8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Lazily initialize Razorpay client
 */
function getRazorpayClient() {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) return null;

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

/**
 * @desc    Get public Razorpay configuration (Key ID, mode & status)
 * @route   GET /api/payment/config
 * @access  Public
 */
const getPaymentConfig = async (req, res) => {
  try {
    const { keyId, keySecret, mode } = getRazorpayCredentials();
    const isConfigured = Boolean(keyId && keySecret);

    res.status(200).json({
      success: true,
      enabled: isConfigured,
      mode,
      keyId,
      currency: 'INR',
      organization: 'Sri Sri Chintamoni Kunja Foundation',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve payment configuration.',
      error: error.message,
    });
  }
};

/**
 * @desc    Create a secure Razorpay order on the backend
 * @route   POST /api/payment/create-order
 * @access  Public
 */
const createOrder = async (req, res) => {
  try {
    const razorpay = getRazorpayClient();
    const { keyId, mode } = getRazorpayCredentials();

    if (!razorpay) {
      return res.status(503).json({
        success: false,
        message:
          'Razorpay payment gateway is not configured on the server. Please ensure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set in the backend environment.',
      });
    }

    const { amount, currency = 'INR', donorName, email, mobile, purpose, pan } = req.body;

    // Strict validation of amount
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || isNaN(parsedAmount) || parsedAmount < 1) {
      return res.status(400).json({
        success: false,
        message: 'Invalid donation amount. Minimum donation is ₹1 INR.',
      });
    }

    if (!donorName || donorName.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Donor name is required to create a donation order.',
      });
    }

    // Razorpay requires amount in paise (1 INR = 100 paise)
    const amountInPaise = Math.round(parsedAmount * 100);
    const receiptTag = `rcpt_${Date.now().toString().slice(-8)}`;

    const options = {
      amount: amountInPaise,
      currency: String(currency).toUpperCase(),
      receipt: receiptTag,
      notes: {
        donorName: (donorName || '').trim().slice(0, 40),
        email: (email || '').trim().slice(0, 40),
        mobile: (mobile || '').trim().slice(0, 15),
        purpose: (purpose || 'NGO Fund').slice(0, 40),
        pan: (pan || '').trim().slice(0, 10),
      },
    };

    const order = await razorpay.orders.create(options);
    const amountRupees = order.amount / 100;
    await Donation.create({
      receiptNo: createReceiptNumber(),
      donorName: donorName.trim(),
      mobile: (mobile || '').trim(),
      email: (email || '').trim(),
      address: (req.body.address || '').trim(),
      pan: (pan || '').trim().toUpperCase(),
      amount: amountRupees,
      amountInWords: numberToWords(amountRupees),
      currency: order.currency,
      channel: 'Online Donation',
      paymentMode: 'Razorpay',
      purpose: purpose || 'NGO Fund',
      status: 'Pending',
      settlementStatus: 'Settled',
      collectedBy: 'Razorpay Gateway (Online)',
      razorpayOrderId: order.id,
      taxExempt80G: true,
      notes: `Awaiting Razorpay payment. Order ID: ${order.id}`,
    });

    res.status(200).json({
      success: true,
      mode,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
      },
      keyId,
    });
  } catch (error) {
    console.error('❌ [Razorpay createOrder Error]:', error);
    res.status(500).json({
      success: false,
      message: error.error?.description || error.message || 'Failed to create payment order.',
    });
  }
};

/**
 * @desc    Verify Razorpay payment signature & issue official 80G receipt
 * @route   POST /api/payment/verify
 * @access  Public
 */
const verifyPayment = async (req, res) => {
  try {
    const { keySecret } = getRazorpayCredentials();
    if (!keySecret) {
      return res.status(503).json({
        success: false,
        message: 'Razorpay secret key not configured on the server.',
      });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: 'Missing required payment verification parameters (order_id, payment_id, signature).',
      });
    }

    // Cryptographic HMAC SHA-256 verification (length-safe timingSafeEqual)
    const signatureValid = verifyHmacSignature(
      `${razorpay_order_id}|${razorpay_payment_id}`,
      razorpay_signature,
      keySecret
    );

    if (!signatureValid) {
      return res.status(400).json({
        success: false,
        message: 'Payment verification failed: Invalid transaction signature.',
      });
    }

    // Only confirm an order created and stored by this server.
    const donation = await Donation.findOne({ razorpayOrderId: razorpay_order_id });
    if (!donation) {
      return res.status(404).json({ success: false, message: 'Payment order was not found.' });
    }
    if (donation.status === 'Completed' || donation.status === 'Refunded') {
      return res.json({ success: donation.status === 'Completed', status: donation.status, donation });
    }

    // Checkout signs the callback before capture may have finished.
    const payment = await getRazorpayClient().payments.fetch(razorpay_payment_id);
    if (payment.id !== razorpay_payment_id || !matchesCapture(donation, payment)) {
      return res.status(202).json({ success: false, status: 'Pending' });
    }

    const completedDonation = await completeDonation(
      donation,
      razorpay_payment_id,
      razorpay_signature
    );

    return res.status(200).json({
      success: completedDonation.status === 'Completed',
      status: completedDonation.status,
      message: 'Payment successfully verified! Your official receipt has been issued.',
      donation: completedDonation,
    });
  } catch (error) {
    console.error('❌ [Razorpay verifyPayment Error]:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify payment and record donation.',
      error: error.message,
    });
  }
};

/**
 * @desc    Reconcile a payment after checkout closes (including UPI QR payments)
 * @route   POST /api/payment/status
 */
const getPaymentStatus = async (req, res) => {
  try {
    const { orderId } = req.body;
    if (typeof orderId !== 'string' || !orderId.trim()) {
      return res.status(400).json({ success: false, message: 'A Razorpay order ID is required.' });
    }

    let donation = await Donation.findOne({ razorpayOrderId: orderId.trim() });
    if (!donation) {
      return res.status(404).json({ success: false, message: 'Payment order was not found.' });
    }

    if (['Pending', 'Failed'].includes(donation.status)) {
      const razorpay = getRazorpayClient();
      if (!razorpay) {
        return res.status(503).json({
          success: false,
          message: 'Payment status cannot be checked right now.',
        });
      }

      const paymentList = await razorpay.orders.fetchPayments(orderId.trim());
      const capturedPayment = (paymentList.items || []).find(
        (payment) => matchesCapture(donation, payment)
      );

      if (capturedPayment) {
        donation = await completeDonation(donation, capturedPayment.id);
      }
    }

    donation = await Donation.findById(donation._id);
    return res.status(200).json({
      success: true,
      status: donation.status,
      donation,
    });
  } catch (error) {
    console.error('❌ [Razorpay getPaymentStatus Error]:', error);
    return res.status(502).json({
      success: false,
      message: 'Unable to check payment status. Please retry shortly.',
    });
  }
};

/**
 * @desc    Webhook handler for asynchronous Razorpay events (Payment captured, failed)
 * @route   POST /api/payment/webhook
 * @access  Public (Signature protected)
 */
const handleWebhook = async (req, res) => {
  try {
    const { webhookSecret } = getRazorpayCredentials();
    const signature = req.headers['x-razorpay-signature'];

    if (!verifyHmacSignature(req.rawBody, signature, webhookSecret)) {
      return res.status(401).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const event = req.body.event;
    const payload = req.body.payload;

    if (event === 'payment.captured' || event === 'order.paid') {
      const payment = payload?.payment?.entity;
      if (payment?.order_id) {
        const donation = await Donation.findOne({ razorpayOrderId: payment.order_id });
        if (donation && matchesCapture(donation, payment)) {
          await completeDonation(donation, payment.id);
        } else {
          console.error(`⚠️ [Razorpay webhook]: No matching donation for order ${payment.order_id}`);
        }
      }
    } else if (event === 'payment.failed') {
      const payment = payload?.payment?.entity;
      if (payment?.order_id) {
        await Donation.updateOne(
          { razorpayOrderId: payment.order_id, status: { $in: ['Pending', 'Failed'] } },
          { $set: { status: 'Failed' } }
        );
      }
    }

    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('❌ [Razorpay handleWebhook Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = {
  getPaymentConfig,
  createOrder,
  verifyPayment,
  getPaymentStatus,
  handleWebhook,
};
