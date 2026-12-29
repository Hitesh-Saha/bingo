import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_THEME_IDS,
  FREE_BOARD_THEME_IDS,
  MatchRecord,
  computeUnlockedThemesFromAchievements,
  isThemeUnlockedForPlayer,
  mergeUnlockedThemes,
  sanitizeBoardThemeId,
} from '@bingo/contracts';
import { InMemoryMatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';

function makeMatch(overrides: Partial<MatchRecord>): MatchRecord {
  const now = new Date().toISOString();
  return {
    id: overrides.id ?? 'm_theme_1',
    roomCode: 'AB23CD',
    gameMode: 'pvp',
    botDifficulty: null,
    turnDurationSeconds: 20,
    player1Id: 'p1',
    player1Name: 'Alice',
    player1AvatarColor: '#FF5A5F',
    player1IsBot: false,
    player1BingoCount: 5,
    player2Id: 'p2',
    player2Name: 'Bob',
    player2AvatarColor: '#3B82F6',
    player2IsBot: false,
    player2BingoCount: 2,
    winnerId: 'p1',
    winnerName: 'Alice',
    resultType: 'win',
    simultaneousBingo: false,
    totalMoves: 12,
    calledNumbers: [1, 2, 3, 4, 5],
    player1Board: null,
    player2Board: null,
    startedAt: now,
    endedAt: now,
    durationSeconds: 35,
    ...overrides,
  };
}

describe('server board themes & milestone unlocks', () => {
  it('defines 10 themes with the first two free', () => {
    assert.equal(BOARD_THEME_IDS.length, 10);
    assert.deepEqual(FREE_BOARD_THEME_IDS, ['classic_arcade', 'neon_arcade']);
    assert.equal(sanitizeBoardThemeId('retro_casino'), 'retro_casino');
    assert.equal(sanitizeBoardThemeId('bogus'), 'classic_arcade');
  });

  it('maps achievements to unlocked themes and merges safely', () => {
    const unlocked = computeUnlockedThemesFromAchievements([
      'first_win',
      'streak_3',
      'bot_slayer',
    ]);
    assert.ok(unlocked.includes('classic_arcade'));
    assert.ok(unlocked.includes('neon_arcade'));
    assert.ok(unlocked.includes('paper_dabber'));
    assert.ok(unlocked.includes('retro_casino'));
    assert.ok(unlocked.includes('bot_matrix'));
    assert.equal(unlocked.includes('cyber_gold'), false);

    assert.equal(isThemeUnlockedForPlayer('classic_arcade', []), true);
    assert.equal(isThemeUnlockedForPlayer('neon_arcade', []), true);
    assert.equal(isThemeUnlockedForPlayer('cyber_gold', unlocked), false);

    const merged = mergeUnlockedThemes(['invalid', 'cyber_gold'], ['paper_dabber']);
    assert.ok(merged.includes('classic_arcade'));
    assert.ok(merged.includes('neon_arcade'));
    assert.ok(merged.includes('cyber_gold'));
    assert.ok(merged.includes('paper_dabber'));
  });

  it('auto-unlocks milestone themes on match save and enforces lock on selection', async () => {
    const repo = new InMemoryMatchRepository();
    const service = new MatchService(repo);

    // Brand new player only has the 2 free themes
    const fresh = await service.getPlayerThemeProfile('p_new');
    assert.deepEqual(fresh.unlockedBoardThemes, ['classic_arcade', 'neon_arcade']);
    assert.equal(fresh.selectedBoardTheme, 'classic_arcade');

    // Selecting locked theme is rejected
    const lockedRes = await service.selectPlayerBoardTheme('p_new', 'paper_dabber');
    assert.equal(lockedRes.ok, false);
    if (!lockedRes.ok) {
      assert.equal(lockedRes.code, 'THEME_LOCKED');
    }

    // Selecting free theme succeeds and persists
    const freeRes = await service.selectPlayerBoardTheme('p_new', 'neon_arcade');
    assert.ok(freeRes.ok && freeRes.profile.selectedBoardTheme === 'neon_arcade');

    // Winning against Hard bot in 35s with simultaneous BINGO unlocks 4 milestone themes at once
    await service.recordMatch(
      makeMatch({
        id: 'm_big',
        player1Id: 'p_new',
        winnerId: 'p_new',
        gameMode: 'bot',
        botDifficulty: 'hard',
        simultaneousBingo: true,
        durationSeconds: 35,
      })
    );

    const afterWin = await service.getPlayerThemeProfile('p_new');
    assert.equal(afterWin.selectedBoardTheme, 'neon_arcade');
    assert.ok(afterWin.unlockedBoardThemes.includes('paper_dabber'));
    assert.ok(afterWin.unlockedBoardThemes.includes('ocean_glass'));
    assert.ok(afterWin.unlockedBoardThemes.includes('inferno_clutch'));
    assert.ok(afterWin.unlockedBoardThemes.includes('bot_matrix'));

    const equipUnlocked = await service.selectPlayerBoardTheme('p_new', 'bot_matrix');
    assert.ok(equipUnlocked.ok && equipUnlocked.profile.selectedBoardTheme === 'bot_matrix');
  });
});
