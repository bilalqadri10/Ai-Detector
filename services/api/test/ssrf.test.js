import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPublicAddress, safeFetch } from '../src/lib/ssrf.js';

describe('safeFetch', () => {
  it('blocks literal private IPs, localhost names and non-http schemes', async () => {
    for (const url of ['http://127.0.0.1/x.png', 'http://[::1]/x.png', 'http://169.254.169.254/latest/meta-data', 'http://localhost/x.png', 'file:///etc/passwd']) {
      await assert.rejects(safeFetch(url, { maxBytes: 1024 }), (err) => err.status === 400, url);
    }
  });
});

describe('isPublicAddress', () => {
  it('rejects private, loopback, link-local and mapped addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '100.64.0.1']) {
      assert.equal(isPublicAddress(ip), false, ip);
    }
  });
  it('accepts public addresses', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(isPublicAddress(ip), true, ip);
  });
});
