const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  BOARD_THEMES,
  BOARD_THEME_IDS,
  BOARD_THEME_LIST,
  FREE_BOARD_THEME_IDS,
  getEffectiveBoardTheme,
  isBoardThemeUnlocked,
  sanitizeBoardThemeId,
} = require('../.test-dist/theme/boardThemes.js');

describe('boardThemes', () => {
  it('defines 10 themes with the first two free and complete palettes', () => {
    assert.equal(BOARD_THEME_IDS.length, 10);
    assert.deepEqual(FREE_BOARD_THEME_IDS, ['classic_arcade', 'neon_arcade']);
    assert.equal(BOARD_THEME_LIST.length, 10);
    for (const theme of BOARD_THEME_LIST) {
      assert.ok(theme.name && theme.tagline && theme.unlockHint);
      assert.ok(theme.stampStyle === 'cross' || theme.stampStyle === 'dab');
      assert.equal(theme.previewSwatches.length, 3);
      for (const letter of ['B', 'I', 'N', 'G', 'O']) {
        assert.ok(theme.headerPalette[letter].bg);
      }
    }
    assert.equal(BOARD_THEMES.paper_dabber.stampStyle, 'dab');
    assert.equal(BOARD_THEMES.retro_casino.stampStyle, 'dab');
    assert.equal(BOARD_THEMES.inferno_clutch.stampStyle, 'dab');
    assert.equal(BOARD_THEMES.marble_royal.stampStyle, 'dab');
  });

  it('sanitizes invalid theme IDs back to classic_arcade', () => {
    assert.equal(sanitizeBoardThemeId('neon_arcade'), 'neon_arcade');
    assert.equal(sanitizeBoardThemeId('bot_matrix'), 'bot_matrix');
    assert.equal(sanitizeBoardThemeId('unknown'), 'classic_arcade');
    assert.equal(sanitizeBoardThemeId(null), 'classic_arcade');
  });

  it('enforces achievement and database unlocks plus guest restrictions', () => {
    assert.equal(isBoardThemeUnlocked('classic_arcade', [], true), true);
    assert.equal(isBoardThemeUnlocked('neon_arcade', [], true), true);

    assert.equal(isBoardThemeUnlocked('paper_dabber', ['first_win'], true, ['paper_dabber']), false);
    assert.equal(isBoardThemeUnlocked('paper_dabber', [], false, ['classic_arcade', 'neon_arcade']), false);
    assert.equal(isBoardThemeUnlocked('paper_dabber', ['first_win'], false), true);
    assert.equal(isBoardThemeUnlocked('cyber_gold', [], false, ['cyber_gold']), true);
    assert.equal(isBoardThemeUnlocked('bot_matrix', ['bot_slayer'], false), true);
  });

  it('falls back to classic_arcade when a selected theme is locked', () => {
    assert.equal(getEffectiveBoardTheme('retro_casino', [], false).id, 'classic_arcade');
    assert.equal(getEffectiveBoardTheme('retro_casino', ['streak_3'], false).id, 'retro_casino');
    assert.equal(getEffectiveBoardTheme('marble_royal', [], false, ['marble_royal']).id, 'marble_royal');
    assert.equal(getEffectiveBoardTheme('neon_arcade', [], true).id, 'neon_arcade');
  });
});
