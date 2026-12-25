const { beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');

const mocks = globalThis.__BINGO_TEST_MOCKS__;
const ENV_PATH = require.resolve('../.test-dist/config/env.js');

function loadServerUrl() {
  delete require.cache[ENV_PATH];
  return require(ENV_PATH).SERVER_URL;
}

describe('app env SERVER_URL resolution', () => {
  beforeEach(() => {
    mocks.reset();
    delete process.env.EXPO_PUBLIC_SERVER_URL;
  });

  it('rewrites localhost env URL to Expo LAN host on native devices', () => {
    process.env.EXPO_PUBLIC_SERVER_URL = 'http://localhost:4000/';
    mocks.platform.OS = 'ios';
    mocks.expoConfig.hostUri = '192.168.1.42:8081';

    assert.equal(loadServerUrl(), 'http://192.168.1.42:4000');
  });

  it('rewrites loopback to 10.0.2.2 on Android emulator when no LAN hostUri', () => {
    process.env.EXPO_PUBLIC_SERVER_URL = 'http://127.0.0.1:4000';
    mocks.platform.OS = 'android';
    mocks.expoConfig.hostUri = undefined;

    assert.equal(loadServerUrl(), 'http://10.0.2.2:4000');
  });

  it('preserves explicit production URL unchanged', () => {
    process.env.EXPO_PUBLIC_SERVER_URL = 'https://bingo.example.com///';
    mocks.platform.OS = 'ios';
    mocks.expoConfig.hostUri = '192.168.1.42:8081';

    assert.equal(loadServerUrl(), 'https://bingo.example.com');
  });

  it('derives LAN URL from hostUri when env var is unset', () => {
    mocks.platform.OS = 'ios';
    mocks.expoConfig.hostUri = '10.0.0.15:8081';
    assert.equal(loadServerUrl(), 'http://10.0.0.15:4000');
  });

  it('falls back to localhost on web when window is unavailable', () => {
    mocks.platform.OS = 'web';
    assert.equal(loadServerUrl(), 'http://localhost:4000');
  });
});
