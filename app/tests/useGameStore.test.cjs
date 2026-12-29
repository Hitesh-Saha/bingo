const { beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { useGameStore } = require('../.test-dist/store/useGameStore.js');

const mocks = globalThis.__BINGO_TEST_MOCKS__;

function resetStore() {
  useGameStore.setState({
    hydrated: false,
    authChoiceMade: false,
    guestId: '',
    authUser: null,
    isGuest: true,
    playerId: '',
    playerName: '',
    avatarColor: '#FF5A5F',
    avatarIcon: 'initials',
    boardTheme: 'classic_arcade',
    unlockedBoardThemes: ['classic_arcade', 'neon_arcade'],
    unlockedAchievements: [],
    eloRating: 1000,
    peakEloRating: 1000,
    rankTier: 'bronze',
    onlinePlayerIds: [],
    pendingInvite: null,
    muted: false,
    hapticsEnabled: true,
    socketConnected: false,
    room: null,
    draftBoard: null,
    activeGame: null,
    pendingFinish: null,
    finishedGame: null,
    opponentDisconnected: false,
    opponentForfeitDeadlineAt: null,
    showCoinFlip: false,
    errorMessage: null,
    toast: null,
    lineBanner: null,
    autoPickedNotice: null,
    emotes: [],
    chatMessages: [],
    floatingChats: [],
    matchmakingActive: false,
    matchFound: null,
  });
}

describe('useGameStore', () => {
  beforeEach(() => {
    mocks.reset();
    resetStore();
  });

  it('hydrates a fresh guest profile with auto-assigned nickname and persists it', async () => {
    await useGameStore.getState().hydrateIdentity();
    const state = useGameStore.getState();

    assert.equal(state.hydrated, true);
    assert.equal(state.isGuest, true);
    assert.match(state.guestId, /^guest_/);
    assert.match(state.playerName, /^Player[A-Z0-9]{4}$/);
    assert.equal(state.avatarIcon, 'initials');
    assert.equal(state.muted, false);
    assert.equal(state.hapticsEnabled, true);
    assert.equal(mocks.storageMap.get('bingo:playerId'), state.guestId);
    assert.equal(mocks.storageMap.get('bingo:playerName'), state.playerName);
  });

  it('restores saved preferences and sanitizes invalid avatar icons', async () => {
    mocks.storageMap.set('bingo:playerId', 'guest_saved');
    mocks.storageMap.set('bingo:playerName', 'Ace');
    mocks.storageMap.set('bingo:avatarColor', '#10B981');
    mocks.storageMap.set('bingo:avatarIcon', 'not_valid_icon');
    mocks.storageMap.set('bingo:muted', 'true');
    mocks.storageMap.set('bingo:hapticsEnabled', 'false');
    mocks.storageMap.set('bingo:authChoiceMade', 'true');

    await useGameStore.getState().hydrateIdentity();
    const state = useGameStore.getState();

    assert.equal(state.playerId, 'guest_saved');
    assert.equal(state.playerName, 'Ace');
    assert.equal(state.avatarColor, '#10B981');
    assert.equal(state.avatarIcon, 'initials');
    assert.equal(state.muted, true);
    assert.equal(state.hapticsEnabled, false);
    assert.equal(state.authChoiceMade, true);
  });

  it('updates and persists player profile (name capped to 20 chars, color, icon)', async () => {
    await useGameStore.getState().setPlayerProfile('  SuperLongPlayerNameHere123  ', '#A855F7', 'crown');
    const state = useGameStore.getState();

    assert.equal(state.playerName, 'SuperLongPlayerNameH');
    assert.equal(state.avatarColor, '#A855F7');
    assert.equal(state.avatarIcon, 'crown');
    assert.equal(mocks.storageMap.get('bingo:avatarIcon'), 'crown');

    await useGameStore.getState().setBoardTheme('retro_casino');
    assert.equal(useGameStore.getState().boardTheme, 'retro_casino');
    assert.equal(mocks.storageMap.get('bingo:boardTheme'), 'retro_casino');

    useGameStore.getState().setUnlockedAchievements(['first_win', 'streak_3']);
    assert.deepEqual(useGameStore.getState().unlockedAchievements, ['first_win', 'streak_3']);

    await useGameStore.getState().applyThemeProfile({
      selectedBoardTheme: 'bot_matrix',
      unlockedBoardThemes: ['bot_matrix'],
      achievements: ['bot_slayer'],
    });
    assert.equal(useGameStore.getState().boardTheme, 'bot_matrix');
    assert.ok(useGameStore.getState().unlockedBoardThemes.includes('classic_arcade'));
    assert.ok(useGameStore.getState().unlockedBoardThemes.includes('neon_arcade'));
    assert.ok(useGameStore.getState().unlockedBoardThemes.includes('bot_matrix'));
  });

  it('handles auth user transitions, guest mode, sign out, mute, and haptics toggles', async () => {
    useGameStore.getState().setAuthUser({
      id: 'user_uuid',
      email: 'alice@example.com',
      displayName: 'Alice',
      avatarColor: '#3B82F6',
      avatarIcon: 'rocket',
    });
    let state = useGameStore.getState();
    assert.equal(state.isGuest, false);
    assert.equal(state.playerId, 'user_uuid');
    assert.equal(state.playerName, 'Alice');
    assert.equal(state.avatarIcon, 'rocket');

    await useGameStore.getState().signOutToWelcome();
    state = useGameStore.getState();
    assert.equal(state.isGuest, true);
    assert.equal(state.authChoiceMade, false);

    await useGameStore.getState().continueAsGuest();
    assert.equal(useGameStore.getState().authChoiceMade, true);
    assert.equal(
      mocks.storageMap.get('bingo:playerId'),
      useGameStore.getState().guestId
    );

    await useGameStore.getState().toggleMuted();
    await useGameStore.getState().toggleHaptics();
    assert.equal(useGameStore.getState().muted, true);
    assert.equal(useGameStore.getState().hapticsEnabled, false);
  });

  it('generates distinct guest IDs across fresh installs and web tabs', async () => {
    const ids = new Set();
    for (let i = 0; i < 20; i++) {
      mocks.reset();
      resetStore();
      await useGameStore.getState().hydrateIdentity();
      ids.add(useGameStore.getState().guestId);
    }
    assert.equal(ids.size, 20, 'Each fresh device install must receive a unique guest ID');

    // Web tabs use sessionStorage instead of shared AsyncStorage/localStorage
    const prevSession = globalThis.sessionStorage;
    const makeSession = () => {
      const m = new Map();
      return {
        getItem: (k) => (m.has(k) ? m.get(k) : null),
        setItem: (k, v) => m.set(k, String(v)),
        removeItem: (k) => m.delete(k),
      };
    };
    try {
      mocks.platform.OS = 'web';
      mocks.storageMap.set('bingo:playerId', 'guest_shared_local');
      mocks.storageMap.set('bingo:playerName', 'PlayerOLD1');

      globalThis.sessionStorage = makeSession();
      resetStore();
      await useGameStore.getState().hydrateIdentity();
      const tab1Id = useGameStore.getState().guestId;
      const tab1Name = useGameStore.getState().playerName;

      globalThis.sessionStorage = makeSession();
      resetStore();
      await useGameStore.getState().hydrateIdentity();
      const tab2Id = useGameStore.getState().guestId;
      const tab2Name = useGameStore.getState().playerName;

      assert.notEqual(tab1Id, tab2Id, 'Different web tabs must get distinct guest IDs');
      assert.notEqual(tab1Id, 'guest_shared_local');
      assert.notEqual(tab2Id, 'guest_shared_local');
      assert.notEqual(tab1Name, 'PlayerOLD1');
      assert.notEqual(tab2Name, 'PlayerOLD1');
    } finally {
      globalThis.sessionStorage = prevSession;
    }
  });

  it('clears chat messages on room change and handles disconnect state', () => {
    useGameStore.setState({ playerId: 'p1' });
    const makeRoom = (roomId, opponentConnected) => ({
      roomId,
      status: 'playing',
      hostId: 'p1',
      players: [
        { id: 'p1', name: 'A', avatarColor: '#fff', connected: true, isHost: true, isBot: false, boardReady: true },
        { id: 'p2', name: 'B', avatarColor: '#000', connected: opponentConnected, isHost: false, isBot: false, boardReady: true },
      ],
      turnDurationSeconds: 20,
      currentTurnPlayerId: 'p1',
      calledNumbers: [],
      lastNumber: null,
      lastCalledByPlayerId: null,
      startedAt: null,
      endedAt: null,
    });

    useGameStore.getState().setRoom(makeRoom('AB23CD', false));
    assert.equal(useGameStore.getState().opponentDisconnected, true);

    useGameStore.getState().pushChatMessage({
      id: 'c1',
      roomId: 'AB23CD',
      senderId: 'p1',
      senderName: 'A',
      senderColor: '#fff',
      chatId: 'ready',
      text: 'Ready?',
      sentAt: new Date().toISOString(),
    });
    assert.equal(useGameStore.getState().chatMessages.length, 1);

    // Switching to another room clears stale chat feed
    useGameStore.getState().setRoom(makeRoom('EF45GH', true));
    assert.equal(useGameStore.getState().chatMessages.length, 0);
    assert.equal(useGameStore.getState().floatingChats.length, 0);
    assert.equal(useGameStore.getState().opponentDisconnected, false);
  });

  it('handles toasts, line banners, emotes, chat caps, matchmaking, and resetSession', () => {
    useGameStore.getState().showToast({ message: 'Hello', variant: 'info' });
    const toastId = useGameStore.getState().toast.id;
    useGameStore.getState().dismissToast(toastId + 1);
    assert.ok(useGameStore.getState().toast); // mismatched id does not dismiss
    useGameStore.getState().dismissToast(toastId);
    assert.equal(useGameStore.getState().toast, null);

    useGameStore.getState().triggerLineBanner(1, 1);
    assert.equal(useGameStore.getState().lineBanner.title, 'LINE! +1');
    useGameStore.getState().triggerLineBanner(2, 3);
    assert.equal(useGameStore.getState().lineBanner.title, 'DOUBLE LINE! +2');
    useGameStore.getState().triggerLineBanner(3, 4);
    assert.equal(useGameStore.getState().lineBanner.title, 'TRIPLE LINE! +3');
    useGameStore.getState().triggerLineBanner(1, 5);
    assert.equal(useGameStore.getState().lineBanner.title, 'BINGO!');

    // Emotes capped at 8
    for (let i = 0; i < 12; i++) {
      useGameStore.getState().pushEmote({
        id: `e${i}`,
        roomId: 'AB23CD',
        senderId: 'p1',
        senderName: 'A',
        senderColor: '#fff',
        emoteId: 'fire',
        emoji: '🔥',
        label: 'Hot!',
        sentAt: new Date().toISOString(),
      });
    }
    assert.equal(useGameStore.getState().emotes.length, 8);
    useGameStore.getState().removeEmote('e11');
    assert.equal(useGameStore.getState().emotes.length, 7);

    // Chat feed capped at 20, floating capped at 6
    for (let i = 0; i < 25; i++) {
      useGameStore.getState().pushChatMessage({
        id: `c${i}`,
        roomId: 'AB23CD',
        senderId: 'p1',
        senderName: 'A',
        senderColor: '#fff',
        chatId: 'ready',
        text: 'Ready?',
        sentAt: new Date().toISOString(),
      });
    }
    assert.equal(useGameStore.getState().chatMessages.length, 20);
    assert.equal(useGameStore.getState().floatingChats.length, 6);
    useGameStore.getState().removeFloatingChat('c24');
    assert.equal(useGameStore.getState().floatingChats.length, 5);

    // Matchmaking matched clears searching flag
    useGameStore.getState().setMatchmakingActive(true);
    useGameStore.getState().setMatchFound({
      roomId: 'AB23CD',
      opponentName: 'Bob',
      opponentColor: '#3B82F6',
      startsAt: new Date().toISOString(),
      countdownSeconds: 5,
    });
    assert.equal(useGameStore.getState().matchmakingActive, false);
    assert.ok(useGameStore.getState().matchFound);

    useGameStore.getState().resetSession();
    const after = useGameStore.getState();
    assert.equal(after.matchFound, null);
    assert.equal(after.pendingFinish, null);
    assert.equal(after.chatMessages.length, 0);
    assert.equal(after.emotes.length, 0);
  });

  it('setPendingFinish updates the final board state and keeps activeGame visible before setFinishedGame', () => {
    const board = [
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25],
    ];
    useGameStore.setState({
      playerId: 'p1',
      activeGame: {
        roomId: 'AB23CD',
        status: 'playing',
        players: [
          { id: 'p1', name: 'Alice', avatarColor: '#FF5A5F', connected: true, isHost: true, isBot: false, boardReady: true },
          { id: 'p2', name: 'Bob', avatarColor: '#3B82F6', connected: true, isHost: false, isBot: false, boardReady: true },
        ],
        turnDurationSeconds: 20,
        turnDeadlineAt: new Date().toISOString(),
        autoPicked: false,
        currentTurnPlayerId: 'p1',
        firstTurnPlayerId: 'p1',
        calledNumbers: [1, 2, 3, 4],
        lastNumber: 4,
        lastCalledByPlayerId: 'p1',
        startedAt: new Date().toISOString(),
        myBoard: board,
        myCompletedLines: ['row-1', 'row-2', 'row-3', 'row-4'],
        myBingoCount: 4,
        myNewlyCompletedLines: [],
        totalMoves: 4,
      },
    });

    const finished = {
      matchId: 'match-final',
      roomId: 'AB23CD',
      winnerId: 'p1',
      winnerName: 'Alice',
      resultType: 'win',
      simultaneousBingo: false,
      totalMoves: 5,
      calledNumbers: [1, 2, 3, 4, 5],
      lastNumber: 5,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      durationSeconds: 30,
      players: [
        { id: 'p1', name: 'Alice', avatarColor: '#FF5A5F', connected: true, isHost: true, isBot: false, boardReady: true },
        { id: 'p2', name: 'Bob', avatarColor: '#3B82F6', connected: true, isHost: false, isBot: false, boardReady: true },
      ],
      revealedBoards: [
        {
          playerId: 'p1',
          playerName: 'Alice',
          avatarColor: '#FF5A5F',
          board,
          completedLines: ['row-0', 'row-1', 'row-2', 'row-3', 'row-4'],
          bingoCount: 5,
        },
        {
          playerId: 'p2',
          playerName: 'Bob',
          avatarColor: '#3B82F6',
          board,
          completedLines: ['row-1'],
          bingoCount: 1,
        },
      ],
    };

    useGameStore.getState().setPendingFinish(finished);
    const pendingState = useGameStore.getState();
    assert.ok(pendingState.activeGame, 'activeGame must stay mounted so final strike renders');
    assert.equal(pendingState.pendingFinish.matchId, 'match-final');
    assert.equal(pendingState.activeGame.lastNumber, 5);
    assert.equal(pendingState.activeGame.myBingoCount, 5);
    assert.deepEqual(pendingState.activeGame.myNewlyCompletedLines, ['row-0']);
    assert.equal(pendingState.finishedGame, null);

    useGameStore.getState().setFinishedGame(finished);
    const finalState = useGameStore.getState();
    assert.equal(finalState.pendingFinish, null);
    assert.equal(finalState.activeGame, null);
    assert.equal(finalState.finishedGame.matchId, 'match-final');
  });
});
