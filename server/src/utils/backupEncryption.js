const { createCipheriv, randomBytes } = require('node:crypto');

function readBackupKey() {
  const configuredKey = process.env.BACKUP_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(configuredKey)) {
    throw new Error('BACKUP_ENCRYPTION_KEY must be a 32-byte hex key.');
  }
  return Buffer.from(configuredKey, 'hex');
}

function encryptBackup(data, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return JSON.stringify({
    version: 1,
    algorithm: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  });
}

module.exports = { encryptBackup, readBackupKey };
