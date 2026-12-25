import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { QUICK_CHAT_OPTIONS, QuickChatId, RoomChatBroadcast } from '@bingo/contracts';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

interface QuickChatStripProps {
  onSendChat: (chatId: QuickChatId) => void;
  compact?: boolean;
}

export function QuickChatStrip({ onSendChat, compact = false }: QuickChatStripProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.chipsRow, compact && styles.chipsRowCompact]}
    >
      {QUICK_CHAT_OPTIONS.map((option) => (
        <Pressable
          key={option.id}
          onPress={() => {
            tapHaptic();
            onSendChat(option.id);
          }}
          style={({ pressed }) => [
            styles.chip,
            compact && styles.chipCompact,
            pressed && styles.chipPressed,
          ]}
          accessibilityLabel={`Send quick chat: ${option.text}`}
        >
          <Text style={[styles.chipText, compact && styles.chipTextCompact]}>
            {option.text}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

interface LobbyQuickChatProps {
  messages: readonly RoomChatBroadcast[];
  myPlayerId: string;
  onSendChat: (chatId: QuickChatId) => void;
}

export function LobbyQuickChat({
  messages,
  myPlayerId,
  onSendChat,
}: LobbyQuickChatProps) {
  const recentMessages = messages.slice(-4);

  return (
    <View style={[styles.card, SHADOWS.panel]}>
      <View style={styles.header}>
        <Ionicons name="chatbubbles" size={16} color={COLORS.gold} />
        <Text style={styles.title}>QUICK BANTER</Text>
      </View>

      {recentMessages.length > 0 ? (
        <View style={styles.feed}>
          {recentMessages.map((msg) => {
            const isMine = msg.senderId === myPlayerId;
            return (
              <View
                key={msg.id}
                style={[styles.msgRow, isMine ? styles.msgRowMine : styles.msgRowOther]}
              >
                {!isMine && (
                  <AvatarBadge
                    name={msg.senderName}
                    color={msg.senderColor}
                    icon={msg.senderIcon}
                    size={22}
                  />
                )}
                <View
                  style={[
                    styles.msgBubble,
                    isMine
                      ? styles.msgBubbleMine
                      : { borderColor: msg.senderColor },
                  ]}
                >
                  {!isMine && (
                    <Text style={styles.msgSender} numberOfLines={1}>
                      {msg.senderName}
                    </Text>
                  )}
                  <Text style={styles.msgText}>{msg.text}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.emptyHint}>Tap a phrase below to send pre-game banter!</Text>
      )}

      <QuickChatStrip onSendChat={onSendChat} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    padding: 14,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  feed: {
    gap: 6,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  msgRowMine: {
    justifyContent: 'flex-end',
  },
  msgRowOther: {
    justifyContent: 'flex-start',
  },
  msgBubble: {
    maxWidth: '82%',
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  msgBubbleMine: {
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
    borderColor: COLORS.emerald,
  },
  msgSender: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    marginBottom: 1,
  },
  msgText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  emptyHint: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  chipsRow: {
    gap: 7,
    paddingVertical: 2,
  },
  chipsRowCompact: {
    paddingVertical: 0,
  },
  chip: {
    backgroundColor: COLORS.panelLight,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  chipCompact: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: COLORS.panel,
  },
  chipPressed: {
    transform: [{ scale: 0.94 }],
    borderColor: COLORS.gold,
  },
  chipText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  chipTextCompact: {
    fontSize: 11.5,
  },
});
