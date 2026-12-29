import { z } from 'zod';
import {
  AvatarIconIdSchema,
  BingoNumberSchema,
  BoardSchema,
  BotDifficultySchema,
  CellCoordSchema,
  EmoteIdSchema,
  GameFinishedPayloadSchema,
  GamePersonalStateSchema,
  PlayerIdSchema,
  PlayerNameSchema,
  QuickChatIdSchema,
  RoomIdSchema,
  RoomStateSchema,
  TurnDurationSecondsSchema,
} from '../schemas';

// Client -> Server payloads (validated with Zod on the server)
export const RoomCreatePayloadSchema = z.object({
  playerId: PlayerIdSchema,
  playerName: PlayerNameSchema,
  avatarColor: z.string().optional(),
  avatarIcon: AvatarIconIdSchema.optional(),
  turnDurationSeconds: TurnDurationSecondsSchema.optional(),
});

export const RoomJoinPayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  playerName: PlayerNameSchema,
  avatarColor: z.string().optional(),
  avatarIcon: AvatarIconIdSchema.optional(),
});

export const RoomPlayerActionSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
});

export const RoomSwapCellsPayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  from: CellCoordSchema,
  to: CellCoordSchema,
});

export const RoomSetReadyPayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  ready: z.boolean(),
});

export const RoomSetTurnTimerPayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  turnDurationSeconds: TurnDurationSecondsSchema,
});

export const GameSelectNumberPayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  number: BingoNumberSchema,
});

export const GameSendEmotePayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  emoteId: EmoteIdSchema,
});

export const RoomSendChatPayloadSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  chatId: QuickChatIdSchema,
});

export const BotCreatePayloadSchema = z.object({
  playerId: PlayerIdSchema,
  playerName: PlayerNameSchema,
  avatarColor: z.string().optional(),
  avatarIcon: AvatarIconIdSchema.optional(),
  difficulty: BotDifficultySchema,
  turnDurationSeconds: TurnDurationSecondsSchema.optional(),
});

export const QueueJoinPayloadSchema = z.object({
  playerId: PlayerIdSchema,
  playerName: PlayerNameSchema,
  avatarColor: z.string().optional(),
  avatarIcon: AvatarIconIdSchema.optional(),
});

export const QueueLeavePayloadSchema = z.object({
  playerId: PlayerIdSchema,
});

export const QueueMatchedPayloadSchema = z.object({
  roomId: RoomIdSchema,
  opponentName: PlayerNameSchema,
  opponentColor: z.string(),
  opponentIcon: AvatarIconIdSchema.optional(),
  startsAt: z.string(),
  countdownSeconds: z.number().int().positive(),
});

export const QueueMatchCancelledPayloadSchema = z.object({
  roomId: RoomIdSchema,
  reason: z.string(),
  requeued: z.boolean(),
});

// Server -> Client payloads
export const GameEmoteBroadcastSchema = z.object({
  id: z.string(),
  roomId: RoomIdSchema,
  senderId: PlayerIdSchema,
  senderName: PlayerNameSchema,
  senderColor: z.string(),
  emoteId: EmoteIdSchema,
  emoji: z.string(),
  label: z.string(),
  sentAt: z.string(),
});

export const RoomChatBroadcastSchema = z.object({
  id: z.string(),
  roomId: RoomIdSchema,
  senderId: PlayerIdSchema,
  senderName: PlayerNameSchema,
  senderColor: z.string(),
  senderIcon: AvatarIconIdSchema.optional(),
  chatId: QuickChatIdSchema,
  text: z.string(),
  sentAt: z.string(),
});

// Ack responses
export const SocketErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
});

export const RoomCreateAckSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    roomId: RoomIdSchema,
    room: RoomStateSchema,
    draftBoard: BoardSchema,
  }),
  z.object({
    ok: z.literal(false),
    error: SocketErrorSchema,
  }),
]);

export const RoomJoinAckSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    room: RoomStateSchema,
    draftBoard: BoardSchema.nullable(),
    activeGame: GamePersonalStateSchema.nullable(),
    finishedGame: GameFinishedPayloadSchema.nullable(),
  }),
  z.object({
    ok: z.literal(false),
    error: SocketErrorSchema,
  }),
]);

export const DraftBoardAckSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    draftBoard: BoardSchema,
  }),
  z.object({
    ok: z.literal(false),
    error: SocketErrorSchema,
  }),
]);

export const SimpleAckSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({
    ok: z.literal(false),
    error: SocketErrorSchema,
  }),
]);

export const QueueJoinAckSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    status: z.enum(['searching', 'matched']),
    roomId: RoomIdSchema.optional(),
  }),
  z.object({
    ok: z.literal(false),
    error: SocketErrorSchema,
  }),
]);

export const PlayerConnectionChangedSchema = z.object({
  roomId: RoomIdSchema,
  playerId: PlayerIdSchema,
  connected: z.boolean(),
  forfeitDeadlineAt: z.string().nullable().optional(),
});

export const PresenceRegisterPayloadSchema = z.object({
  playerId: PlayerIdSchema,
});

export const PresenceUpdatedPayloadSchema = z.object({
  playerId: PlayerIdSchema,
  online: z.boolean(),
});

export const InviteSendPayloadSchema = z.object({
  fromPlayerId: PlayerIdSchema,
  fromPlayerName: PlayerNameSchema,
  fromAvatarColor: z.string().optional(),
  fromAvatarIcon: AvatarIconIdSchema.optional(),
  toPlayerId: PlayerIdSchema,
  kind: z.enum(['room', 'rematch']).default('room'),
});

export const InviteReceivedPayloadSchema = z.object({
  roomId: RoomIdSchema,
  fromPlayerId: PlayerIdSchema,
  fromPlayerName: PlayerNameSchema,
  fromAvatarColor: z.string(),
  fromAvatarIcon: AvatarIconIdSchema.optional(),
  kind: z.enum(['room', 'rematch']),
  sentAt: z.string(),
});

export const InviteDeclinePayloadSchema = z.object({
  roomId: RoomIdSchema,
  fromPlayerId: PlayerIdSchema,
  toPlayerId: PlayerIdSchema,
  declinerName: PlayerNameSchema.optional(),
});

export const InviteDeclinedPayloadSchema = z.object({
  roomId: RoomIdSchema,
  declinerName: z.string(),
});

export const FriendRequestReceivedPayloadSchema = z.object({
  requestId: z.string(),
  fromPlayerId: PlayerIdSchema,
  fromPlayerName: z.string(),
  fromPlayerTag: z.string().optional(),
  fromAvatarColor: z.string(),
  sentAt: z.string(),
});

export const FriendRequestUpdatedPayloadSchema = z.object({
  requestId: z.string(),
  status: z.enum(['accepted', 'declined', 'cancelled']),
  peerPlayerId: PlayerIdSchema,
  peerPlayerName: z.string(),
});

export type RoomCreatePayload = z.infer<typeof RoomCreatePayloadSchema>;
export type RoomJoinPayload = z.infer<typeof RoomJoinPayloadSchema>;
export type RoomPlayerActionPayload = z.infer<typeof RoomPlayerActionSchema>;
export type RoomSwapCellsPayload = z.infer<typeof RoomSwapCellsPayloadSchema>;
export type RoomSetReadyPayload = z.infer<typeof RoomSetReadyPayloadSchema>;
export type RoomSetTurnTimerPayload = z.infer<typeof RoomSetTurnTimerPayloadSchema>;
export type GameSelectNumberPayload = z.infer<typeof GameSelectNumberPayloadSchema>;
export type GameSendEmotePayload = z.infer<typeof GameSendEmotePayloadSchema>;
export type RoomSendChatPayload = z.infer<typeof RoomSendChatPayloadSchema>;
export type BotCreatePayload = z.infer<typeof BotCreatePayloadSchema>;
export type QueueJoinPayload = z.infer<typeof QueueJoinPayloadSchema>;
export type QueueLeavePayload = z.infer<typeof QueueLeavePayloadSchema>;
export type QueueMatchedPayload = z.infer<typeof QueueMatchedPayloadSchema>;
export type QueueMatchCancelledPayload = z.infer<typeof QueueMatchCancelledPayloadSchema>;
export type QueueJoinAck = z.infer<typeof QueueJoinAckSchema>;
export type GameEmoteBroadcast = z.infer<typeof GameEmoteBroadcastSchema>;
export type RoomChatBroadcast = z.infer<typeof RoomChatBroadcastSchema>;
export type SocketError = z.infer<typeof SocketErrorSchema>;
export type RoomCreateAck = z.infer<typeof RoomCreateAckSchema>;
export type RoomJoinAck = z.infer<typeof RoomJoinAckSchema>;
export type DraftBoardAck = z.infer<typeof DraftBoardAckSchema>;
export type SimpleAck = z.infer<typeof SimpleAckSchema>;
export type PlayerConnectionChanged = z.infer<typeof PlayerConnectionChangedSchema>;
export type PresenceRegisterPayload = z.infer<typeof PresenceRegisterPayloadSchema>;
export type PresenceUpdatedPayload = z.infer<typeof PresenceUpdatedPayloadSchema>;
export type InviteSendPayload = z.infer<typeof InviteSendPayloadSchema>;
export type InviteReceivedPayload = z.infer<typeof InviteReceivedPayloadSchema>;
export type InviteDeclinePayload = z.infer<typeof InviteDeclinePayloadSchema>;
export type InviteDeclinedPayload = z.infer<typeof InviteDeclinedPayloadSchema>;
export type FriendRequestReceivedPayload = z.infer<typeof FriendRequestReceivedPayloadSchema>;
export type FriendRequestUpdatedPayload = z.infer<typeof FriendRequestUpdatedPayloadSchema>;
