import crypto from 'node:crypto';
import {
  AvatarIconId,
  BOT_PROFILES,
  Board,
  BotDifficulty,
  CellCoord,
  DEFAULT_TURN_DURATION_SECONDS,
  DISCONNECT_FORFEIT_SECONDS,
  EMOTE_OPTIONS,
  EmoteId,
  GameEmoteBroadcast,
  GameFinishedPayload,
  GameMode,
  GamePersonalState,
  LineId,
  MatchRecord,
  MatchResultType,
  PlayerPublic,
  QUICK_CHAT_OPTIONS,
  QUICK_PLAY_COUNTDOWN_SECONDS,
  QuickChatId,
  RevealedPlayerBoard,
  RoomChatBroadcast,
  RoomState,
  RoomStatus,
  TurnDurationSeconds,
} from '@bingo/contracts';
import { SERVER_CONSTANTS } from '../config/env';
import { chooseBotMove } from './bot-ai.service';
import {
  detectCompletedLines,
  generateRandomBoard,
  generateRoomCode,
  getBingoCount,
  pickAvatarColor,
  pickRandomFirstPlayer,
  pickRandomUncrossedNumber,
  resolveWinner,
  swapBoardCells,
} from './game-engine.service';
import { MatchService } from './match.service';

interface RoomPlayer {
  id: string;
  name: string;
  avatarColor: string;
  avatarIcon?: AvatarIconId;
  socketId: string | null;
  connected: boolean;
  isHost: boolean;
  isBot: boolean;
  boardReady: boolean;
  draftBoard: Board;
  board: Board | null;
  completedLines: LineId[];
  lastEmoteAt: number;
  lastChatAt: number;
  forfeitDeadlineAt?: string | null;
}

interface Room {
  roomId: string;
  status: RoomStatus;
  hostId: string;
  players: RoomPlayer[];
  gameMode: GameMode;
  botDifficulty: BotDifficulty | null;
  turnDurationSeconds: TurnDurationSeconds;
  turnDeadlineAt: string | null;
  firstTurnPlayerId: string | null;
  currentTurnPlayerId: string | null;
  calledNumbers: number[];
  calledSet: Set<number>;
  lastNumber: number | null;
  lastCalledByPlayerId: string | null;
  startedAt: string | null;
  endedAt: string | null;
  lastFinishedPayload: GameFinishedPayload | null;
  updatedAt: number;
}

export type RoomError = { code: string; message: string };

export type MoveOutcome =
  | {
      ok: true;
      type: 'updated';
      roomId: string;
      updates: Array<{ socketId: string | null; state: GamePersonalState }>;
    }
  | {
      ok: true;
      type: 'finished';
      roomId: string;
      payload: GameFinishedPayload;
      matchRecord: MatchRecord;
    }
  | { ok: false; error: RoomError };

export interface MatchStartOutcome {
  roomId: string;
  room: RoomState;
  initialStates: Array<{ socketId: string | null; state: GamePersonalState }>;
}

export interface PendingOpponentRef {
  socketId: string;
  playerId: string;
  playerName: string;
  avatarColor: string;
  avatarIcon?: AvatarIconId;
}

export interface LeaveRoomResult {
  roomId: string;
  room: RoomState | null;
  forfeitFinished?: {
    winnerSocketId: string | null;
    payload: GameFinishedPayload;
  };
  cancelledQuickPlayOpponent?: PendingOpponentRef | null;
}

const EMOTE_COOLDOWN_MS = 600;
const CHAT_COOLDOWN_MS = 600;
const TIMER_NETWORK_GRACE_MS = 250;

export class RoomService {
  private readonly rooms = new Map<string, Room>();
  private readonly socketIndex = new Map<string, { roomId: string; playerId: string }>();
  private readonly turnTimers = new Map<string, NodeJS.Timeout>();
  private readonly botTimers = new Map<string, NodeJS.Timeout>();
  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();
  private readonly startTimers = new Map<string, NodeJS.Timeout>();
  private onAutoMoveHandler: ((outcome: MoveOutcome) => void) | null = null;
  private onMatchStartHandler: ((outcome: MatchStartOutcome) => void) | null = null;

  constructor(
    private readonly matchService: MatchService,
    private readonly disconnectGraceSeconds: number = DISCONNECT_FORFEIT_SECONDS,
    private readonly quickPlayCountdownSeconds: number = QUICK_PLAY_COUNTDOWN_SECONDS
  ) {}

  get activeRoomCount(): number {
    return this.rooms.size;
  }

  setAutoMoveHandler(handler: (outcome: MoveOutcome) => void): void {
    this.onAutoMoveHandler = handler;
  }

  setMatchStartHandler(handler: (outcome: MatchStartOutcome) => void): void {
    this.onMatchStartHandler = handler;
  }

  private clearStartTimer(roomId: string): void {
    const existing = this.startTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.startTimers.delete(roomId);
    }
  }

  private cancelPendingQuickPlay(
    roomId: string,
    leavingPlayerId: string
  ): { isCancelled: false } | { isCancelled: true; opponent: PendingOpponentRef | null } {
    const room = this.rooms.get(roomId);
    if (!room || room.gameMode !== 'quickplay' || room.status !== 'ready' || !this.startTimers.has(roomId)) {
      return { isCancelled: false };
    }

    this.clearStartTimer(roomId);
    const opponentPlayer = room.players.find((p) => p.id !== leavingPlayerId && !p.isBot && p.connected && p.socketId);
    const opponent: PendingOpponentRef | null = opponentPlayer?.socketId
      ? {
          socketId: opponentPlayer.socketId,
          playerId: opponentPlayer.id,
          playerName: opponentPlayer.name,
          avatarColor: opponentPlayer.avatarColor,
          avatarIcon: opponentPlayer.avatarIcon,
        }
      : null;

    for (const p of room.players) {
      if (p.socketId) {
        this.socketIndex.delete(p.socketId);
      }
    }
    this.rooms.delete(roomId);
    return { isCancelled: true, opponent };
  }

  private disconnectKey(roomId: string, playerId: string): string {
    return `${roomId}:${playerId}`;
  }

  private clearDisconnectTimer(roomId: string, playerId: string): void {
    const key = this.disconnectKey(roomId, playerId);
    const existing = this.disconnectTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.disconnectTimers.delete(key);
    }
  }

  private clearAllDisconnectTimersForRoom(roomId: string): void {
    const prefix = `${roomId}:`;
    for (const [key, timer] of this.disconnectTimers.entries()) {
      if (key.startsWith(prefix)) {
        clearTimeout(timer);
        this.disconnectTimers.delete(key);
      }
    }
  }

  private scheduleDisconnectForfeit(room: Room, player: RoomPlayer): string | null {
    if (room.status !== 'playing' || player.isBot) {
      return null;
    }

    const opponent = room.players.find((p) => p.id !== player.id);
    if (!opponent || !opponent.board || !player.board) {
      return null;
    }

    this.clearDisconnectTimer(room.roomId, player.id);
    const graceMs = this.disconnectGraceSeconds * 1000;
    const deadlineAt = new Date(Date.now() + graceMs).toISOString();
    player.forfeitDeadlineAt = deadlineAt;

    const key = this.disconnectKey(room.roomId, player.id);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(key);
      const currentRoom = this.rooms.get(room.roomId);
      if (!currentRoom || currentRoom.status !== 'playing') {
        return;
      }
      const disconnectedPlayer = currentRoom.players.find((p) => p.id === player.id);
      const winner = currentRoom.players.find((p) => p.id !== player.id);
      if (!disconnectedPlayer || disconnectedPlayer.connected || !winner) {
        return;
      }

      void this.finalizeMatch({
        room: currentRoom,
        winner,
        resultType: 'forfeit',
        simultaneousBingo: false,
      }).then(({ payload, matchRecord }) => {
        this.onAutoMoveHandler?.({
          ok: true,
          type: 'finished',
          roomId: currentRoom.roomId,
          payload,
          matchRecord,
        });
      });
    }, graceMs);

    timer.unref();
    this.disconnectTimers.set(key, timer);
    return deadlineAt;
  }

  private clearTurnTimer(roomId: string): void {
    const existing = this.turnTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.turnTimers.delete(roomId);
    }
  }

  private clearBotTimer(roomId: string): void {
    const existing = this.botTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.botTimers.delete(roomId);
    }
  }

  private scheduleBotTurnIfNeeded(room: Room): void {
    this.clearBotTimer(room.roomId);
    if (room.status !== 'playing' || !room.currentTurnPlayerId || !room.botDifficulty) {
      return;
    }
    const activePlayer = room.players.find((p) => p.id === room.currentTurnPlayerId);
    if (!activePlayer || !activePlayer.isBot || !activePlayer.board) {
      return;
    }

    const expectedMoveCount = room.calledNumbers.length;
    const difficulty = room.botDifficulty;
    const thinkDelayMs = 850 + Math.floor(Math.random() * 650);

    const timer = setTimeout(() => {
      this.botTimers.delete(room.roomId);
      const currentRoom = this.rooms.get(room.roomId);
      if (
        !currentRoom ||
        currentRoom.status !== 'playing' ||
        currentRoom.currentTurnPlayerId !== activePlayer.id ||
        currentRoom.calledNumbers.length !== expectedMoveCount
      ) {
        return;
      }

      const botPlayer = currentRoom.players.find((p) => p.id === activePlayer.id);
      if (!botPlayer || !botPlayer.board) {
        return;
      }

      const chosen = chooseBotMove(botPlayer.board, currentRoom.calledSet, difficulty);
      if (chosen === null) {
        return;
      }

      void this.selectNumber({
        roomId: currentRoom.roomId,
        playerId: botPlayer.id,
        number: chosen,
      }).then((outcome) => {
        if (outcome.ok) {
          this.onAutoMoveHandler?.(outcome);
        }
      });
    }, thinkDelayMs);

    timer.unref();
    this.botTimers.set(room.roomId, timer);
  }

  private scheduleTurnTimer(room: Room): void {
    this.clearTurnTimer(room.roomId);
    if (room.status !== 'playing' || !room.currentTurnPlayerId) {
      room.turnDeadlineAt = null;
      return;
    }

    const expectedPlayerId = room.currentTurnPlayerId;
    const expectedMoveCount = room.calledNumbers.length;
    const durationMs = room.turnDurationSeconds * 1000;
    room.turnDeadlineAt = new Date(Date.now() + durationMs).toISOString();

    const timer = setTimeout(() => {
      this.turnTimers.delete(room.roomId);
      const currentRoom = this.rooms.get(room.roomId);
      if (
        !currentRoom ||
        currentRoom.status !== 'playing' ||
        currentRoom.currentTurnPlayerId !== expectedPlayerId ||
        currentRoom.calledNumbers.length !== expectedMoveCount
      ) {
        return;
      }

      const autoNumber = pickRandomUncrossedNumber(currentRoom.calledSet);
      if (autoNumber === null) {
        return;
      }

      void this.selectNumber(
        {
          roomId: currentRoom.roomId,
          playerId: expectedPlayerId,
          number: autoNumber,
        },
        { autoPicked: true }
      ).then((outcome) => {
        if (outcome.ok) {
          this.onAutoMoveHandler?.(outcome);
        }
      });
    }, durationMs + TIMER_NETWORK_GRACE_MS);

    timer.unref();
    this.turnTimers.set(room.roomId, timer);
  }

  private toPublicPlayer(player: RoomPlayer): PlayerPublic {
    return {
      id: player.id,
      name: player.name,
      avatarColor: player.avatarColor,
      avatarIcon: player.avatarIcon,
      connected: player.connected,
      isHost: player.isHost,
      isBot: player.isBot,
      boardReady: player.boardReady,
    };
  }

  private toRoomState(room: Room): RoomState {
    return {
      roomId: room.roomId,
      status: room.status,
      hostId: room.hostId,
      players: room.players.map((p) => this.toPublicPlayer(p)),
      turnDurationSeconds: room.turnDurationSeconds,
      currentTurnPlayerId: room.currentTurnPlayerId,
      calledNumbers: [...room.calledNumbers],
      lastNumber: room.lastNumber,
      lastCalledByPlayerId: room.lastCalledByPlayerId,
      startedAt: room.startedAt,
      endedAt: room.endedAt,
    };
  }

  private toPersonalState(
    room: Room,
    player: RoomPlayer,
    newlyCompletedLines: LineId[] = [],
    autoPicked = false
  ): GamePersonalState {
    if (
      !player.board ||
      !room.currentTurnPlayerId ||
      !room.firstTurnPlayerId ||
      !room.startedAt ||
      !room.turnDeadlineAt
    ) {
      throw new Error('Cannot construct personal game state before match starts');
    }

    return {
      roomId: room.roomId,
      status: room.status,
      players: room.players.map((p) => this.toPublicPlayer(p)),
      turnDurationSeconds: room.turnDurationSeconds,
      turnDeadlineAt: room.turnDeadlineAt,
      autoPicked,
      currentTurnPlayerId: room.currentTurnPlayerId,
      firstTurnPlayerId: room.firstTurnPlayerId,
      calledNumbers: [...room.calledNumbers],
      lastNumber: room.lastNumber,
      lastCalledByPlayerId: room.lastCalledByPlayerId,
      startedAt: room.startedAt,
      // Strictly private — never expose opponent board, lines, or BINGO count during play
      myBoard: player.board,
      myCompletedLines: [...player.completedLines],
      myBingoCount: getBingoCount(player.completedLines),
      myNewlyCompletedLines: newlyCompletedLines,
      totalMoves: room.calledNumbers.length,
    };
  }

  private allocateRoomId(): string {
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode();
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate a unique room code');
  }

  private beginMatch(
    room: Room,
    options: { useDraftBoards: boolean }
  ): Array<{ socketId: string | null; state: GamePersonalState }> {
    const [p1, p2] = room.players;
    p1.board = options.useDraftBoards
      ? p1.draftBoard.map((row) => [...row])
      : generateRandomBoard();
    p2.board = options.useDraftBoards
      ? p2.draftBoard.map((row) => [...row])
      : generateRandomBoard();
    p1.completedLines = [];
    p2.completedLines = [];
    p1.boardReady = false;
    p2.boardReady = false;

    const firstTurnId = pickRandomFirstPlayer([p1.id, p2.id]);
    room.status = 'playing';
    room.firstTurnPlayerId = firstTurnId;
    room.currentTurnPlayerId = firstTurnId;
    room.calledNumbers = [];
    room.calledSet = new Set();
    room.lastNumber = null;
    room.lastCalledByPlayerId = null;
    room.startedAt = new Date().toISOString();
    room.endedAt = null;
    room.lastFinishedPayload = null;
    room.updatedAt = Date.now();

    this.scheduleTurnTimer(room);
    this.scheduleBotTurnIfNeeded(room);

    return room.players.map((p) => ({
      socketId: p.socketId,
      state: this.toPersonalState(room, p),
    }));
  }

  private async finalizeMatch(args: {
    room: Room;
    winner: RoomPlayer;
    resultType: MatchResultType;
    simultaneousBingo: boolean;
  }): Promise<{ payload: GameFinishedPayload; matchRecord: MatchRecord }> {
    const { room, winner, resultType, simultaneousBingo } = args;
    this.clearTurnTimer(room.roomId);
    this.clearBotTimer(room.roomId);
    this.clearStartTimer(room.roomId);
    this.clearAllDisconnectTimersForRoom(room.roomId);
    room.turnDeadlineAt = null;

    const [p1, p2] = room.players;
    const endedAt = new Date().toISOString();
    const startedMs = room.startedAt ? new Date(room.startedAt).getTime() : Date.now();
    const durationSeconds = Math.max(0, Math.round((new Date(endedAt).getTime() - startedMs) / 1000));
    const matchId = crypto.randomUUID();

    room.status = 'finished';
    room.endedAt = endedAt;
    room.currentTurnPlayerId = null;

    // Prepare fresh draft boards for any future rematch
    p1.draftBoard = generateRandomBoard();
    p2.draftBoard = generateRandomBoard();

    const revealedBoards: RevealedPlayerBoard[] = [p1, p2].map((p) => ({
      playerId: p.id,
      playerName: p.name,
      avatarColor: p.avatarColor,
      avatarIcon: p.avatarIcon,
      board: p.board!,
      completedLines: [...p.completedLines],
      bingoCount: getBingoCount(p.completedLines),
    }));

    const payload: GameFinishedPayload = {
      matchId,
      roomId: room.roomId,
      winnerId: winner.id,
      winnerName: winner.name,
      resultType,
      simultaneousBingo,
      totalMoves: room.calledNumbers.length,
      calledNumbers: [...room.calledNumbers],
      lastNumber: room.lastNumber,
      startedAt: room.startedAt ?? endedAt,
      endedAt,
      durationSeconds,
      players: room.players.map((p) => this.toPublicPlayer(p)),
      revealedBoards,
    };
    room.lastFinishedPayload = payload;

    const matchRecord: MatchRecord = {
      id: matchId,
      roomCode: room.roomId,
      gameMode: room.gameMode,
      botDifficulty: room.botDifficulty,
      turnDurationSeconds: room.turnDurationSeconds,
      player1Id: p1.id,
      player1Name: p1.name,
      player1AvatarColor: p1.avatarColor,
      player1IsBot: p1.isBot,
      player1BingoCount: getBingoCount(p1.completedLines),
      player2Id: p2.id,
      player2Name: p2.name,
      player2AvatarColor: p2.avatarColor,
      player2IsBot: p2.isBot,
      player2BingoCount: getBingoCount(p2.completedLines),
      winnerId: winner.id,
      winnerName: winner.name,
      resultType,
      simultaneousBingo,
      totalMoves: room.calledNumbers.length,
      calledNumbers: [...room.calledNumbers],
      player1Board: p1.board ? p1.board.map((r) => [...r]) : null,
      player2Board: p2.board ? p2.board.map((r) => [...r]) : null,
      startedAt: room.startedAt ?? endedAt,
      endedAt,
      durationSeconds,
    };

    await this.matchService.recordMatch(matchRecord);
    return { payload, matchRecord };
  }

  createRoom(args: {
    socketId: string;
    playerId: string;
    playerName: string;
    avatarColor?: string;
    avatarIcon?: AvatarIconId;
    turnDurationSeconds?: TurnDurationSeconds;
  }): { roomId: string; room: RoomState; draftBoard: Board } {
    this.detachSocket(args.socketId);
    const roomId = this.allocateRoomId();
    const draftBoard = generateRandomBoard();
    const host: RoomPlayer = {
      id: args.playerId,
      name: args.playerName,
      avatarColor: pickAvatarColor(args.avatarColor),
      avatarIcon: args.avatarIcon,
      socketId: args.socketId,
      connected: true,
      isHost: true,
      isBot: false,
      boardReady: false,
      draftBoard,
      board: null,
      completedLines: [],
      lastEmoteAt: 0,
      lastChatAt: 0,
    };
    const room: Room = {
      roomId,
      status: 'waiting',
      hostId: host.id,
      players: [host],
      gameMode: 'pvp',
      botDifficulty: null,
      turnDurationSeconds: args.turnDurationSeconds ?? DEFAULT_TURN_DURATION_SECONDS,
      turnDeadlineAt: null,
      firstTurnPlayerId: null,
      currentTurnPlayerId: null,
      calledNumbers: [],
      calledSet: new Set(),
      lastNumber: null,
      lastCalledByPlayerId: null,
      startedAt: null,
      endedAt: null,
      lastFinishedPayload: null,
      updatedAt: Date.now(),
    };
    this.rooms.set(roomId, room);
    this.socketIndex.set(args.socketId, { roomId, playerId: host.id });
    return { roomId, room: this.toRoomState(room), draftBoard };
  }

  joinRoom(args: {
    roomId: string;
    socketId: string;
    playerId: string;
    playerName: string;
    avatarColor?: string;
    avatarIcon?: AvatarIconId;
  }):
    | {
        ok: true;
        room: RoomState;
        draftBoard: Board | null;
        activeGame: GamePersonalState | null;
        finishedGame: GameFinishedPayload | null;
      }
    | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return {
        ok: false,
        error: { code: 'ROOM_NOT_FOUND', message: 'Room not found. Check the code and try again.' },
      };
    }

    const existing = room.players.find((p) => p.id === args.playerId);
    if (existing) {
      if (existing.socketId && existing.socketId !== args.socketId) {
        this.socketIndex.delete(existing.socketId);
      }
      existing.socketId = args.socketId;
      existing.connected = true;
      existing.forfeitDeadlineAt = null;
      existing.name = args.playerName;
      if (args.avatarIcon !== undefined) {
        existing.avatarIcon = args.avatarIcon;
      }
      this.clearDisconnectTimer(room.roomId, existing.id);
      room.updatedAt = Date.now();
      this.socketIndex.set(args.socketId, { roomId: room.roomId, playerId: existing.id });

      return {
        ok: true,
        room: this.toRoomState(room),
        draftBoard: room.status === 'playing' ? null : existing.draftBoard,
        activeGame: room.status === 'playing' ? this.toPersonalState(room, existing) : null,
        finishedGame: room.status === 'finished' ? room.lastFinishedPayload : null,
      };
    }

    if (room.players.length >= 2) {
      return { ok: false, error: { code: 'ROOM_FULL', message: 'This room already has 2 players.' } };
    }

    if (room.status === 'playing') {
      return {
        ok: false,
        error: { code: 'GAME_IN_PROGRESS', message: 'A match is already running in this room.' },
      };
    }

    const draftBoard = generateRandomBoard();
    const guest: RoomPlayer = {
      id: args.playerId,
      name: args.playerName,
      avatarColor: pickAvatarColor(args.avatarColor, room.players[0]?.avatarColor),
      avatarIcon: args.avatarIcon,
      socketId: args.socketId,
      connected: true,
      isHost: false,
      isBot: false,
      boardReady: false,
      draftBoard,
      board: null,
      completedLines: [],
      lastEmoteAt: 0,
      lastChatAt: 0,
    };
    room.players.push(guest);
    room.status = 'ready';
    room.updatedAt = Date.now();
    this.socketIndex.set(args.socketId, { roomId: room.roomId, playerId: guest.id });

    return {
      ok: true,
      room: this.toRoomState(room),
      draftBoard,
      activeGame: null,
      finishedGame: null,
    };
  }

  /**
   * Creates and immediately starts a Solo vs. AI Bot match.
   */
  createBotMatch(args: {
    socketId: string;
    playerId: string;
    playerName: string;
    avatarColor?: string;
    avatarIcon?: AvatarIconId;
    difficulty: BotDifficulty;
    turnDurationSeconds?: TurnDurationSeconds;
  }): { roomId: string; room: RoomState; initialState: GamePersonalState } {
    this.detachSocket(args.socketId);
    const roomId = this.allocateRoomId();
    const profile = BOT_PROFILES[args.difficulty];
    const humanColor = pickAvatarColor(args.avatarColor);
    const botColor =
      profile.color === humanColor ? pickAvatarColor(undefined, humanColor) : profile.color;

    const human: RoomPlayer = {
      id: args.playerId,
      name: args.playerName,
      avatarColor: humanColor,
      avatarIcon: args.avatarIcon,
      socketId: args.socketId,
      connected: true,
      isHost: true,
      isBot: false,
      boardReady: true,
      draftBoard: generateRandomBoard(),
      board: null,
      completedLines: [],
      lastEmoteAt: 0,
      lastChatAt: 0,
    };

    const bot: RoomPlayer = {
      id: profile.id,
      name: profile.name,
      avatarColor: botColor,
      avatarIcon: 'gamepad',
      socketId: null,
      connected: true,
      isHost: false,
      isBot: true,
      boardReady: true,
      draftBoard: generateRandomBoard(),
      board: null,
      completedLines: [],
      lastEmoteAt: 0,
      lastChatAt: 0,
    };

    const room: Room = {
      roomId,
      status: 'ready',
      hostId: human.id,
      players: [human, bot],
      gameMode: 'bot',
      botDifficulty: args.difficulty,
      turnDurationSeconds: args.turnDurationSeconds ?? DEFAULT_TURN_DURATION_SECONDS,
      turnDeadlineAt: null,
      firstTurnPlayerId: null,
      currentTurnPlayerId: null,
      calledNumbers: [],
      calledSet: new Set(),
      lastNumber: null,
      lastCalledByPlayerId: null,
      startedAt: null,
      endedAt: null,
      lastFinishedPayload: null,
      updatedAt: Date.now(),
    };

    this.rooms.set(roomId, room);
    this.socketIndex.set(args.socketId, { roomId, playerId: human.id });

    const initialStates = this.beginMatch(room, { useDraftBoards: false });
    const humanState = initialStates[0].state;
    return { roomId, room: this.toRoomState(room), initialState: humanState };
  }

  /**
   * Pairs two Quick Play matchmaking players into a fresh room and schedules a countdown before starting.
   */
  createMatchedRoom(
    playerA: { socketId: string; playerId: string; playerName: string; avatarColor?: string; avatarIcon?: AvatarIconId },
    playerB: { socketId: string; playerId: string; playerName: string; avatarColor?: string; avatarIcon?: AvatarIconId }
  ): {
    roomId: string;
    room: RoomState;
    startsAt: string;
    countdownSeconds: number;
  } {
    const colorA = pickAvatarColor(playerA.avatarColor);
    const created = this.createRoom({ ...playerA, avatarColor: colorA });
    const joined = this.joinRoom({
      roomId: created.roomId,
      socketId: playerB.socketId,
      playerId: playerB.playerId,
      playerName: playerB.playerName,
      avatarColor: pickAvatarColor(playerB.avatarColor, colorA),
      avatarIcon: playerB.avatarIcon,
    });

    if (!joined.ok) {
      throw new Error(`Failed to pair matched players: ${joined.error.message}`);
    }

    const room = this.rooms.get(created.roomId)!;
    room.gameMode = 'quickplay';

    const countdownSeconds = Math.max(1, Math.ceil(this.quickPlayCountdownSeconds));
    const delayMs = Math.max(0, Math.round(this.quickPlayCountdownSeconds * 1000));
    const startsAt = new Date(Date.now() + delayMs).toISOString();

    this.clearStartTimer(room.roomId);
    const timer = setTimeout(() => {
      this.startTimers.delete(room.roomId);
      const currentRoom = this.rooms.get(room.roomId);
      if (
        !currentRoom ||
        currentRoom.status !== 'ready' ||
        currentRoom.players.length !== 2 ||
        !currentRoom.players.every((p) => p.connected)
      ) {
        return;
      }

      const initialStates = this.beginMatch(currentRoom, { useDraftBoards: false });
      this.onMatchStartHandler?.({
        roomId: currentRoom.roomId,
        room: this.toRoomState(currentRoom),
        initialStates,
      });
    }, delayMs);

    timer.unref();
    this.startTimers.set(room.roomId, timer);

    return {
      roomId: room.roomId,
      room: this.toRoomState(room),
      startsAt,
      countdownSeconds,
    };
  }

  reshuffleDraftBoard(args: {
    roomId: string;
    playerId: string;
  }): { ok: true; draftBoard: Board; room: RoomState } | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (room.status === 'playing') {
      return { ok: false, error: { code: 'ALREADY_PLAYING', message: 'Cannot shuffle after match starts.' } };
    }
    const player = room.players.find((p) => p.id === args.playerId);
    if (!player) {
      return { ok: false, error: { code: 'NOT_PARTICIPANT', message: 'You are not in this room.' } };
    }

    player.draftBoard = generateRandomBoard();
    player.boardReady = false;
    room.updatedAt = Date.now();
    return { ok: true, draftBoard: player.draftBoard, room: this.toRoomState(room) };
  }

  swapDraftBoardCells(args: {
    roomId: string;
    playerId: string;
    from: CellCoord;
    to: CellCoord;
  }): { ok: true; draftBoard: Board; room: RoomState } | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (room.status === 'playing') {
      return { ok: false, error: { code: 'ALREADY_PLAYING', message: 'Cannot edit board after match starts.' } };
    }
    const player = room.players.find((p) => p.id === args.playerId);
    if (!player) {
      return { ok: false, error: { code: 'NOT_PARTICIPANT', message: 'You are not in this room.' } };
    }

    player.draftBoard = swapBoardCells(player.draftBoard, args.from, args.to);
    player.boardReady = false;
    room.updatedAt = Date.now();
    return { ok: true, draftBoard: player.draftBoard, room: this.toRoomState(room) };
  }

  setBoardReady(args: {
    roomId: string;
    playerId: string;
    ready: boolean;
  }): { ok: true; room: RoomState } | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (room.status === 'playing') {
      return { ok: false, error: { code: 'ALREADY_PLAYING', message: 'Match already started.' } };
    }
    const player = room.players.find((p) => p.id === args.playerId);
    if (!player) {
      return { ok: false, error: { code: 'NOT_PARTICIPANT', message: 'You are not in this room.' } };
    }

    player.boardReady = args.ready;
    room.updatedAt = Date.now();
    return { ok: true, room: this.toRoomState(room) };
  }

  setTurnDuration(args: {
    roomId: string;
    playerId: string;
    turnDurationSeconds: TurnDurationSeconds;
  }): { ok: true; room: RoomState } | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (room.hostId !== args.playerId) {
      return { ok: false, error: { code: 'NOT_HOST', message: 'Only the host can change the turn timer.' } };
    }
    if (room.status === 'playing') {
      return { ok: false, error: { code: 'ALREADY_PLAYING', message: 'Cannot change timer mid-match.' } };
    }

    room.turnDurationSeconds = args.turnDurationSeconds;
    room.updatedAt = Date.now();
    return { ok: true, room: this.toRoomState(room) };
  }

  startGame(args: {
    roomId: string;
    playerId: string;
  }):
    | { ok: true; room: RoomState; initialStates: Array<{ socketId: string | null; state: GamePersonalState }> }
    | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (room.hostId !== args.playerId) {
      return { ok: false, error: { code: 'NOT_HOST', message: 'Only the room host can start the match.' } };
    }
    if (room.players.length < 2) {
      return { ok: false, error: { code: 'NEED_TWO_PLAYERS', message: 'Waiting for another player to join.' } };
    }
    if (room.status === 'playing') {
      return { ok: false, error: { code: 'ALREADY_PLAYING', message: 'Game is already in progress.' } };
    }
    if (this.startTimers.has(room.roomId)) {
      return { ok: false, error: { code: 'MATCH_STARTING', message: 'Match countdown is already running.' } };
    }

    const initialStates = this.beginMatch(room, { useDraftBoards: true });
    return { ok: true, room: this.toRoomState(room), initialStates };
  }

  rematch(args: {
    roomId: string;
    playerId: string;
  }):
    | { ok: true; room: RoomState; initialStates: Array<{ socketId: string | null; state: GamePersonalState }> }
    | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (!room.players.some((p) => p.id === args.playerId)) {
      return { ok: false, error: { code: 'NOT_PARTICIPANT', message: 'You are not in this room.' } };
    }
    if (room.players.length < 2) {
      return {
        ok: false,
        error: { code: 'NEED_TWO_PLAYERS', message: 'Both players must be present for a rematch.' },
      };
    }
    if (room.status === 'playing') {
      return { ok: false, error: { code: 'ALREADY_PLAYING', message: 'Match is already active.' } };
    }

    const initialStates = this.beginMatch(room, { useDraftBoards: false });
    return { ok: true, room: this.toRoomState(room), initialStates };
  }

  sendEmote(args: {
    roomId: string;
    playerId: string;
    emoteId: EmoteId;
  }): { ok: true; emote: GameEmoteBroadcast } | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    const sender = room.players.find((p) => p.id === args.playerId);
    if (!sender) {
      return { ok: false, error: { code: 'NOT_PARTICIPANT', message: 'You are not in this room.' } };
    }

    const now = Date.now();
    if (now - sender.lastEmoteAt < EMOTE_COOLDOWN_MS) {
      return { ok: false, error: { code: 'RATE_LIMITED', message: 'Slow down! Wait a moment.' } };
    }
    sender.lastEmoteAt = now;

    const option = EMOTE_OPTIONS.find((e) => e.id === args.emoteId) ?? EMOTE_OPTIONS[0];
    return {
      ok: true,
      emote: {
        id: crypto.randomUUID(),
        roomId: room.roomId,
        senderId: sender.id,
        senderName: sender.name,
        senderColor: sender.avatarColor,
        emoteId: option.id,
        emoji: option.emoji,
        label: option.label,
        sentAt: new Date(now).toISOString(),
      },
    };
  }

  sendQuickChat(args: {
    roomId: string;
    playerId: string;
    chatId: QuickChatId;
  }): { ok: true; chat: RoomChatBroadcast } | { ok: false; error: RoomError } {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    const sender = room.players.find((p) => p.id === args.playerId);
    if (!sender) {
      return { ok: false, error: { code: 'NOT_PARTICIPANT', message: 'You are not in this room.' } };
    }

    const now = Date.now();
    if (now - sender.lastChatAt < CHAT_COOLDOWN_MS) {
      return { ok: false, error: { code: 'RATE_LIMITED', message: 'Hold on a moment before sending another message.' } };
    }

    const option = QUICK_CHAT_OPTIONS.find((c) => c.id === args.chatId);
    if (!option) {
      return { ok: false, error: { code: 'INVALID_CHAT', message: 'Unknown quick chat message.' } };
    }

    sender.lastChatAt = now;
    return {
      ok: true,
      chat: {
        id: crypto.randomUUID(),
        roomId: room.roomId,
        senderId: sender.id,
        senderName: sender.name,
        senderColor: sender.avatarColor,
        senderIcon: sender.avatarIcon,
        chatId: option.id,
        text: option.text,
        sentAt: new Date(now).toISOString(),
      },
    };
  }

  async selectNumber(
    args: { roomId: string; playerId: string; number: number },
    options: { autoPicked?: boolean } = {}
  ): Promise<MoveOutcome> {
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { ok: false, error: { code: 'ROOM_NOT_FOUND', message: 'Room not found.' } };
    }
    if (room.status !== 'playing') {
      return { ok: false, error: { code: 'NOT_PLAYING', message: 'No active game in this room.' } };
    }
    if (room.currentTurnPlayerId !== args.playerId) {
      return { ok: false, error: { code: 'NOT_YOUR_TURN', message: "Wait for your opponent's move." } };
    }
    if (room.calledSet.has(args.number)) {
      return {
        ok: false,
        error: { code: 'ALREADY_CALLED', message: `Number ${args.number} is already crossed.` },
      };
    }

    const [p1, p2] = room.players;
    if (!p1.board || !p2.board) {
      return { ok: false, error: { code: 'BOARD_MISSING', message: 'Game boards are not initialized.' } };
    }

    room.calledNumbers.push(args.number);
    room.calledSet.add(args.number);
    room.lastNumber = args.number;
    room.lastCalledByPlayerId = args.playerId;
    room.updatedAt = Date.now();

    const prevP1 = new Set(p1.completedLines);
    const prevP2 = new Set(p2.completedLines);
    const nextP1Lines = detectCompletedLines(p1.board, room.calledSet);
    const nextP2Lines = detectCompletedLines(p2.board, room.calledSet);
    const newP1Lines = nextP1Lines.filter((l) => !prevP1.has(l));
    const newP2Lines = nextP2Lines.filter((l) => !prevP2.has(l));

    p1.completedLines = nextP1Lines;
    p2.completedLines = nextP2Lines;

    const winnerResult = resolveWinner({
      callerId: args.playerId,
      player1Id: p1.id,
      player1Lines: nextP1Lines,
      player2Id: p2.id,
      player2Lines: nextP2Lines,
    });

    if (winnerResult) {
      const winner = room.players.find((p) => p.id === winnerResult.winnerId)!;
      const { payload, matchRecord } = await this.finalizeMatch({
        room,
        winner,
        resultType: 'win',
        simultaneousBingo: winnerResult.simultaneousBingo,
      });

      return {
        ok: true,
        type: 'finished',
        roomId: room.roomId,
        payload,
        matchRecord,
      };
    }

    room.currentTurnPlayerId = args.playerId === p1.id ? p2.id : p1.id;
    this.scheduleTurnTimer(room);
    this.scheduleBotTurnIfNeeded(room);

    const autoPicked = Boolean(options.autoPicked);
    return {
      ok: true,
      type: 'updated',
      roomId: room.roomId,
      updates: [
        { socketId: p1.socketId, state: this.toPersonalState(room, p1, newP1Lines, autoPicked) },
        { socketId: p2.socketId, state: this.toPersonalState(room, p2, newP2Lines, autoPicked) },
      ],
    };
  }

  async leaveRoom(args: {
    roomId: string;
    playerId: string;
    socketId: string;
  }): Promise<LeaveRoomResult> {
    this.socketIndex.delete(args.socketId);
    const room = this.rooms.get(args.roomId.toUpperCase());
    if (!room) {
      return { roomId: args.roomId, room: null };
    }

    const pendingCancelled = this.cancelPendingQuickPlay(room.roomId, args.playerId);
    if (pendingCancelled.isCancelled) {
      return {
        roomId: room.roomId,
        room: null,
        cancelledQuickPlayOpponent: pendingCancelled.opponent,
      };
    }

    const playerIdx = room.players.findIndex((p) => p.id === args.playerId);
    if (playerIdx === -1) {
      return { roomId: room.roomId, room: this.toRoomState(room) };
    }

    let forfeitFinished: LeaveRoomResult['forfeitFinished'];
    if (
      room.status === 'playing' &&
      room.players.length === 2 &&
      room.players[0].board &&
      room.players[1].board
    ) {
      const winner = room.players.find((p) => p.id !== args.playerId)!;
      const { payload } = await this.finalizeMatch({
        room,
        winner,
        resultType: 'forfeit',
        simultaneousBingo: false,
      });
      forfeitFinished = { winnerSocketId: winner.socketId, payload };
    }

    room.players.splice(playerIdx, 1);
    room.updatedAt = Date.now();

    const anyHumansLeft = room.players.some((p) => !p.isBot);
    if (room.players.length === 0 || !anyHumansLeft) {
      this.clearTurnTimer(room.roomId);
      this.clearBotTimer(room.roomId);
      this.clearStartTimer(room.roomId);
      this.rooms.delete(room.roomId);
      return { roomId: room.roomId, room: null, forfeitFinished };
    }

    room.players[0].isHost = true;
    room.hostId = room.players[0].id;

    if (room.status === 'ready') {
      room.status = 'waiting';
      room.currentTurnPlayerId = null;
      room.firstTurnPlayerId = null;
      room.turnDeadlineAt = null;
      room.calledNumbers = [];
      room.calledSet = new Set();
      room.lastNumber = null;
      room.lastCalledByPlayerId = null;
      room.startedAt = null;
      room.players[0].board = null;
      room.players[0].completedLines = [];
    }

    return { roomId: room.roomId, room: this.toRoomState(room), forfeitFinished };
  }

  detachSocket(socketId: string): {
    roomId: string;
    playerId: string;
    room: RoomState;
    forfeitDeadlineAt: string | null;
    cancelledQuickPlayOpponent?: PendingOpponentRef | null;
  } | null {
    const ref = this.socketIndex.get(socketId);
    if (!ref) {
      return null;
    }
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(ref.roomId);
    if (!room) {
      return null;
    }
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) {
      return null;
    }

    if (player.socketId === socketId) {
      const pendingCancelled = this.cancelPendingQuickPlay(room.roomId, player.id);
      if (pendingCancelled.isCancelled) {
        player.socketId = null;
        player.connected = false;
        return {
          roomId: room.roomId,
          playerId: player.id,
          room: this.toRoomState(room),
          forfeitDeadlineAt: null,
          cancelledQuickPlayOpponent: pendingCancelled.opponent,
        };
      }
    }

    let forfeitDeadlineAt: string | null = null;
    if (player.socketId === socketId) {
      player.socketId = null;
      player.connected = false;
      room.updatedAt = Date.now();
      forfeitDeadlineAt = this.scheduleDisconnectForfeit(room, player);
    }
    return {
      roomId: room.roomId,
      playerId: player.id,
      room: this.toRoomState(room),
      forfeitDeadlineAt,
    };
  }

  cleanupStaleRooms(maxAgeMs = SERVER_CONSTANTS.STALE_ROOM_MAX_AGE_MS): void {
    const now = Date.now();
    for (const [id, room] of this.rooms.entries()) {
      const anyConnected = room.players.some((p) => !p.isBot && p.connected);
      if (!anyConnected && now - room.updatedAt > maxAgeMs) {
        this.clearTurnTimer(id);
        this.clearBotTimer(id);
        this.clearStartTimer(id);
        this.clearAllDisconnectTimersForRoom(id);
        this.rooms.delete(id);
      }
    }
  }

  disposeAllTimers(): void {
    for (const timer of this.turnTimers.values()) {
      clearTimeout(timer);
    }
    this.turnTimers.clear();
    for (const timer of this.botTimers.values()) {
      clearTimeout(timer);
    }
    this.botTimers.clear();
    for (const timer of this.startTimers.values()) {
      clearTimeout(timer);
    }
    this.startTimers.clear();
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
  }
}
