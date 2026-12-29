import { io, Socket } from 'socket.io-client';
import {
  BotCreatePayload,
  DraftBoardAck,
  GameSelectNumberPayload,
  GameSendEmotePayload,
  InviteDeclinePayload,
  InviteReceivedPayload,
  InviteSendPayload,
  QueueJoinAck,
  QueueJoinPayload,
  QueueLeavePayload,
  RoomCreateAck,
  RoomCreatePayload,
  RoomJoinAck,
  RoomJoinPayload,
  RoomPlayerActionPayload,
  RoomSendChatPayload,
  RoomSetReadyPayload,
  RoomSetTurnTimerPayload,
  RoomSwapCellsPayload,
  SOCKET_EVENTS,
  SimpleAck,
} from '@bingo/contracts';
import { SERVER_URL } from '@/config/env';

export type GameInvitePayload = InviteReceivedPayload;

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
  }
  return socketInstance;
}

function emitWithAck<T>(event: string, payload: unknown, timeoutMs = 8000): Promise<T> {
  const socket = getSocket();
  return new Promise((resolve, reject) => {
    if (!socket.connected) {
      socket.connect();
    }
    socket.timeout(timeoutMs).emit(event, payload, (err: Error | null, res: T) => {
      if (err) {
        reject(
          new Error(`Could not reach the game server at ${SERVER_URL}. Make sure it is running.`)
        );
      } else {
        resolve(res);
      }
    });
  });
}

export const socketApi = {
  createRoom(payload: RoomCreatePayload): Promise<RoomCreateAck> {
    return emitWithAck<RoomCreateAck>(SOCKET_EVENTS.ROOM_CREATE, payload);
  },
  joinRoom(payload: RoomJoinPayload): Promise<RoomJoinAck> {
    return emitWithAck<RoomJoinAck>(SOCKET_EVENTS.ROOM_JOIN, payload);
  },
  reshuffleBoard(payload: RoomPlayerActionPayload): Promise<DraftBoardAck> {
    return emitWithAck<DraftBoardAck>(SOCKET_EVENTS.ROOM_RESHUFFLE_BOARD, payload);
  },
  swapCells(payload: RoomSwapCellsPayload): Promise<DraftBoardAck> {
    return emitWithAck<DraftBoardAck>(SOCKET_EVENTS.ROOM_SWAP_CELLS, payload);
  },
  setReady(payload: RoomSetReadyPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.ROOM_SET_READY, payload);
  },
  setTurnTimer(payload: RoomSetTurnTimerPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.ROOM_SET_TURN_TIMER, payload);
  },
  startGame(payload: RoomPlayerActionPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.ROOM_START, payload);
  },
  rematch(payload: RoomPlayerActionPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.ROOM_REMATCH, payload);
  },
  leaveRoom(payload: RoomPlayerActionPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.ROOM_LEAVE, payload);
  },
  selectNumber(payload: GameSelectNumberPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.GAME_SELECT_NUMBER, payload);
  },
  sendEmote(payload: GameSendEmotePayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.GAME_SEND_EMOTE, payload);
  },
  sendQuickChat(payload: RoomSendChatPayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.ROOM_SEND_CHAT, payload);
  },
  createBotMatch(payload: BotCreatePayload): Promise<RoomCreateAck> {
    return emitWithAck<RoomCreateAck>(SOCKET_EVENTS.BOT_CREATE, payload);
  },
  joinQueue(payload: QueueJoinPayload): Promise<QueueJoinAck> {
    return emitWithAck<QueueJoinAck>(SOCKET_EVENTS.QUEUE_JOIN, payload);
  },
  leaveQueue(payload: QueueLeavePayload): Promise<SimpleAck> {
    return emitWithAck<SimpleAck>(SOCKET_EVENTS.QUEUE_LEAVE, payload);
  },
  registerPresence(playerId: string): void {
    getSocket().emit(SOCKET_EVENTS.PRESENCE_REGISTER, { playerId });
  },
  sendInvite(payload: InviteSendPayload): Promise<RoomCreateAck> {
    return emitWithAck<RoomCreateAck>(SOCKET_EVENTS.INVITE_SEND, payload);
  },
  declineInvite(payload: InviteDeclinePayload): void {
    getSocket().emit(SOCKET_EVENTS.INVITE_DECLINE, payload);
  },
};
