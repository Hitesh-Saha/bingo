import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AVATAR_COLORS,
  Board,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GamePersonalState,
  RoomState,
} from '@bingo/contracts';
import { create } from 'zustand';

const STORAGE_KEYS = {
  GUEST_ID: 'bingo:playerId',
  PLAYER_NAME: 'bingo:playerName',
  AVATAR_COLOR: 'bingo:avatarColor',
  MUTED: 'bingo:muted',
  HAPTICS_ENABLED: 'bingo:hapticsEnabled',
  AUTH_CHOICE_MADE: 'bingo:authChoiceMade',
} as const;

function generateGuestId(): string {
  const rand = () => Math.random().toString(16).slice(2, 10);
  return `guest_${Date.now().toString(36)}_${rand()}${rand()}`;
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
}

interface GameStoreState {
  hydrated: boolean;
  authChoiceMade: boolean;
  guestId: string;
  authUser: AuthUserSummary | null;
  isGuest: boolean;
  playerId: string;
  playerName: string;
  avatarColor: string;
  muted: boolean;
  hapticsEnabled: boolean;

  socketConnected: boolean;
  room: RoomState | null;
  draftBoard: Board | null;
  activeGame: GamePersonalState | null;
  finishedGame: GameFinishedPayload | null;
  opponentDisconnected: boolean;
  opponentForfeitDeadlineAt: string | null;
  showCoinFlip: boolean;

  errorMessage: string | null;
  lineBanner: LineBanner | null;
  autoPickedNotice: string | null;
  emotes: GameEmoteBroadcast[];
  matchmakingActive: boolean;

  hydrateIdentity: () => Promise<void>;
  setPlayerProfile: (name: string, avatarColor: string) => Promise<void>;
  setAuthUser: (user: AuthUserSummary | null) => void;
  continueAsGuest: () => Promise<void>;
  signOutToWelcome: () => Promise<void>;
  toggleMuted: () => Promise<void>;
  toggleHaptics: () => Promise<void>;

  setSocketConnected: (connected: boolean) => void;
  setRoom: (room: RoomState | null) => void;
  setDraftBoard: (board: Board | null) => void;
  setActiveGame: (game: GamePersonalState | null, triggerCoinFlip?: boolean) => void;
  setFinishedGame: (payload: GameFinishedPayload | null) => void;
  setOpponentDisconnected: (disconnected: boolean, forfeitDeadlineAt?: string | null) => void;
  dismissCoinFlip: () => void;
  setError: (msg: string | null) => void;
  triggerLineBanner: (newCount: number, totalBingo: number) => void;
  clearLineBanner: () => void;
  setAutoPickedNotice: (msg: string | null) => void;
  pushEmote: (emote: GameEmoteBroadcast) => void;
  removeEmote: (id: string) => void;
  setMatchmakingActive: (active: boolean) => void;
  resetSession: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  hydrated: false,
  authChoiceMade: false,
  guestId: '',
  authUser: null,
  isGuest: true,
  playerId: '',
  playerName: '',
  avatarColor: AVATAR_COLORS[0],
  muted: false,
  hapticsEnabled: true,

  socketConnected: false,
  room: null,
  draftBoard: null,
  activeGame: null,
  finishedGame: null,
  opponentDisconnected: false,
  opponentForfeitDeadlineAt: null,
  showCoinFlip: false,

  errorMessage: null,
  lineBanner: null,
  autoPickedNotice: null,
  emotes: [],
  matchmakingActive: false,

  hydrateIdentity: async () => {
    try {
      const [storedId, storedName, storedColor, storedMuted, storedHaptics, storedChoice] =
        await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.GUEST_ID),
          AsyncStorage.getItem(STORAGE_KEYS.PLAYER_NAME),
          AsyncStorage.getItem(STORAGE_KEYS.AVATAR_COLOR),
          AsyncStorage.getItem(STORAGE_KEYS.MUTED),
          AsyncStorage.getItem(STORAGE_KEYS.HAPTICS_ENABLED),
          AsyncStorage.getItem(STORAGE_KEYS.AUTH_CHOICE_MADE),
        ]);

      const guestId = storedId || generateGuestId();
      const playerName = storedName || '';
      const avatarColor =
        storedColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const muted = storedMuted === 'true';
      const hapticsEnabled = storedHaptics === null ? true : storedHaptics === 'true';
      const authChoiceMade = storedChoice === 'true' || Boolean(get().authUser);

      if (!storedId) {
        await AsyncStorage.setItem(STORAGE_KEYS.GUEST_ID, guestId);
      }
      if (!storedColor) {
        await AsyncStorage.setItem(STORAGE_KEYS.AVATAR_COLOR, avatarColor);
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
        muted,
        hapticsEnabled,
      });
    } catch {
      const fallbackGuestId = get().guestId || generateGuestId();
      set({
        hydrated: true,
        guestId: fallbackGuestId,
        playerId: get().authUser?.id ?? fallbackGuestId,
        isGuest: !get().authUser,
        avatarColor: AVATAR_COLORS[0],
      });
    }
  },

  setPlayerProfile: async (name: string, avatarColor: string) => {
    const trimmed = name.trim().slice(0, 20);
    set({ playerName: trimmed, avatarColor });
    try {
      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.PLAYER_NAME, trimmed),
        AsyncStorage.setItem(STORAGE_KEYS.AVATAR_COLOR, avatarColor),
      ]);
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
      });
    } else {
      const guestId = get().guestId || generateGuestId();
      set({
        authUser: null,
        isGuest: true,
        guestId,
        playerId: guestId,
      });
    }
  },

  continueAsGuest: async () => {
    const guestId = get().guestId || generateGuestId();
    set({
      authUser: null,
      authChoiceMade: true,
      isGuest: true,
      guestId,
      playerId: guestId,
    });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.AUTH_CHOICE_MADE, 'true');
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
      await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_CHOICE_MADE);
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
      set({ room: null, opponentDisconnected: false, opponentForfeitDeadlineAt: null });
      return;
    }
    const myId = get().playerId;
    const opponent = room.players.find((p) => p.id !== myId);
    const disconnected = opponent ? !opponent.connected : false;
    set({
      room,
      opponentDisconnected: disconnected,
      opponentForfeitDeadlineAt: disconnected ? get().opponentForfeitDeadlineAt : null,
    });
  },

  setDraftBoard: (board) => set({ draftBoard: board }),

  setActiveGame: (game, triggerCoinFlip = false) =>
    set({
      activeGame: game,
      finishedGame: game ? null : get().finishedGame,
      showCoinFlip: triggerCoinFlip && Boolean(game),
      emotes: triggerCoinFlip ? [] : get().emotes,
      autoPickedNotice: triggerCoinFlip ? null : get().autoPickedNotice,
    }),

  setFinishedGame: (payload) =>
    set({
      finishedGame: payload,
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
  setError: (msg) => set({ errorMessage: msg }),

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
    set({
      lineBanner: {
        id: Date.now(),
        title,
        subtitle,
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

  setMatchmakingActive: (active) => set({ matchmakingActive: active }),

  resetSession: () =>
    set({
      room: null,
      draftBoard: null,
      activeGame: null,
      finishedGame: null,
      opponentDisconnected: false,
      opponentForfeitDeadlineAt: null,
      showCoinFlip: false,
      lineBanner: null,
      autoPickedNotice: null,
      emotes: [],
      matchmakingActive: false,
      errorMessage: null,
    }),
}));
