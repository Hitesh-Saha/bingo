import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AVATAR_COLORS,
  AVATAR_ICONS,
  AvatarIconId,
  Board,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GamePersonalState,
  QueueMatchedPayload,
  RoomChatBroadcast,
  RoomState,
} from '@bingo/contracts';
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
  MUTED: 'bingo:muted',
  HAPTICS_ENABLED: 'bingo:hapticsEnabled',
  AUTH_CHOICE_MADE: 'bingo:authChoiceMade',
} as const;

function generateGuestId(): string {
  const rand = () => Math.random().toString(16).slice(2, 10);
  return `guest_${Date.now().toString(36)}_${rand()}${rand()}`;
}

function generateGuestNickname(guestId: string): string {
  const suffix = guestId.slice(-4).toUpperCase() || '0001';
  return `Player${suffix}`;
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
  avatarIcon: AvatarIconId;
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
  playerName: '',
  avatarColor: AVATAR_COLORS[0],
  avatarIcon: 'initials',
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
        storedMuted,
        storedHaptics,
        storedChoice,
      ] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.GUEST_ID),
        AsyncStorage.getItem(STORAGE_KEYS.PLAYER_NAME),
        AsyncStorage.getItem(STORAGE_KEYS.AVATAR_COLOR),
        AsyncStorage.getItem(STORAGE_KEYS.AVATAR_ICON),
        AsyncStorage.getItem(STORAGE_KEYS.MUTED),
        AsyncStorage.getItem(STORAGE_KEYS.HAPTICS_ENABLED),
        AsyncStorage.getItem(STORAGE_KEYS.AUTH_CHOICE_MADE),
      ]);

      const guestId = storedId || generateGuestId();
      const autoName = generateGuestNickname(guestId);
      const savedName = storedName?.trim() || '';
      const playerName = savedName || autoName;
      const avatarColor =
        storedColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const avatarIcon = sanitizeAvatarIcon(storedIcon);
      const muted = storedMuted === 'true';
      const hapticsEnabled = storedHaptics === null ? true : storedHaptics === 'true';
      const authChoiceMade = storedChoice === 'true' || Boolean(get().authUser);

      const writes: Promise<void>[] = [];
      if (!storedId) {
        writes.push(AsyncStorage.setItem(STORAGE_KEYS.GUEST_ID, guestId));
      }
      if (!savedName) {
        writes.push(AsyncStorage.setItem(STORAGE_KEYS.PLAYER_NAME, autoName));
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
        muted,
        hapticsEnabled,
      });
    } catch {
      const fallbackGuestId = get().guestId || generateGuestId();
      const fallbackName = get().playerName.trim() || generateGuestNickname(fallbackGuestId);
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
      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.PLAYER_NAME, trimmed),
        AsyncStorage.setItem(STORAGE_KEYS.AVATAR_COLOR, avatarColor),
        AsyncStorage.setItem(STORAGE_KEYS.AVATAR_ICON, nextIcon),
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
        avatarIcon: user.avatarIcon ?? get().avatarIcon,
      });
    } else {
      const guestId = get().guestId || generateGuestId();
      const guestName = get().playerName.trim() || generateGuestNickname(guestId);
      set({
        authUser: null,
        isGuest: true,
        guestId,
        playerId: guestId,
        playerName: guestName,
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
      await Promise.all([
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
      finishedGame: game ? null : get().finishedGame,
      showCoinFlip: triggerCoinFlip && Boolean(game),
      emotes: triggerCoinFlip ? [] : get().emotes,
      autoPickedNotice: triggerCoinFlip ? null : get().autoPickedNotice,
      matchFound: triggerCoinFlip ? null : get().matchFound,
      matchmakingActive: triggerCoinFlip ? false : get().matchmakingActive,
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
