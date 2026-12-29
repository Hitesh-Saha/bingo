import {
  BoardThemeId,
  PlayerThemeProfile as ContractPlayerThemeProfile,
} from '@bingo/contracts';
import { apiClient } from '@/services/api';

export interface PlayerThemeProfile extends ContractPlayerThemeProfile {
  storage: 'supabase' | 'memory';
}

export async function fetchPlayerThemes(playerId: string): Promise<PlayerThemeProfile | null> {
  if (!playerId) return null;
  const res = await apiClient.getPlayerThemes({ params: { playerId } });
  if (res.status !== 200) return null;
  return res.body;
}

export async function savePlayerBoardTheme(
  playerId: string,
  selectedBoardTheme: BoardThemeId
): Promise<
  | { ok: true; profile: PlayerThemeProfile }
  | { ok: false; code?: string; error: string }
> {
  const res = await apiClient.selectPlayerTheme({
    params: { playerId },
    body: { selectedBoardTheme },
  });

  if (res.status !== 200) {
    return {
      ok: false,
      code: res.status === 403 ? res.body.code : undefined,
      error: res.status === 403 || res.status === 500 ? res.body.error : 'Failed to save board theme.',
    };
  }

  return { ok: true, profile: res.body };
}
