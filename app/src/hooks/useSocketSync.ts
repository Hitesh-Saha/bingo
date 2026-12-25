import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import {
  AvatarIconId,
  Board,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GamePersonalState,
  PlayerConnectionChanged,
  QueueMatchCancelledPayload,
  QueueMatchedPayload,
  RoomChatBroadcast,
  RoomState,
  SOCKET_EVENTS,
  SocketError,
} from '@bingo/contracts';
import { supabaseAuth } from '@/config/supabase';
import { getSocket } from '@/services/socket';
import { useGameStore } from '@/store/useGameStore';
import {
  errorHaptic,
  lineCompleteHaptic,
  stampHaptic,
} from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

/**
 * Hydrates persisted player identity + Supabase Auth session,
 * and binds global Socket.IO listeners to Zustand + Expo Router.
 */
export function useSocketSync(): void {
  const router = useRouter();
  const hydrateIdentity = useGameStore((s) => s.hydrateIdentity);
  const setAuthUser = useGameStore((s) => s.setAuthUser);
  const setSocketConnected = useGameStore((s) => s.setSocketConnected);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const setActiveGame = useGameStore((s) => s.setActiveGame);
  const setFinishedGame = useGameStore((s) => s.setFinishedGame);
  const setOpponentDisconnected = useGameStore((s) => s.setOpponentDisconnected);
  const setError = useGameStore((s) => s.setError);
  const showToast = useGameStore((s) => s.showToast);
  const triggerLineBanner = useGameStore((s) => s.triggerLineBanner);
  const setAutoPickedNotice = useGameStore((s) => s.setAutoPickedNotice);
  const pushEmote = useGameStore((s) => s.pushEmote);
  const pushChatMessage = useGameStore((s) => s.pushChatMessage);
  const setMatchmakingActive = useGameStore((s) => s.setMatchmakingActive);
  const setMatchFound = useGameStore((s) => s.setMatchFound);

  // Hydrate local guest profile and restore Supabase Auth session if configured
  useEffect(() => {
    void hydrateIdentity().then(() => {
      if (!supabaseAuth) return;
      void supabaseAuth.auth.getSession().then(({ data }) => {
        const user = data.session?.user;
        if (user) {
          setAuthUser({
            id: user.id,
            email: user.email ?? '',
            displayName:
              typeof user.user_metadata?.display_name === 'string'
                ? user.user_metadata.display_name
                : undefined,
            avatarColor:
              typeof user.user_metadata?.avatar_color === 'string'
                ? user.user_metadata.avatar_color
                : undefined,
            avatarIcon:
              typeof user.user_metadata?.avatar_icon === 'string'
                ? (user.user_metadata.avatar_icon as AvatarIconId)
                : undefined,
          });
        }
      });
    });

    if (!supabaseAuth) return;
    const { data: sub } = supabaseAuth.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (user) {
        setAuthUser({
          id: user.id,
          email: user.email ?? '',
          displayName:
            typeof user.user_metadata?.display_name === 'string'
              ? user.user_metadata.display_name
              : undefined,
          avatarColor:
            typeof user.user_metadata?.avatar_color === 'string'
              ? user.user_metadata.avatar_color
              : undefined,
          avatarIcon:
            typeof user.user_metadata?.avatar_icon === 'string'
              ? (user.user_metadata.avatar_icon as AvatarIconId)
              : undefined,
        });
      } else {
        setAuthUser(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [hydrateIdentity, setAuthUser]);

  // Global Socket.IO event listeners
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onRoomUpdated = (room: RoomState) => {
      setRoom(room);
    };

    const onDraftBoard = (board: Board) => {
      setDraftBoard(board);
    };

    const onGameStarted = (state: GamePersonalState) => {
      setMatchFound(null);
      setMatchmakingActive(false);
      playSound('ball');
      setActiveGame(state, true);
      router.replace(`/game/${state.roomId}`);
    };

    const onGameUpdated = (state: GamePersonalState) => {
      setActiveGame(state, false);

      if (state.autoPicked && state.lastNumber !== null) {
        const myId = useGameStore.getState().playerId;
        const callerName =
          state.lastCalledByPlayerId === myId
            ? 'You'
            : state.players.find((p) => p.id === state.lastCalledByPlayerId)?.name ?? 'Opponent';
        showToast({
          variant: 'warning',
          title: 'TIME UP',
          message: `Auto-picked #${state.lastNumber} for ${callerName}`,
          autoDismissMs: 3500,
        });
      }
      setAutoPickedNotice(null);

      if (state.myNewlyCompletedLines.length > 0) {
        lineCompleteHaptic();
        playSound('line');
        triggerLineBanner(state.myNewlyCompletedLines.length, state.myBingoCount);
      } else {
        stampHaptic();
        playSound('ball');
      }
    };

    const onGameFinished = (payload: GameFinishedPayload) => {
      const myId = useGameStore.getState().playerId;
      lineCompleteHaptic();
      playSound(payload.winnerId === myId ? 'win' : 'lose');
      setFinishedGame(payload);
      router.replace(`/result/${payload.roomId}`);
    };

    const onGameEmote = (emote: GameEmoteBroadcast) => {
      playSound('emote');
      pushEmote(emote);
    };

    const onRoomChat = (chat: RoomChatBroadcast) => {
      playSound('emote');
      pushChatMessage(chat);
    };

    const onConnectionChanged = (data: PlayerConnectionChanged) => {
      const myId = useGameStore.getState().playerId;
      if (data.playerId !== myId) {
        setOpponentDisconnected(!data.connected, data.forfeitDeadlineAt ?? null);
      }
    };

    const onError = (err: SocketError) => {
      errorHaptic();
      setError(err.message);
    };

    const onQueueMatched = (payload: QueueMatchedPayload) => {
      setMatchFound(payload);
      playSound('line');
    };

    const onQueueMatchCancelled = (payload: QueueMatchCancelledPayload) => {
      setMatchFound(null);
      setMatchmakingActive(payload.requeued);
      showToast({
        variant: 'warning',
        title: 'MATCH CANCELLED',
        message: payload.requeued
          ? 'Opponent left — searching again...'
          : payload.reason,
        autoDismissMs: 4000,
      });
    };

    setSocketConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(SOCKET_EVENTS.ROOM_UPDATED, onRoomUpdated);
    socket.on(SOCKET_EVENTS.ROOM_DRAFT_BOARD, onDraftBoard);
    socket.on(SOCKET_EVENTS.ROOM_CHAT, onRoomChat);
    socket.on(SOCKET_EVENTS.GAME_STARTED, onGameStarted);
    socket.on(SOCKET_EVENTS.GAME_UPDATED, onGameUpdated);
    socket.on(SOCKET_EVENTS.GAME_FINISHED, onGameFinished);
    socket.on(SOCKET_EVENTS.GAME_EMOTE, onGameEmote);
    socket.on(SOCKET_EVENTS.QUEUE_MATCHED, onQueueMatched);
    socket.on(SOCKET_EVENTS.QUEUE_MATCH_CANCELLED, onQueueMatchCancelled);
    socket.on(SOCKET_EVENTS.PLAYER_CONNECTION_CHANGED, onConnectionChanged);
    socket.on(SOCKET_EVENTS.ERROR_EVENT, onError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(SOCKET_EVENTS.ROOM_UPDATED, onRoomUpdated);
      socket.off(SOCKET_EVENTS.ROOM_DRAFT_BOARD, onDraftBoard);
      socket.off(SOCKET_EVENTS.ROOM_CHAT, onRoomChat);
      socket.off(SOCKET_EVENTS.GAME_STARTED, onGameStarted);
      socket.off(SOCKET_EVENTS.GAME_UPDATED, onGameUpdated);
      socket.off(SOCKET_EVENTS.GAME_FINISHED, onGameFinished);
      socket.off(SOCKET_EVENTS.GAME_EMOTE, onGameEmote);
      socket.off(SOCKET_EVENTS.QUEUE_MATCHED, onQueueMatched);
      socket.off(SOCKET_EVENTS.QUEUE_MATCH_CANCELLED, onQueueMatchCancelled);
      socket.off(SOCKET_EVENTS.PLAYER_CONNECTION_CHANGED, onConnectionChanged);
      socket.off(SOCKET_EVENTS.ERROR_EVENT, onError);
    };
  }, [
    router,
    setSocketConnected,
    setRoom,
    setDraftBoard,
    setActiveGame,
    setFinishedGame,
    setOpponentDisconnected,
    setError,
    showToast,
    triggerLineBanner,
    setAutoPickedNotice,
    pushEmote,
    pushChatMessage,
    setMatchmakingActive,
    setMatchFound,
  ]);
}
