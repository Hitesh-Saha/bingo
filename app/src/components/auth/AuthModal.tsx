import { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isSupabaseAuthConfigured, supabaseAuth } from '@/config/supabase';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
}

export function AuthModal({ visible, onClose }: AuthModalProps) {
  const authUser = useGameStore((s) => s.authUser);
  const avatarColor = useGameStore((s) => s.avatarColor);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const setPlayerProfile = useGameStore((s) => s.setPlayerProfile);
  const setAuthUser = useGameStore((s) => s.setAuthUser);
  const continueAsGuest = useGameStore((s) => s.continueAsGuest);
  const signOutToWelcome = useGameStore((s) => s.signOutToWelcome);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!supabaseAuth) return;
    setError(null);
    setNotice(null);

    if (mode === 'signup' && !displayName.trim()) {
      errorHaptic();
      setError('Please enter your name to create an account.');
      return;
    }

    if (!email.trim() || password.length < 6) {
      errorHaptic();
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const trimmedName = displayName.trim().slice(0, 20);
        const { error: err, data } = await supabaseAuth.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: trimmedName,
              avatar_color: avatarColor,
              avatar_icon: avatarIcon,
            },
          },
        });
        if (err) {
          errorHaptic();
          setError(err.message);
          return;
        }
        await setPlayerProfile(trimmedName, avatarColor, avatarIcon);
        if (data.session?.user) {
          setAuthUser({
            id: data.session.user.id,
            email: data.session.user.email ?? email.trim(),
            displayName: trimmedName,
            avatarColor,
            avatarIcon,
          });
          onClose();
        } else {
          setNotice('Account created! Check your email to confirm, then sign in.');
        }
      } else {
        const { error: err } = await supabaseAuth.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) {
          errorHaptic();
          setError(err.message);
          return;
        }
        onClose();
      }
    } catch (err) {
      errorHaptic();
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await supabaseAuth?.auth.signOut();
      await signOutToWelcome();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {authUser ? 'ACCOUNT' : 'SIGN IN / REGISTER'}
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {authUser ? (
            <View style={styles.signedInBox}>
              <Ionicons name="shield-checkmark" size={40} color={COLORS.emeraldBright} />
              <Text style={styles.signedInEmail}>{authUser.email}</Text>
              <Text style={styles.sub}>
                Your match history and stats automatically sync across all your devices.
              </Text>
              <ArcadeButton
                label="Sign Out (Switch to Guest)"
                variant="coral"
                size="md"
                loading={busy}
                onPress={() => void handleSignOut()}
                style={{ width: '100%' }}
              />
            </View>
          ) : !isSupabaseAuthConfigured ? (
            <View style={styles.signedInBox}>
              <Ionicons name="information-circle" size={40} color={COLORS.gold} />
              <Text style={styles.sub}>
                You're playing in <Text style={styles.highlight}>Guest Mode</Text>! To enable cross-device login, add{' '}
                <Text style={styles.code}>EXPO_PUBLIC_SUPABASE_URL</Text> and{' '}
                <Text style={styles.code}>EXPO_PUBLIC_SUPABASE_ANON_KEY</Text> to{' '}
                <Text style={styles.code}>app/.env</Text>.
              </Text>
              <ArcadeButton
                label="Continue as Guest"
                variant="emerald"
                size="md"
                onPress={() => {
                  void continueAsGuest();
                  onClose();
                }}
                style={{ width: '100%' }}
              />
            </View>
          ) : (
            <>
              <Text style={styles.sub}>
                Sign in to sync your stats & history across devices, or keep playing as a guest.
              </Text>

              <View style={styles.tabs}>
                {(['signin', 'signup'] as const).map((t) => {
                  const active = mode === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        tapHaptic();
                        setMode(t);
                        setError(null);
                        setNotice(null);
                      }}
                      style={[styles.tab, active && styles.tabActive]}
                    >
                      <Text style={[styles.tabText, active && styles.tabTextActive]}>
                        {t === 'signin' ? 'Sign In' : 'Create Account'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {mode === 'signup' && (
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Your display name"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="words"
                  maxLength={20}
                  style={styles.input}
                />
              )}
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email address"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password (min 6 chars)"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry
                autoCapitalize="none"
                style={styles.input}
              />

              {error && (
                <Pressable onPress={() => setError(null)} style={styles.inlineAlert}>
                  <Text style={styles.error}>{error}</Text>
                  <Ionicons name="close" size={16} color="#FF8787" />
                </Pressable>
              )}
              {notice && (
                <Pressable onPress={() => setNotice(null)} style={styles.inlineAlert}>
                  <Text style={styles.notice}>{notice}</Text>
                  <Ionicons name="close" size={16} color={COLORS.emeraldBright} />
                </Pressable>
              )}

              <ArcadeButton
                label={mode === 'signin' ? 'Sign In' : 'Create Account'}
                variant="emerald"
                size="md"
                loading={busy}
                onPress={() => void handleSubmit()}
              />
              <ArcadeButton
                label="Continue as Guest"
                variant="slate"
                size="sm"
                onPress={() => {
                  void continueAsGuest();
                  onClose();
                }}
              />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 20,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
  },
  signedInBox: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  signedInEmail: {
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: '900',
  },
  sub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
    textAlign: 'center',
  },
  highlight: {
    color: COLORS.gold,
    fontWeight: '800',
  },
  code: {
    color: COLORS.emeraldBright,
    fontWeight: '800',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.panelInset,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: COLORS.panelLight,
  },
  tabText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  tabTextActive: {
    color: COLORS.gold,
  },
  input: {
    backgroundColor: COLORS.panelInset,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  error: {
    color: '#FF8787',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  notice: {
    color: COLORS.emeraldBright,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  inlineAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
});
