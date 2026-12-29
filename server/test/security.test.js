const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { test } = require('node:test');
const { createDecipheriv, randomBytes } = require('node:crypto');
const { encryptBackup } = require('../src/utils/backupEncryption');

test('the API guards both route prefixes before accessing the database', async (t) => {
  const secret = randomBytes(32).toString('hex');
  const webhookSecret = randomBytes(32).toString('hex');
  const script = `
    const { Server } = require('node:net');
    const originalListen = Server.prototype.listen;
    Server.prototype.listen = function (...args) {
      this.once('listening', () => console.log('TEST_PORT=' + this.address().port));
      return originalListen.call(this, ...args);
    };
    const User = require('./src/models/User');
    User.findById = (id) => ({ select: async () => ({ id, role: id }) });
    require('./src/index');
  `;
  const child = spawn(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'production', PORT: '0', CLIENT_URL: 'https://example.test',
      MONGODB_URI: '', MONGO_URI: '', JWT_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: webhookSecret },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
  });

  const port = await new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = /TEST_PORT=(\d+)/.exec(output);
      if (match) resolve(match[1]);
    });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error('API exited before listening (' + code + ')')));
  });

  const request = (route, options = {}) => fetch('http://127.0.0.1:' + port + route, {
    ...options,
    headers: { 'X-Forwarded-Proto': 'https', ...options.headers },
  });
  const jwt = require('jsonwebtoken');
  const auth = (role) => ({ Authorization: 'Bearer ' + jwt.sign({ id: role }, secret) });

  for (const prefix of ['', '/api']) {
    for (const route of ['items', 'members', 'donations', 'agents', 'events', 'blogs', 'gallery',
      'devotees', 'batches', 'dispatch', 'returns', 'books/confirm-issue', 'settlements/confirm',
      'ai/execute-action', 'payment/create-order', 'payment/verify', 'auth/init']) {
      assert.equal((await request(prefix + '/' + route, { method: 'POST' })).status, 401, route);
    }
    assert.equal((await request(prefix + '/contact', { method: 'POST' })).status, 400);
    assert.equal((await request(prefix + '/contact/example', { method: 'PATCH' })).status, 401);
    for (const route of ['members', 'donations', 'agents', 'contact', 'backup/download']) {
      assert.equal((await request(prefix + '/' + route)).status, 401, route);
    }
    assert.equal((await request(prefix + '/members', {
      method: 'POST', headers: auth('operator'),
    })).status, 403);
    assert.equal((await request(prefix + '/auth/init', {
      method: 'POST', headers: auth('admin'),
    })).status, 404);
    assert.equal((await request(prefix + '/payment/config')).status, 200);

    const body = '{ "event": "test" }';
    const headers = { 'Content-Type': 'application/json' };
    assert.equal((await request(prefix + '/payment/webhook', { method: 'POST', headers, body })).status, 401);
    const signature = require('node:crypto').createHmac('sha256', webhookSecret).update(body).digest('hex');
    assert.equal((await request(prefix + '/payment/webhook', {
      method: 'POST', headers: { ...headers, 'X-Razorpay-Signature': signature }, body,
    })).status, 200);
  }

  const adminResult = await request('/api/members', { method: 'POST', headers: {
    ...auth('admin'), 'Content-Type': 'application/json',
  }, body: '{}' });
  assert.equal(adminResult.status, 400);
  assert.equal(adminResult.headers.get('cache-control'), 'no-store');
  assert.equal((await request('/api/members', {
    headers: { 'X-Forwarded-Proto': 'http' },
  })).status, 403);
  const cors = await request('/api/payment/config', { headers: { Origin: 'https://unapproved.test' } });
  assert.equal(cors.headers.get('access-control-allow-origin'), null);
});

test('new backups use authenticated encryption with a fresh IV', () => {
  const data = { donorName: 'Sensitive name' };
  const key = randomBytes(32);
  const first = encryptBackup(data, key);
  const second = encryptBackup(data, key);
  assert.ok(!first.includes(data.donorName));
  const { iv, tag, ciphertext } = JSON.parse(first);
  assert.notEqual(iv, JSON.parse(second).iv);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  const restored = Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]);
  assert.deepEqual(JSON.parse(restored), data);
});
