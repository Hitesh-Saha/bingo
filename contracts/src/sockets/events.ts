export const SOCKET_EVENTS = {
  // Client -> Server
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_START: 'room:start',
  ROOM_REMATCH: 'room:rematch',
  ROOM_LEAVE: 'room:leave',
  ROOM_RESHUFFLE_BOARD: 'room:reshuffleBoard',
  ROOM_SWAP_CELLS: 'room:swapCells',
  ROOM_SET_READY: 'room:setReady',
  ROOM_SET_TURN_TIMER: 'room:setTurnTimer',
  GAME_SELECT_NUMBER: 'game:selectNumber',
  GAME_SEND_EMOTE: 'game:sendEmote',
  BOT_CREATE: 'bot:create',
  QUEUE_JOIN: 'queue:join',
  QUEUE_LEAVE: 'queue:leave',

  // Server -> Client
  ROOM_UPDATED: 'room:updated',
  ROOM_DRAFT_BOARD: 'room:draftBoard',
  GAME_STARTED: 'game:started',
  GAME_UPDATED: 'game:updated',
  GAME_FINISHED: 'game:finished',
  GAME_EMOTE: 'game:emote',
  QUEUE_MATCHED: 'queue:matched',
  PLAYER_CONNECTION_CHANGED: 'player:connectionChanged',
  ERROR_EVENT: 'error:event',
} as const;
