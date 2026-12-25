const { beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { useGameStore } = require('../.test-dist/store/useGameStore.js');
const { playSound } = require('../.test-dist/utils/sounds.js');

const mocks = globalThis.__BINGO_TEST_MOCKS__;

describe('app sounds', () => {
  beforeEach(() => {
    mocks.reset();
    useGameStore.setState({ muted: false });
  });

  it('does not create or play audio players when muted', () => {
    useGameStore.setState({ muted: true });
    playSound('tap');
    playSound('win');
    assert.equal(mocks.audioPlayers.length, 0);
  });

  it('creates audio players with expected volumes and triggers seek + play', async () => {
    playSound('tick');
    playSound('tap');
    playSound('win');
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(mocks.audioPlayers.length, 3);
    assert.equal(mocks.audioPlayers[0].volume, 0.45);
    assert.equal(mocks.audioPlayers[1].volume, 0.6);
    assert.equal(mocks.audioPlayers[2].volume, 0.85);
    for (const player of mocks.audioPlayers) {
      assert.equal(player.seeks, 1);
      assert.equal(player.played, 1);
    }
  });
});
