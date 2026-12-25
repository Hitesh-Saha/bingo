import { initClient } from '@ts-rest/core';
import { bingoContract } from '@bingo/contracts';
import { SERVER_URL } from '@/config/env';

export const apiClient = initClient(bingoContract, {
  baseUrl: SERVER_URL,
  baseHeaders: {
    'Content-Type': 'application/json',
  },
});
