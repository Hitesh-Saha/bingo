const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  RANK_TIERS,
  getNextRankProgress,
  getRankTierInfo,
} = require('../.test-dist/utils/ranks.js');

describe('ranks & ELO progression', () => {
  it('maps ratings across Bronze, Silver, Gold, Diamond, and Legend', () => {
    assert.deepEqual(RANK_TIERS, ['bronze', 'silver', 'gold', 'diamond', 'legend']);
    assert.equal(getRankTierInfo(0).tier, 'bronze');
    assert.equal(getRankTierInfo(999).tier, 'bronze');
    assert.equal(getRankTierInfo(1000).tier, 'silver');
    assert.equal(getRankTierInfo(1999).tier, 'silver');
    assert.equal(getRankTierInfo(2000).tier, 'gold');
    assert.equal(getRankTierInfo(3499).tier, 'gold');
    assert.equal(getRankTierInfo(3500).tier, 'diamond');
    assert.equal(getRankTierInfo(5499).tier, 'diamond');
    assert.equal(getRankTierInfo(5500).tier, 'legend');
  });

  it('computes progress and points needed to the next tier', () => {
    const midSilver = getNextRankProgress(1500);
    assert.equal(midSilver.current.tier, 'silver');
    assert.equal(midSilver.next.tier, 'gold');
    assert.equal(midSilver.pointsNeeded, 500);
    assert.equal(midSilver.progress, 0.5);

    const legend = getNextRankProgress(6000);
    assert.equal(legend.next, null);
    assert.equal(legend.progress, 1);
    assert.equal(legend.pointsNeeded, 0);
  });
});
