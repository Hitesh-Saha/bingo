import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  EMOTE_OPTIONS,
  EmoteId,
  GameEmoteBroadcast,
  RoomChatBroadcast,
} from '@bingo/contracts';
import { COLORS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

function FloatingBubble({
  emote,
  isMine,
  onDone,
}: {
  emote: GameEmoteBroadcast;
  isMine: boolean;
  onDone: (id: string) => void;
}) {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        speed: 22,
        bounciness: 14,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.delay(1500),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 420,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(translateY, {
        toValue: -165,
        duration: 2100,
        useNativeDriver: true,
      }),
    ]).start(() => onDone(emote.id));
  }, [emote.id, onDone, opacity, scale, translateY]);

  return (
    <Animated.View
      style={[
        styles.bubble,
        isMine ? styles.bubbleRight : styles.bubbleLeft,
        {
          borderColor: emote.senderColor,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <Text style={styles.bubbleEmoji}>{emote.emoji}</Text>
      <View>
        <Text style={styles.bubbleSender}>{isMine ? 'You' : emote.senderName}</Text>
        <Text style={styles.bubbleLabel}>{emote.label}</Text>
      </View>
    </Animated.View>
  );
}

function FloatingChatBubble({
  chat,
  isMine,
  onDone,
}: {
  chat: RoomChatBroadcast;
  isMine: boolean;
  onDone: (id: string) => void;
}) {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.7)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        speed: 20,
        bounciness: 12,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.delay(2200),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 450,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(translateY, {
        toValue: -190,
        duration: 2830,
        useNativeDriver: true,
      }),
    ]).start(() => onDone(chat.id));
  }, [chat.id, onDone, opacity, scale, translateY]);

  return (
    <Animated.View
      style={[
        styles.bubble,
        styles.chatBubble,
        isMine ? styles.bubbleRight : styles.bubbleLeft,
        {
          borderColor: chat.senderColor,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <Ionicons name="chatbubble-ellipses" size={18} color={COLORS.gold} />
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.bubbleSender}>{isMine ? 'You' : chat.senderName}</Text>
        <Text style={styles.chatBubbleText}>{chat.text}</Text>
      </View>
    </Animated.View>
  );
}

export function FloatingEmotesOverlay({
  emotes,
  chats = [],
  myPlayerId,
  onDismiss,
  onDismissChat,
}: {
  emotes: readonly GameEmoteBroadcast[];
  chats?: readonly RoomChatBroadcast[];
  myPlayerId: string;
  onDismiss: (id: string) => void;
  onDismissChat?: (id: string) => void;
}) {
  if (emotes.length === 0 && chats.length === 0) return null;

  return (
    <View style={styles.overlay} pointerEvents="none">
      {emotes.map((emote) => (
        <FloatingBubble
          key={emote.id}
          emote={emote}
          isMine={emote.senderId === myPlayerId}
          onDone={onDismiss}
        />
      ))}
      {onDismissChat &&
        chats.map((chat) => (
          <FloatingChatBubble
            key={chat.id}
            chat={chat}
            isMine={chat.senderId === myPlayerId}
            onDone={onDismissChat}
          />
        ))}
    </View>
  );
}

export function EmoteBar({
  onSendEmote,
}: {
  onSendEmote: (emoteId: EmoteId) => void;
}) {
  return (
    <View style={styles.bar}>
      {EMOTE_OPTIONS.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => {
            tapHaptic();
            onSendEmote(item.id);
          }}
          style={({ pressed }) => [styles.emoteBtn, pressed && styles.emoteBtnPressed]}
          accessibilityLabel={item.label}
        >
          <Text style={styles.emoteEmoji}>{item.emoji}</Text>
          <Text style={styles.emoteLabel} numberOfLines={1}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    paddingBottom: 150,
    paddingHorizontal: 18,
  },
  bubble: {
    position: 'absolute',
    bottom: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(35, 26, 78, 0.96)',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  bubbleLeft: {
    left: 16,
  },
  bubbleRight: {
    right: 16,
  },
  bubbleEmoji: {
    fontSize: 22,
  },
  bubbleSender: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  bubbleLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  chatBubble: {
    maxWidth: '76%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chatBubbleText: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  emoteBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.panel,
    borderRadius: 13,
    paddingVertical: 7,
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 1,
  },
  emoteBtnPressed: {
    transform: [{ scale: 0.92 }],
    borderColor: COLORS.gold,
  },
  emoteEmoji: {
    fontSize: 17,
  },
  emoteLabel: {
    color: COLORS.textSecondary,
    fontSize: 8.5,
    fontWeight: '800',
  },
});
