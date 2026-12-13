import { isPrivateHost } from '../src/utils/urlSafety.js';

const host = (url) => new URL(url).hostname;

describe('isPrivateHost', () => {
  it.each([
    'http://localhost',
    'http://app.localhost',
    'http://127.0.0.1',
    'http://10.0.0.5',
    'http://172.16.0.1',
    'http://172.31.255.255',
    'http://192.168.0.10',
    'http://169.254.169.254',
    'http://100.64.0.1',
    'http://0.0.0.0',
    'http://[::1]',
    'http://[fd00::1]',
    'http://[::ffff:127.0.0.1]',
    'http://metadata.google.internal',
    'http://2130706433', // decimal form of 127.0.0.1
    'http://0x7f000001', // hex form of 127.0.0.1
  ])('blocks %s', (url) => {
    expect(isPrivateHost(host(url))).toBe(true);
  });

  it.each([
    'https://example.com',
    'https://api.github.com',
    'http://8.8.8.8',
    'http://172.32.0.1', // just outside 172.16.0.0/12
    'http://[2606:4700::1111]',
  ])('allows %s', (url) => {
    expect(isPrivateHost(host(url))).toBe(false);
  });
});
