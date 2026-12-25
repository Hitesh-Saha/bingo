const Module = require('node:module');
const path = require('node:path');

const storageMap = new Map();
const hapticCalls = [];
const audioPlayers = [];

const testMocks = {
  storageMap,
  hapticCalls,
  audioPlayers,
  platform: { OS: 'ios' },
  expoConfig: { hostUri: undefined },
  reset() {
    storageMap.clear();
    hapticCalls.length = 0;
    audioPlayers.length = 0;
    testMocks.platform.OS = 'ios';
    testMocks.expoConfig.hostUri = undefined;
  },
};

globalThis.__BINGO_TEST_MOCKS__ = testMocks;

const asyncStorageMock = {
  async getItem(key) {
    return storageMap.has(key) ? storageMap.get(key) : null;
  },
  async setItem(key, value) {
    storageMap.set(key, String(value));
  },
  async removeItem(key) {
    storageMap.delete(key);
  },
};

const hapticsMock = {
  ImpactFeedbackStyle: { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' },
  NotificationFeedbackType: { Success: 'Success', Error: 'Error', Warning: 'Warning' },
  async impactAsync(style) {
    hapticCalls.push({ fn: 'impactAsync', arg: style });
  },
  async notificationAsync(type) {
    hapticCalls.push({ fn: 'notificationAsync', arg: type });
  },
};

const audioMock = {
  async setAudioModeAsync() {},
  createAudioPlayer(source) {
    const player = {
      source,
      volume: 1,
      played: 0,
      seeks: 0,
      async seekTo() {
        player.seeks += 1;
      },
      play() {
        player.played += 1;
      },
    };
    audioPlayers.push(player);
    return player;
  },
};

const distRoot = path.resolve(__dirname, '..', '.test-dist');
const origLoad = Module._load;

Module._load = function (request, parent, isMain) {
  if (request === '@react-native-async-storage/async-storage') {
    return asyncStorageMock;
  }
  if (request === 'react-native') {
    return { Platform: testMocks.platform };
  }
  if (request === 'expo-constants') {
    return { expoConfig: testMocks.expoConfig };
  }
  if (request === 'expo-haptics') {
    return hapticsMock;
  }
  if (request === 'expo-audio') {
    return audioMock;
  }
  if (request.endsWith('.wav')) {
    return 1;
  }
  if (request.startsWith('@/')) {
    const mapped = path.join(distRoot, request.slice(2));
    return origLoad.call(this, mapped, parent, isMain);
  }
  return origLoad.call(this, request, parent, isMain);
};
