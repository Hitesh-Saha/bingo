import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import {
  AvatarIconId,
  Board,
  FriendRequestReceivedPayload,
  FriendRequestUpdatedPayload,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GamePersonalState,
  InviteDeclinedPayload,
  InviteReceivedPayload,
  PlayerConnectionChanged,
  PresenceUpdatedPayload,
  QueueMatchCancelledPayload,
  QueueMatchedPayload,
  RoomChatBroadcast,
  RoomState,
  SOCKET_EVENTS,
  SocketError,
  formatPlayerTag,
} from '@bingo/contracts';
import { supabaseAuth } from '@/config/supabase';
import { syncPushNotifications } from '@/services/notifications';
import { getSocket, socketApi } from '@/services/socket';
import { fetchPlayerFullProfile } from '@/services/socialApi';
import { fetchPlayerThemes } from '@/services/themesApi';
import { useGameStore } from '@/store/useGameStore';
import { BOARD_THEMES, BoardThemeId, sanitizeBoardThemeId } from '@/theme/boardThemes';
import {
  errorHaptic,
  lineCompleteHaptic,
  stampHaptic,
} from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

const FINISH_REVEAL_DELAY_MS = 2600;

/**
 * Hydrates persisted player identity + Supabase Auth session,
 * and binds global Socket.IO listeners to Zustand + Expo Router.
 */
export function useSocketSync(): void {
  const router = useRouter();
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrateIdentity = useGameStore((s) => s.hydrateIdentity);
  const setAuthUser = useGameStore((s) => s.setAuthUser);
  const applyThemeProfile = useGameStore((s) => s.applyThemeProfile);
  const setRating = useGameStore((s) => s.setRating);
  const setPlayerTag = useGameStore((s) => s.setPlayerTag);
  const setPlayerOnline = useGameStore((s) => s.setPlayerOnline);
  const bumpSocialVersion = useGameStore((s) => s.bumpSocialVersion);
  const setPendingInvite = useGameStore((s) => s.setPendingInvite);
  const setSocketConnected = useGameStore((s) => s.setSocketConnected);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const setActiveGame = useGameStore((s) => s.setActiveGame);
  const setPendingFinish = useGameStore((s) => s.setPendingFinish);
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
            boardTheme:
              typeof user.user_metadata?.board_theme === 'string'
                ? sanitizeBoardThemeId(user.user_metadata.board_theme)
                : undefined,
          });
          void fetchPlayerFullProfile(user.id)
            .then((profile) => {
              if (profile) {
                setRating(profile.eloRating, profile.peakEloRating);
                if (profile.playerTag) setPlayerTag(profile.playerTag);
                void applyThemeProfile({
                  selectedBoardTheme: profile.selectedBoardTheme,
                  unlockedBoardThemes: profile.unlockedBoardThemes,
                  achievements: profile.stats.achievements,
                });
              }
            })
            .catch(() => {});
          void syncPushNotifications(user.id, user.user_metadata?.display_name);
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
          boardTheme:
            typeof user.user_metadata?.board_theme === 'string'
              ? (sanitizeBoardThemeId(user.user_metadata.board_theme) as BoardThemeId)
              : undefined,
        });
        socketApi.registerPresence(user.id);
        void fetchPlayerFullProfile(user.id)
          .then((profile) => {
            if (profile) {
              setRating(profile.eloRating, profile.peakEloRating);
              void applyThemeProfile({
                selectedBoardTheme: profile.selectedBoardTheme,
                unlockedBoardThemes: profile.unlockedBoardThemes,
                achievements: profile.stats.achievements,
              });
            }
          })
          .catch(() => {});
        void syncPushNotifications(user.id, user.user_metadata?.display_name);
      } else if (useGameStore.getState().hydrated) {
        setAuthUser(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [hydrateIdentity, setAuthUser, applyThemeProfile, setRating, setPlayerTag]);

  // Global Socket.IO event listeners
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setSocketConnected(true);
      const currentId = useGameStore.getState().playerId;
      if (currentId) {
        socketApi.registerPresence(currentId);
      }
    };
    const onDisconnect = () => setSocketConnected(false);

    const onPresenceUpdated = (data: PresenceUpdatedPayload) => {
      setPlayerOnline(data.playerId, data.online);
    };

    const onInviteReceived = (invite: InviteReceivedPayload) => {
      playSound('line');
      lineCompleteHaptic();
      setPendingInvite(invite);
    };

    const onInviteDeclined = (data: InviteDeclinedPayload) => {
      showToast({
        variant: 'warning',
        title: 'INVITE DECLINED',
        message: `${data.declinerName || 'Your friend'} declined your invite.`,
        autoDismissMs: 3500,
      });
    };

    const onFriendRequestReceived = (data: FriendRequestReceivedPayload) => {
      playSound('emote');
      bumpSocialVersion();
      const tagText = data.fromPlayerTag ? ` (${formatPlayerTag(data.fromPlayerTag)})` : '';
      showToast({
        variant: 'info',
        title: 'FRIEND REQUEST',
        message: `${data.fromPlayerName}${tagText} sent you a friend request.`,
        autoDismissMs: 4500,
      });
    };

    const onFriendRequestUpdated = (data: FriendRequestUpdatedPayload) => {
      bumpSocialVersion();
      if (data.status === 'accepted') {
        playSound('line');
        showToast({
          variant: 'success',
          title: 'NEW FRIEND!',
          message: `${data.peerPlayerName} accepted your friend request.`,
          autoDismissMs: 3500,
        });
      }
    };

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
      const state = useGameStore.getState();
      const myId = state.playerId;
      lineCompleteHaptic();
      playSound(payload.winnerId === myId ? 'win' : 'lose');

      // Check database for any newly unlocked board themes earned by this match
      if (!state.isGuest && myId) {
        const prevUnlocked = new Set(state.unlockedBoardThemes);
        setTimeout(() => {
          void fetchPlayerThemes(myId)
            .then((profile) => {
              if (!profile) return;
              const newlyUnlocked = profile.unlockedBoardThemes.filter(
                (id) => !prevUnlocked.has(id)
              );
              void applyThemeProfile(profile);
              if (newlyUnlocked.length > 0) {
                const firstTheme = BOARD_THEMES[newlyUnlocked[0]];
                showToast({
                  variant: 'success',
                  title: 'NEW BOARD UNLOCKED!',
                  message: `You unlocked ${firstTheme.name}${newlyUnlocked.length > 1 ? ` (+${newlyUnlocked.length - 1} more)` : ''}!`,
                  autoDismissMs: 5000,
                });
              }
            })
            .catch(() => {});
        }, 500);
      }

      if (finishTimerRef.current) {
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }

      const hasActiveGame = Boolean(useGameStore.getState().activeGame);
      if (payload.resultType === 'forfeit' || !hasActiveGame) {
        setFinishedGame(payload);
        router.replace(`/result/${payload.roomId}`);
        return;
      }

      // Keep the final board visible with its completed strike line & winner banner before revealing results
      setPendingFinish(payload);
      finishTimerRef.current = setTimeout(() => {
        finishTimerRef.current = null;
        if (useGameStore.getState().pendingFinish?.matchId !== payload.matchId) {
          return;
        }
        setFinishedGame(payload);
        router.replace(`/result/${payload.roomId}`);
      }, FINISH_REVEAL_DELAY_MS);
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
    socket.on(SOCKET_EVENTS.PRESENCE_UPDATED, onPresenceUpdated);
    socket.on(SOCKET_EVENTS.INVITE_RECEIVED, onInviteReceived);
    socket.on(SOCKET_EVENTS.INVITE_DECLINED, onInviteDeclined);
    socket.on(SOCKET_EVENTS.FRIEND_REQUEST_RECEIVED, onFriendRequestReceived);
    socket.on(SOCKET_EVENTS.FRIEND_REQUEST_UPDATED, onFriendRequestUpdated);

    return () => {
      if (finishTimerRef.current) {
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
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
      socket.off(SOCKET_EVENTS.PRESENCE_UPDATED, onPresenceUpdated);
      socket.off(SOCKET_EVENTS.INVITE_RECEIVED, onInviteReceived);
      socket.off(SOCKET_EVENTS.INVITE_DECLINED, onInviteDeclined);
      socket.off(SOCKET_EVENTS.FRIEND_REQUEST_RECEIVED, onFriendRequestReceived);
      socket.off(SOCKET_EVENTS.FRIEND_REQUEST_UPDATED, onFriendRequestUpdated);
    };
  }, [
    router,
    setSocketConnected,
    setRoom,
    setDraftBoard,
    setActiveGame,
    setPendingFinish,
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
    applyThemeProfile,
    setPlayerOnline,
    bumpSocialVersion,
    setPendingInvite,
  ]);
}
