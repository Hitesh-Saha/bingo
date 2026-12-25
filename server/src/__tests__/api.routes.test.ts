import http from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app';
import { InMemoryMatchRepository, MatchRepository } from '../repositories/match.repository';
import { MatchService } from '../services/match.service';
import { RoomService } from '../services/room.service';

describe('REST API routes (ts-rest + Express)', () => {
  let server: http.Server;
  let baseUrl: string;
  let repo: InMemoryMatchRepository;
  let roomService: RoomService;

  before(async () => {
    repo = new InMemoryMatchRepository();
    const matchService = new MatchService(repo);
    roomService = new RoomService(matchService);

    await repo.saveMatch({
      id: 'match-api-1',
      roomCode: 'AB23CD',
      gameMode: 'pvp',
      botDifficulty: null,
      turnDurationSeconds: 20,
      player1Id: 'alice_id',
      player1Name: 'Alice',
      player1AvatarColor: '#FF5A5F',
      player1IsBot: false,
      player1BingoCount: 5,
      player2Id: 'bob_id',
      player2Name: 'Bob',
      player2AvatarColor: '#3B82F6',
      player2IsBot: false,
      player2BingoCount: 2,
      winnerId: 'alice_id',
      winnerName: 'Alice',
      resultType: 'win',
      simultaneousBingo: false,
      totalMoves: 14,
      calledNumbers: [1, 2, 3, 4, 5],
      player1Board: null,
      player2Board: null,
      startedAt: '2026-01-01T10:00:00.000Z',
      endedAt: '2026-01-01T10:00:40.000Z',
      durationSeconds: 40,
    });

    const app = createApp(matchService, roomService);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    roomService.disposeAllTimers();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('GET /api/health returns ok and memory storage metadata', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; storage: string; activeRooms: number };
    assert.equal(body.status, 'ok');
    assert.equal(body.storage, 'memory');
    assert.equal(body.activeRooms, 0);
  });

  it('GET /api/history returns matches and supports playerId filter', async () => {
    const res = await fetch(`${baseUrl}/api/history?playerId=alice_id&limit=10`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { matches: Array<{ id: string }> };
    assert.equal(body.matches.length, 1);
    assert.equal(body.matches[0].id, 'match-api-1');

    const empty = await fetch(`${baseUrl}/api/history?playerId=nobody&limit=10`);
    assert.equal(empty.status, 200);
    const emptyBody = (await empty.json()) as { matches: Array<{ id: string }> };
    assert.equal(emptyBody.matches.length, 0);
  });

  it('GET /api/history/:id returns 200 for existing match and 404 for missing', async () => {
    const found = await fetch(`${baseUrl}/api/history/match-api-1`);
    assert.equal(found.status, 200);
    const foundBody = (await found.json()) as { match: { id: string } };
    assert.equal(foundBody.match.id, 'match-api-1');

    const missing = await fetch(`${baseUrl}/api/history/missing-id`);
    assert.equal(missing.status, 404);
  });

  it('GET /api/stats/:playerId and /api/leaderboard return computed data', async () => {
    const statsRes = await fetch(`${baseUrl}/api/stats/alice_id`);
    assert.equal(statsRes.status, 200);
    const statsBody = (await statsRes.json()) as { stats: { wins: number; achievements: string[] } };
    assert.equal(statsBody.stats.wins, 1);
    assert.ok(statsBody.stats.achievements.includes('speed_demon'));

    const lbRes = await fetch(`${baseUrl}/api/leaderboard?sortBy=wins&limit=10&includeBots=false`);
    assert.equal(lbRes.status, 200);
    const lbBody = (await lbRes.json()) as { entries: Array<{ playerId: string }> };
    assert.equal(lbBody.entries[0].playerId, 'alice_id');
  });

  it('returns 404 JSON on unknown routes', async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'NOT_FOUND');
  });

  it('returns 500 JSON when repository throws', async () => {
    const throwingRepo: MatchRepository = {
      mode: 'memory',
      async saveMatch() {},
      async listMatches() {
        throw new Error('Repo failure');
      },
      async getMatchById() {
        throw new Error('Repo failure');
      },
      async getLeaderboard() {
        throw new Error('Repo failure');
      },
    };
    const errRoomService = new RoomService(new MatchService(throwingRepo));
    const errServer = http.createServer(createApp(new MatchService(throwingRepo), errRoomService));
    await new Promise<void>((resolve) => errServer.listen(0, '127.0.0.1', resolve));
    const addr = errServer.address() as AddressInfo;
    try {
      const r1 = await fetch(`http://127.0.0.1:${addr.port}/api/history`);
      assert.equal(r1.status, 500);
      const r2 = await fetch(`http://127.0.0.1:${addr.port}/api/history/x`);
      assert.equal(r2.status, 500);
      const r3 = await fetch(`http://127.0.0.1:${addr.port}/api/stats/x`);
      assert.equal(r3.status, 500);
      const r4 = await fetch(`http://127.0.0.1:${addr.port}/api/leaderboard`);
      assert.equal(r4.status, 500);
    } finally {
      errRoomService.disposeAllTimers();
      await new Promise<void>((resolve) => errServer.close(() => resolve()));
    }
  });
});
