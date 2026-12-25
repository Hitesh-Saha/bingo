import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MatchRecord, formatDuration } from '@bingo/contracts';
import { COLORS } from '@/theme/colors';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { tapHaptic } from '@/utils/haptics';

interface HistoryCardProps {
  match: MatchRecord;
  myPlayerId: string;
  onPressReplay?: () => void;
}

function formatPlayedAt(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function HistoryCard({ match, myPlayerId, onPressReplay }: HistoryCardProps) {
  const p1Won = match.winnerId === match.player1Id;
  const p2Won = match.winnerId === match.player2Id;
  const isParticipant =
    match.player1Id === myPlayerId || match.player2Id === myPlayerId;
  const iWon = isParticipant && match.winnerId === myPlayerId;
  const canReplay = Boolean(
    onPressReplay &&
      match.player1Board &&
      match.player2Board &&
      match.calledNumbers.length > 0
  );

  return (
    <View
      style={[
        styles.card,
        iWon && styles.cardWin,
      ]}
    >
      {/* Top metadata row */}
      <View style={styles.metaRow}>
        <View style={styles.badgesLeft}>
          <View style={styles.roomBadge}>
            <Text style={styles.roomBadgeText}>
              {match.gameMode === 'bot'
                ? `BOT${match.botDifficulty ? ` • ${match.botDifficulty.toUpperCase()}` : ''}`
                : match.gameMode === 'quickplay'
                ? 'QUICK PLAY'
                : `ROOM ${match.roomCode}`}
            </Text>
          </View>
          <View style={styles.scoreBadge}>
            <Text style={styles.scoreBadgeText}>
              {match.player1BingoCount} – {match.player2BingoCount}
            </Text>
          </View>
        </View>
        <Text style={styles.dateText}>{formatPlayedAt(match.endedAt)}</Text>
      </View>

      {/* VS matchup */}
      <View style={styles.matchupRow}>
        <View style={styles.playerCol}>
          <AvatarBadge
            name={match.player1Name}
            color={match.player1AvatarColor}
            size={44}
            isWinner={p1Won}
          />
          <Text style={[styles.playerName, p1Won && styles.winnerName]} numberOfLines={1}>
            {match.player1Name}
          </Text>
          {p1Won && <Text style={styles.winnerTag}>WINNER</Text>}
        </View>

        <View style={styles.vsBadge}>
          <Text style={styles.vsText}>VS</Text>
        </View>

        <View style={styles.playerCol}>
          <AvatarBadge
            name={match.player2Name}
            color={match.player2AvatarColor}
            size={44}
            isWinner={p2Won}
          />
          <Text style={[styles.playerName, p2Won && styles.winnerName]} numberOfLines={1}>
            {match.player2Name}
          </Text>
          {p2Won && <Text style={styles.winnerTag}>WINNER</Text>}
        </View>
      </View>

      {/* Bottom stats pills */}
      <View style={styles.statsRow}>
        <View style={styles.statPill}>
          <Ionicons name="time-outline" size={14} color={COLORS.gold} />
          <Text style={styles.statText}>{formatDuration(match.durationSeconds)}</Text>
        </View>

        <View style={styles.statPill}>
          <Ionicons name="apps-outline" size={14} color={COLORS.emeraldBright} />
          <Text style={styles.statText}>{match.totalMoves} moves</Text>
        </View>

        {match.resultType === 'forfeit' && (
          <View style={[styles.statPill, styles.clutchPill]}>
            <Ionicons name="flag" size={12} color="#FFFFFF" />
            <Text style={styles.clutchText}>FORFEIT</Text>
          </View>
        )}

        {match.simultaneousBingo && (
          <View style={[styles.statPill, styles.clutchPill]}>
            <Ionicons name="flash" size={13} color="#FFFFFF" />
            <Text style={styles.clutchText}>CLUTCH</Text>
          </View>
        )}

        {canReplay && (
          <Pressable
            onPress={() => {
              tapHaptic();
              onPressReplay?.();
            }}
            style={styles.replayPill}
          >
            <Ionicons name="play-circle" size={14} color={COLORS.gold} />
            <Text style={styles.replayText}>REPLAY</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    padding: 15,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  cardWin: {
    borderColor: 'rgba(255, 212, 59, 0.55)',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scoreBadge: {
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  scoreBadgeText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  roomBadge: {
    backgroundColor: COLORS.panelInset,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  roomBadgeText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  dateText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  matchupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playerCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  playerName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  winnerName: {
    color: COLORS.gold,
  },
  winnerTag: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  vsBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '900',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.panelInset,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  clutchPill: {
    backgroundColor: COLORS.coral,
  },
  clutchText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  replayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 59, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  replayText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
