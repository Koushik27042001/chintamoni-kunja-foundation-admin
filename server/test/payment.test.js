const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Donation = require('../src/models/Donation');
const Member = require('../src/models/Member');

const payment = { id: 'pay_test', order_id: 'order_test', amount: 50000, currency: 'INR' };
const sdk = require.resolve('razorpay');
require(sdk);
const original = require.cache[sdk].exports;
require.cache[sdk].exports = class {
  payments = { fetch: async () => payment };
  orders = { fetchPayments: async () => ({ items: [payment] }) };
};
const controller = require('../src/controllers/paymentController');
require.cache[sdk].exports = original;

const sign = (body) => crypto.createHmac('sha256', 'fixture').update(body).digest('hex');
function response() {
  return { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
}

test('QR checkout waits for matching capture and credits the member once', async (t) => {
  process.env.RAZORPAY_KEY_ID = 'rzp_test_fixture';
  process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET = 'fixture';
  const donation = { _id: '1', status: 'Pending', razorpayOrderId: 'order_test',
    mobile: '0000000000', amount: 500, currency: 'INR' };
  t.mock.method(Donation, 'findOne', async () => donation);
  t.mock.method(Donation, 'findById', async () => donation);
  const update = async (filter, change) => filter.status.$in.includes(donation.status)
    ? Object.assign(donation, change.$set) : null;
  t.mock.method(Donation, 'findOneAndUpdate', update);
  t.mock.method(Donation, 'updateOne', update);
  const credit = t.mock.method(Member, 'updateOne', async () => {});
  const res = response();
  async function webhook(event) {
    const body = { event, payload: { payment: { entity: payment } } };
    const rawBody = Buffer.from(JSON.stringify(body));
    await controller.handleWebhook({ body, rawBody, headers: {
      'x-razorpay-signature': sign(rawBody),
    } }, res);
    assert.equal(res.code, 200);
  }
  const poll = () => controller.getPaymentStatus({ body: { orderId: 'order_test' } }, res);
  payment.status = 'authorized';
  await controller.verifyPayment({ body: { razorpay_order_id: 'order_test',
    razorpay_payment_id: 'pay_test', razorpay_signature: sign('order_test|pay_test') } }, res);
  assert.equal(res.code, 202);
  assert.equal(donation.status, 'Pending');
  payment.status = 'failed';
  await webhook('payment.failed');
  assert.equal(donation.status, 'Failed');
  payment.status = 'captured';
  payment.amount = 1;
  await poll();
  assert.equal(res.data.status, 'Failed');
  payment.amount = 50000;
  await poll();
  assert.equal(res.data.status, 'Completed');
  assert.equal(res.data.donation.transactionId, 'pay_test');
  await webhook('order.paid');
  await webhook('payment.captured');
  await webhook('payment.failed');
  assert.equal(donation.status, 'Completed');
  assert.equal(credit.mock.callCount(), 1);
  donation.status = 'Refunded';
  await webhook('payment.captured');
  await poll();
  assert.equal(res.data.status, 'Refunded');
});
