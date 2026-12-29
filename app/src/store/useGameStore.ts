import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  AVATAR_COLORS,
  AVATAR_ICONS,
  AvatarIconId,
  Board,
  BoardThemeId,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GamePersonalState,
  InviteReceivedPayload,
  QueueMatchedPayload,
  RankTier,
  RoomChatBroadcast,
  RoomState,
} from '@bingo/contracts';
import {
  FREE_BOARD_THEME_IDS,
  sanitizeBoardThemeId,
} from '@/theme/boardThemes';
import { DEFAULT_ELO_RATING, getRankTierInfo } from '@/utils/ranks';
import { create } from 'zustand';

const VALID_AVATAR_ICONS = new Set<string>(AVATAR_ICONS.map((i) => i.id));
function sanitizeAvatarIcon(val: unknown): AvatarIconId {
  return typeof val === 'string' && VALID_AVATAR_ICONS.has(val)
    ? (val as AvatarIconId)
    : 'initials';
}

const STORAGE_KEYS = {
  GUEST_ID: 'bingo:playerId',
  PLAYER_NAME: 'bingo:playerName',
  AVATAR_COLOR: 'bingo:avatarColor',
  AVATAR_ICON: 'bingo:avatarIcon',
  BOARD_THEME: 'bingo:boardTheme',
  MUTED: 'bingo:muted',
  HAPTICS_ENABLED: 'bingo:hapticsEnabled',
  AUTH_CHOICE_MADE: 'bingo:authChoiceMade',
} as const;

interface SimpleKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebSessionStorage(): SimpleKeyValueStorage | null {
  if (Platform.OS !== 'web') return null;
  const g = globalThis as { sessionStorage?: SimpleKeyValueStorage };
  try {
    return g.sessionStorage ?? null;
  } catch {
    return null;
  }
}

async function readGuestIdFromStorage(): Promise<string | null> {
  const session = getWebSessionStorage();
  if (session) {
    try {
      return session.getItem(STORAGE_KEYS.GUEST_ID);
    } catch {
      return null;
    }
  }
  return AsyncStorage.getItem(STORAGE_KEYS.GUEST_ID);
}

async function writeGuestIdToStorage(guestId: string): Promise<void> {
  const session = getWebSessionStorage();
  if (session) {
    try {
      session.setItem(STORAGE_KEYS.GUEST_ID, guestId);
      return;
    } catch {
      // Fall back to AsyncStorage if sessionStorage is unavailable
    }
  }
  await AsyncStorage.setItem(STORAGE_KEYS.GUEST_ID, guestId);
}

function readWebTabName(): string | null {
  const session = getWebSessionStorage();
  if (!session) return null;
  try {
    return session.getItem(STORAGE_KEYS.PLAYER_NAME);
  } catch {
    return null;
  }
}

function writeWebTabName(name: string): void {
  const session = getWebSessionStorage();
  if (!session) return;
  try {
    session.setItem(STORAGE_KEYS.PLAYER_NAME, name);
  } catch {
    // Non-fatal
  }
}

function generateGuestId(): string {
  const cryptoObj = (globalThis as {
    crypto?: {
      randomUUID?: () => string;
      getRandomValues?: (arr: Uint8Array) => Uint8Array;
    };
  }).crypto;

  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `guest_${cryptoObj.randomUUID()}`;
  }

  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    cryptoObj.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `guest_${Date.now().toString(36)}_${hex}`;
  }

  const rand = () => Math.random().toString(16).slice(2).padEnd(8, '0').slice(0, 8);
  return `guest_${Date.now().toString(36)}_${rand()}${rand()}`;
}

function generateGuestNickname(guestId: string): string {
  const hexSuffix = guestId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
  return `Player${hexSuffix || '0001'}`;
}

export type ToastVariant = 'error' | 'success' | 'info' | 'warning';

export interface AppToast {
  id: number;
  message: string;
  title?: string;
  variant: ToastVariant;
  autoDismissMs?: number;
}

export interface LineBanner {
  id: number;
  title: string;
  subtitle: string;
}

export interface AuthUserSummary {
  id: string;
  email: string;
  displayName?: string;
  avatarColor?: string;
  avatarIcon?: AvatarIconId;
  boardTheme?: BoardThemeId;
}

interface GameStoreState {
  hydrated: boolean;
  authChoiceMade: boolean;
  guestId: string;
  authUser: AuthUserSummary | null;
  isGuest: boolean;
  playerId: string;
  playerTag: string | null;
  playerName: string;
  avatarColor: string;
  avatarIcon: AvatarIconId;
  boardTheme: BoardThemeId;
  unlockedBoardThemes: BoardThemeId[];
  unlockedAchievements: string[];
  eloRating: number;
  peakEloRating: number;
  rankTier: RankTier;
  onlinePlayerIds: string[];
  socialVersion: number;
  pendingInvite: InviteReceivedPayload | null;
  muted: boolean;
  hapticsEnabled: boolean;

  socketConnected: boolean;
  room: RoomState | null;
  draftBoard: Board | null;
  activeGame: GamePersonalState | null;
  pendingFinish: GameFinishedPayload | null;
  finishedGame: GameFinishedPayload | null;
  opponentDisconnected: boolean;
  opponentForfeitDeadlineAt: string | null;
  showCoinFlip: boolean;

  errorMessage: string | null;
  toast: AppToast | null;
  lineBanner: LineBanner | null;
  autoPickedNotice: string | null;
  emotes: GameEmoteBroadcast[];
  chatMessages: RoomChatBroadcast[];
  floatingChats: RoomChatBroadcast[];
  matchmakingActive: boolean;
  matchFound: QueueMatchedPayload | null;

  hydrateIdentity: () => Promise<void>;
  setPlayerProfile: (
    name: string,
    avatarColor: string,
    avatarIcon?: AvatarIconId
  ) => Promise<void>;
  setBoardTheme: (themeId: BoardThemeId) => Promise<void>;
  setUnlockedBoardThemes: (themes: BoardThemeId[]) => void;
  setUnlockedAchievements: (achievements: string[]) => void;
  setRating: (eloRating: number, peakEloRating?: number) => void;
  setPlayerTag: (tag: string | null) => void;
  setPlayerOnline: (playerId: string, online: boolean) => void;
  bumpSocialVersion: () => void;
  setPendingInvite: (invite: InviteReceivedPayload | null) => void;
  applyThemeProfile: (profile: {
    selectedBoardTheme: BoardThemeId;
    unlockedBoardThemes: BoardThemeId[];
    achievements: string[];
  }) => Promise<void>;
  setAuthUser: (user: AuthUserSummary | null) => void;
  continueAsGuest: () => Promise<void>;
  signOutToWelcome: () => Promise<void>;
  toggleMuted: () => Promise<void>;
  toggleHaptics: () => Promise<void>;

  setSocketConnected: (connected: boolean) => void;
  setRoom: (room: RoomState | null) => void;
  setDraftBoard: (board: Board | null) => void;
  setActiveGame: (game: GamePersonalState | null, triggerCoinFlip?: boolean) => void;
  setPendingFinish: (payload: GameFinishedPayload | null) => void;
  setFinishedGame: (payload: GameFinishedPayload | null) => void;
  setOpponentDisconnected: (disconnected: boolean, forfeitDeadlineAt?: string | null) => void;
  dismissCoinFlip: () => void;
  setError: (msg: string | null) => void;
  showToast: (toast: Omit<AppToast, 'id'>) => void;
  dismissToast: (id?: number) => void;
  triggerLineBanner: (newCount: number, totalBingo: number) => void;
  clearLineBanner: () => void;
  setAutoPickedNotice: (msg: string | null) => void;
  pushEmote: (emote: GameEmoteBroadcast) => void;
  removeEmote: (id: string) => void;
  pushChatMessage: (chat: RoomChatBroadcast) => void;
  removeFloatingChat: (id: string) => void;
  clearChatMessages: () => void;
  setMatchmakingActive: (active: boolean) => void;
  setMatchFound: (match: QueueMatchedPayload | null) => void;
  resetSession: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  hydrated: false,
  authChoiceMade: false,
  guestId: '',
  authUser: null,
  isGuest: true,
  playerId: '',
  playerTag: null,
  playerName: '',
  avatarColor: AVATAR_COLORS[0],
  avatarIcon: 'initials',
  boardTheme: 'classic_arcade',
  unlockedBoardThemes: [...FREE_BOARD_THEME_IDS],
  unlockedAchievements: [],
  eloRating: DEFAULT_ELO_RATING,
  peakEloRating: DEFAULT_ELO_RATING,
  rankTier: 'bronze',
  onlinePlayerIds: [],
  socialVersion: 0,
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

  hydrateIdentity: async () => {
    try {
      const [
        storedId,
        storedName,
        storedColor,
        storedIcon,
        storedTheme,
        storedMuted,
        storedHaptics,
        storedChoice,
      ] = await Promise.all([
        readGuestIdFromStorage(),
        AsyncStorage.getItem(STORAGE_KEYS.PLAYER_NAME),
        AsyncStorage.getItem(STORAGE_KEYS.AVATAR_COLOR),
        AsyncStorage.getItem(STORAGE_KEYS.AVATAR_ICON),
        AsyncStorage.getItem(STORAGE_KEYS.BOARD_THEME),
        AsyncStorage.getItem(STORAGE_KEYS.MUTED),
        AsyncStorage.getItem(STORAGE_KEYS.HAPTICS_ENABLED),
        AsyncStorage.getItem(STORAGE_KEYS.AUTH_CHOICE_MADE),
      ]);

      const isWebSession = getWebSessionStorage() !== null;
      const guestId = storedId || generateGuestId();
      const autoName = generateGuestNickname(guestId);
      const tabName = isWebSession ? readWebTabName()?.trim() || '' : '';
      const savedName = isWebSession
        ? tabName
        : storedName?.trim() || '';
      const playerName = savedName || autoName;
      const avatarColor =
        storedColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const avatarIcon = sanitizeAvatarIcon(storedIcon);
      const boardTheme = sanitizeBoardThemeId(storedTheme);
      const muted = storedMuted === 'true';
      const hapticsEnabled = storedHaptics === null ? true : storedHaptics === 'true';
      const authChoiceMade = storedChoice === 'true' || Boolean(get().authUser);

      const writes: Promise<void>[] = [];
      if (!storedId) {
        writes.push(writeGuestIdToStorage(guestId));
      }
      if (!savedName) {
        if (isWebSession) {
          writeWebTabName(autoName);
        } else {
          writes.push(AsyncStorage.setItem(STORAGE_KEYS.PLAYER_NAME, autoName));
        }
      }
      if (!storedColor) {
        writes.push(AsyncStorage.setItem(STORAGE_KEYS.AVATAR_COLOR, avatarColor));
      }
      if (writes.length > 0) {
        await Promise.all(writes);
      }

      const authUser = get().authUser;
      set({
        hydrated: true,
        authChoiceMade,
        guestId,
        playerId: authUser ? authUser.id : guestId,
        isGuest: !authUser,
        playerName: authUser?.displayName || playerName,
        avatarColor: authUser?.avatarColor || avatarColor,
        avatarIcon: authUser?.avatarIcon ?? avatarIcon,
        boardTheme: authUser?.boardTheme ?? boardTheme,
        muted,
        hapticsEnabled,
      });
    } catch {
      const fallbackGuestId = get().guestId || generateGuestId();
      const fallbackName = get().playerName.trim() || generateGuestNickname(fallbackGuestId);
      void writeGuestIdToStorage(fallbackGuestId).catch(() => {});
      set({
        hydrated: true,
        guestId: fallbackGuestId,
        playerId: get().authUser?.id ?? fallbackGuestId,
        isGuest: !get().authUser,
        playerName: get().authUser?.displayName || fallbackName,
        avatarColor: AVATAR_COLORS[0],
        avatarIcon: 'initials',
      });
    }
  },

  setPlayerProfile: async (name: string, avatarColor: string, avatarIcon?: AvatarIconId) => {
    const trimmed = name.trim().slice(0, 20);
    const nextIcon = avatarIcon ?? get().avatarIcon;
    set({ playerName: trimmed, avatarColor, avatarIcon: nextIcon });
    try {
      if (getWebSessionStorage() && get().isGuest) {
        writeWebTabName(trimmed);
      }
      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.PLAYER_NAME, trimmed),
        AsyncStorage.setItem(STORAGE_KEYS.AVATAR_COLOR, avatarColor),
        AsyncStorage.setItem(STORAGE_KEYS.AVATAR_ICON, nextIcon),
      ]);
    } catch {
      // Non-fatal
    }
  },

  setBoardTheme: async (themeId: BoardThemeId) => {
    const safeTheme = sanitizeBoardThemeId(themeId);
    set({ boardTheme: safeTheme });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.BOARD_THEME, safeTheme);
    } catch {
      // Non-fatal
    }
  },

  setUnlockedBoardThemes: (themes) =>
    set({
      unlockedBoardThemes: Array.from(
        new Set<BoardThemeId>([...FREE_BOARD_THEME_IDS, ...themes.map(sanitizeBoardThemeId)])
      ),
    }),

  setUnlockedAchievements: (achievements) => set({ unlockedAchievements: achievements }),

  setRating: (eloRating, peakEloRating) =>
    set({
      eloRating,
      peakEloRating: peakEloRating ?? Math.max(get().peakEloRating, eloRating),
      rankTier: getRankTierInfo(eloRating).tier,
    }),

  setPlayerOnline: (playerId, online) =>
    set((state) => {
      const next = new Set(state.onlinePlayerIds);
      if (online) next.add(playerId);
      else next.delete(playerId);
      return { onlinePlayerIds: Array.from(next) };
    }),

  setPlayerTag: (tag) => set({ playerTag: tag }),

  bumpSocialVersion: () =>
    set((state) => ({ socialVersion: state.socialVersion + 1 })),

  setPendingInvite: (invite) => set({ pendingInvite: invite }),

  applyThemeProfile: async (profile) => {
    const safeSelected = sanitizeBoardThemeId(profile.selectedBoardTheme);
    const mergedUnlocked = Array.from(
      new Set<BoardThemeId>([
        ...FREE_BOARD_THEME_IDS,
        ...profile.unlockedBoardThemes.map(sanitizeBoardThemeId),
      ])
    );
    set({
      boardTheme: safeSelected,
      unlockedBoardThemes: mergedUnlocked,
      unlockedAchievements: profile.achievements,
    });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.BOARD_THEME, safeSelected);
    } catch {
      // Non-fatal
    }
  },

  setAuthUser: (user) => {
    if (user) {
      const currentName = get().playerName;
      const derivedName =
        user.displayName || currentName || user.email.split('@')[0].slice(0, 20);
      set({
        authUser: user,
        authChoiceMade: true,
        isGuest: false,
        playerId: user.id,
        playerName: derivedName,
        avatarColor: user.avatarColor || get().avatarColor,
        avatarIcon: user.avatarIcon ?? get().avatarIcon,
        boardTheme: user.boardTheme ?? get().boardTheme,
      });
    } else {
      const existingGuestId = get().guestId;
      const guestId = existingGuestId || generateGuestId();
      const guestName = get().playerName.trim() || generateGuestNickname(guestId);
      if (!existingGuestId && get().hydrated) {
        void writeGuestIdToStorage(guestId).catch(() => {});
      }
      set({
        authUser: null,
        isGuest: true,
        guestId,
        playerId: guestId,
        playerName: guestName,
        unlockedBoardThemes: [...FREE_BOARD_THEME_IDS],
        unlockedAchievements: [],
      });
    }
  },

  continueAsGuest: async () => {
    const guestId = get().guestId || generateGuestId();
    const guestName = get().playerName.trim() || generateGuestNickname(guestId);
    set({
      authUser: null,
      authChoiceMade: true,
      isGuest: true,
      guestId,
      playerId: guestId,
      playerName: guestName,
    });
    try {
      if (getWebSessionStorage()) {
        writeWebTabName(guestName);
      }
      await Promise.all([
        writeGuestIdToStorage(guestId),
        AsyncStorage.setItem(STORAGE_KEYS.AUTH_CHOICE_MADE, 'true'),
        AsyncStorage.setItem(STORAGE_KEYS.PLAYER_NAME, guestName),
      ]);
    } catch {
      // Non-fatal
    }
  },

  signOutToWelcome: async () => {
    const guestId = get().guestId || generateGuestId();
    set({
      authUser: null,
      authChoiceMade: false,
      isGuest: true,
      guestId,
      playerId: guestId,
    });
    try {
      await Promise.all([
        writeGuestIdToStorage(guestId),
        AsyncStorage.removeItem(STORAGE_KEYS.AUTH_CHOICE_MADE),
      ]);
    } catch {
      // Non-fatal
    }
  },

  toggleMuted: async () => {
    const next = !get().muted;
    set({ muted: next });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.MUTED, String(next));
    } catch {
      // Non-fatal
    }
  },

  toggleHaptics: async () => {
    const next = !get().hapticsEnabled;
    set({ hapticsEnabled: next });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.HAPTICS_ENABLED, String(next));
    } catch {
      // Non-fatal
    }
  },

  setSocketConnected: (connected) => set({ socketConnected: connected }),

  setRoom: (room) => {
    if (!room) {
      set({
        room: null,
        opponentDisconnected: false,
        opponentForfeitDeadlineAt: null,
        chatMessages: [],
        floatingChats: [],
      });
      return;
    }
    const prevRoomId = get().room?.roomId;
    const isNewRoom = Boolean(prevRoomId && prevRoomId !== room.roomId);
    const myId = get().playerId;
    const opponent = room.players.find((p) => p.id !== myId);
    const disconnected = opponent ? !opponent.connected : false;
    set({
      room,
      opponentDisconnected: disconnected,
      opponentForfeitDeadlineAt: disconnected ? get().opponentForfeitDeadlineAt : null,
      ...(isNewRoom ? { chatMessages: [], floatingChats: [] } : {}),
    });
  },

  setDraftBoard: (board) => set({ draftBoard: board }),

  setActiveGame: (game, triggerCoinFlip = false) =>
    set({
      activeGame: game,
      pendingFinish: triggerCoinFlip ? null : get().pendingFinish,
      finishedGame: game ? null : get().finishedGame,
      showCoinFlip: triggerCoinFlip && Boolean(game),
      emotes: triggerCoinFlip ? [] : get().emotes,
      autoPickedNotice: triggerCoinFlip ? null : get().autoPickedNotice,
      matchFound: triggerCoinFlip ? null : get().matchFound,
      matchmakingActive: triggerCoinFlip ? false : get().matchmakingActive,
    }),

  setPendingFinish: (payload) => {
    if (!payload) {
      set({ pendingFinish: null });
      return;
    }
    const current = get().activeGame;
    const myId = get().playerId;
    const myEntry = payload.revealedBoards.find((b) => b.playerId === myId);
    let updatedGame = current;

    if (current && myEntry) {
      const prevLines = new Set(current.myCompletedLines);
      const newlyCompleted = myEntry.completedLines.filter((l) => !prevLines.has(l));
      updatedGame = {
        ...current,
        calledNumbers: [...payload.calledNumbers],
        lastNumber: payload.lastNumber,
        myBoard: myEntry.board,
        myCompletedLines: [...myEntry.completedLines],
        myBingoCount: myEntry.bingoCount,
        myNewlyCompletedLines: newlyCompleted,
        totalMoves: payload.totalMoves,
      };
    }

    set({
      activeGame: updatedGame,
      pendingFinish: payload,
      showCoinFlip: false,
      autoPickedNotice: null,
    });
  },

  setFinishedGame: (payload) =>
    set({
      finishedGame: payload,
      pendingFinish: null,
      activeGame: null,
      showCoinFlip: false,
      autoPickedNotice: null,
    }),

  setOpponentDisconnected: (disconnected, forfeitDeadlineAt = null) =>
    set({
      opponentDisconnected: disconnected,
      opponentForfeitDeadlineAt: disconnected ? forfeitDeadlineAt : null,
    }),
  dismissCoinFlip: () => set({ showCoinFlip: false }),
  setError: (msg) =>
    set({
      errorMessage: msg,
      toast: msg
        ? {
            id: Date.now(),
            message: msg,
            variant: 'error',
            autoDismissMs: 5000,
          }
        : get().toast,
    }),

  showToast: (toast) =>
    set({
      toast: {
        ...toast,
        id: Date.now() + Math.floor(Math.random() * 1000),
      },
    }),

  dismissToast: (id) =>
    set((state) => {
      if (!state.toast) return state;
      if (id !== undefined && state.toast.id !== id) return state;
      return { toast: null, errorMessage: null };
    }),

  triggerLineBanner: (newCount, totalBingo) => {
    const title =
      totalBingo >= 5
        ? 'BINGO!'
        : newCount >= 3
        ? `TRIPLE LINE! +${newCount}`
        : newCount === 2
        ? 'DOUBLE LINE! +2'
        : 'LINE! +1';
    const subtitle =
      totalBingo >= 5
        ? 'All 5 letters crossed!'
        : `${totalBingo} of 5 letters crossed (hidden!)`;
    const id = Date.now() + Math.floor(Math.random() * 1000);
    set({
      lineBanner: { id, title, subtitle },
      toast: {
        id,
        title,
        message: subtitle,
        variant: 'success',
        autoDismissMs: 2800,
      },
    });
  },

  clearLineBanner: () => set({ lineBanner: null }),
  setAutoPickedNotice: (msg) => set({ autoPickedNotice: msg }),

  pushEmote: (emote) =>
    set((state) => ({
      emotes: [...state.emotes.slice(-7), emote],
    })),

  removeEmote: (id) =>
    set((state) => ({
      emotes: state.emotes.filter((e) => e.id !== id),
    })),

  pushChatMessage: (chat) =>
    set((state) => ({
      chatMessages: [...state.chatMessages.slice(-19), chat],
      floatingChats: [...state.floatingChats.slice(-5), chat],
    })),

  removeFloatingChat: (id) =>
    set((state) => ({
      floatingChats: state.floatingChats.filter((c) => c.id !== id),
    })),

  clearChatMessages: () => set({ chatMessages: [], floatingChats: [] }),

  setMatchmakingActive: (active) => set({ matchmakingActive: active }),

  setMatchFound: (match) =>
    set({
      matchFound: match,
      matchmakingActive: match ? false : get().matchmakingActive,
    }),

  resetSession: () =>
    set({
      room: null,
      draftBoard: null,
      activeGame: null,
      pendingFinish: null,
      finishedGame: null,
      opponentDisconnected: false,
      opponentForfeitDeadlineAt: null,
      showCoinFlip: false,
      lineBanner: null,
      autoPickedNotice: null,
      emotes: [],
      chatMessages: [],
      floatingChats: [],
      matchmakingActive: false,
      matchFound: null,
      errorMessage: null,
    }),
}));
