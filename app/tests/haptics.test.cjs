const { beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { useGameStore } = require('../.test-dist/store/useGameStore.js');
const {
  errorHaptic,
  lineCompleteHaptic,
  stampHaptic,
  tapHaptic,
} = require('../.test-dist/utils/haptics.js');

const mocks = globalThis.__BINGO_TEST_MOCKS__;

describe('app haptics', () => {
  beforeEach(() => {
    mocks.reset();
    useGameStore.setState({ hapticsEnabled: true });
  });

  it('triggers matching expo-haptics methods when enabled on native', () => {
    tapHaptic();
    stampHaptic();
    lineCompleteHaptic();
    errorHaptic();

    assert.deepEqual(mocks.hapticCalls, [
      { fn: 'impactAsync', arg: 'Light' },
      { fn: 'impactAsync', arg: 'Medium' },
      { fn: 'notificationAsync', arg: 'Success' },
      { fn: 'notificationAsync', arg: 'Error' },
    ]);
  });

  it('skips haptics when disabled or running on web', () => {
    useGameStore.setState({ hapticsEnabled: false });
    tapHaptic();
    stampHaptic();
    lineCompleteHaptic();
    errorHaptic();
    assert.equal(mocks.hapticCalls.length, 0);

    useGameStore.setState({ hapticsEnabled: true });
    mocks.platform.OS = 'web';
    tapHaptic();
    assert.equal(mocks.hapticCalls.length, 0);
  });
});
