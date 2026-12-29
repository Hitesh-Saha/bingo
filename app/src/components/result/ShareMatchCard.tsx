import { useRef, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import {
  ACHIEVEMENT_DEFINITIONS,
  AchievementId,
  GameFinishedPayload,
  formatDuration,
} from '@bingo/contracts';
import { BingoGrid } from '@/components/game/BingoGrid';
import { BingoHeader } from '@/components/game/BingoHeader';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { COLORS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

interface ShareMatchCardProps {
  finishedGame: GameFinishedPayload;
  myPlayerId: string;
  unlockedBadgeIds?: readonly string[];
}

/**
 * Renders a sleek offscreen/compact shareable victory card captured via
 * react-native-view-shot and shared to WhatsApp / Instagram Stories via expo-sharing.
 */
export function ShareMatchCard({
  finishedGame,
  myPlayerId,
  unlockedBadgeIds = [],
}: ShareMatchCardProps) {
  const shotRef = useRef<{ capture?: () => Promise<string> } | null>(null);
  const [sharing, setSharing] = useState(false);

  const iWon = finishedGame.winnerId === myPlayerId;
  const latestBadge = ACHIEVEMENT_DEFINITIONS.find((b) =>
    unlockedBadgeIds.includes(b.id as AchievementId)
  );

  const handleShare = async () => {
    tapHaptic();
    setSharing(true);
    try {
      if (Platform.OS === 'web') {
        await Share.share({
          message: `BINGO Duel ${iWon ? 'VICTORY!' : 'MATCH'} — ${finishedGame.winnerName} won in ${finishedGame.totalMoves} moves (${formatDuration(finishedGame.durationSeconds)})! Room ${finishedGame.roomId}`,
        });
        return;
      }

      const uri = await shotRef.current?.capture?.();
      if (!uri) {
        throw new Error('Could not generate share card image.');
      }
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share your BINGO match!',
        });
      } else {
        await Share.share({
          url: uri,
          message: `BINGO Duel — ${finishedGame.winnerName} won in ${finishedGame.totalMoves} moves!`,
        });
      }
    } catch {
      errorHaptic();
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <ArcadeButton
        label="Share Match Card"
        variant="amber"
        size="md"
        loading={sharing}
        icon={<Ionicons name="share-social" size={18} color="#FFFFFF" />}
        onPress={() => void handleShare()}
      />

      {/* Rendered capture target (visible cleanly below or captured offscreen) */}
      <View style={styles.hiddenWrap} pointerEvents="none">
        <ViewShot
          ref={shotRef as React.RefObject<never>}
          options={{ format: 'png', quality: 0.95 }}
        >
          <View style={styles.card}>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>BINGO DUEL</Text>
              <Text style={styles.roomBadge}>#{finishedGame.roomId}</Text>
            </View>

            <Text style={[styles.headline, { color: iWon ? COLORS.gold : COLORS.coral }]}>
              {iWon ? 'VICTORY!' : `${finishedGame.winnerName} WON!`}
            </Text>

            <View style={styles.metrics}>
              <View style={styles.metric}>
                <Text style={styles.metricVal}>{finishedGame.totalMoves}</Text>
                <Text style={styles.metricLbl}>MOVES</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricVal}>{formatDuration(finishedGame.durationSeconds)}</Text>
                <Text style={styles.metricLbl}>TIME</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricVal}>
                  {finishedGame.simultaneousBingo ? 'CLUTCH' : finishedGame.resultType.toUpperCase()}
                </Text>
                <Text style={styles.metricLbl}>FINISH</Text>
              </View>
            </View>

            <View style={styles.boardsRow}>
              {finishedGame.revealedBoards.map((entry) => {
                const isWinner = entry.playerId === finishedGame.winnerId;
                return (
                  <View key={entry.playerId} style={styles.boardCol}>
                    <View style={styles.playerHeader}>
                      <AvatarBadge
                        name={entry.playerName}
                        color={entry.avatarColor}
                        icon={entry.avatarIcon}
                        size={26}
                        isWinner={isWinner}
                      />
                      <Text style={styles.playerName} numberOfLines={1}>
                        {entry.playerName}
                      </Text>
                    </View>
                    <BingoHeader
                      bingoCount={entry.bingoCount}
                      showPrivacyNote={false}
                      compact
                    />
                    <BingoGrid
                      board={entry.board}
                      calledNumbers={finishedGame.calledNumbers}
                      completedLines={entry.completedLines}
                      lastNumber={finishedGame.lastNumber}
                      interactive={false}
                      compact
                    />
                  </View>
                );
              })}
            </View>

            {latestBadge && (
              <View style={styles.badgeStrip}>
                <Ionicons name="trophy" size={14} color={COLORS.gold} />
                <Text style={styles.badgeText}>Badge: {latestBadge.title}</Text>
              </View>
            )}
          </View>
        </ViewShot>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  hiddenWrap: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    width: 390,
  },
  card: {
    width: 390,
    backgroundColor: '#140F2D',
    borderRadius: 24,
    padding: 18,
    borderWidth: 3,
    borderColor: COLORS.gold,
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 2,
  },
  roomBadge: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  headline: {
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1.5,
  },
  metrics: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: COLORS.panel,
    borderRadius: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  metric: {
    alignItems: 'center',
    gap: 2,
  },
  metricVal: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  metricLbl: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  boardsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  boardCol: {
    flex: 1,
    backgroundColor: COLORS.panel,
    borderRadius: 14,
    padding: 7,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  playerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  playerName: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  badgeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 212, 59, 0.14)',
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  badgeText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
  },
});
