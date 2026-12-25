import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AVATAR_COLORS, AVATAR_ICONS, AvatarIconId } from '@bingo/contracts';
import { AuthModal } from '@/components/auth/AuthModal';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge, AvatarIconGlyph } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { supabaseAuth } from '@/config/supabase';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

export default function SettingsScreen() {
  const router = useRouter();
  const authUser = useGameStore((s) => s.authUser);
  const isGuest = useGameStore((s) => s.isGuest);
  const playerName = useGameStore((s) => s.playerName);
  const avatarColor = useGameStore((s) => s.avatarColor);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const muted = useGameStore((s) => s.muted);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const setPlayerProfile = useGameStore((s) => s.setPlayerProfile);
  const setAuthUser = useGameStore((s) => s.setAuthUser);
  const signOutToWelcome = useGameStore((s) => s.signOutToWelcome);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const toggleHaptics = useGameStore((s) => s.toggleHaptics);
  const showToast = useGameStore((s) => s.showToast);

  const [nameInput, setNameInput] = useState(playerName);
  const [selectedColor, setSelectedColor] = useState(avatarColor);
  const [selectedIcon, setSelectedIcon] = useState<AvatarIconId>(avatarIcon);

  useEffect(() => {
    setNameInput(playerName);
  }, [playerName]);

  useEffect(() => {
    setSelectedColor(avatarColor);
  }, [avatarColor]);

  useEffect(() => {
    setSelectedIcon(avatarIcon);
  }, [avatarIcon]);

  const [saving, setSaving] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const hasChanges =
    nameInput.trim() !== playerName.trim() ||
    selectedColor !== avatarColor ||
    selectedIcon !== avatarIcon;

  const handleSaveProfile = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      errorHaptic();
      showToast({ variant: 'error', message: 'Player name cannot be empty.' });
      return;
    }

    setSaving(true);

    try {
      await setPlayerProfile(trimmed, selectedColor, selectedIcon);

      // Sync profile metadata to Supabase Auth when signed in
      if (authUser && supabaseAuth) {
        const { error: updateErr } = await supabaseAuth.auth.updateUser({
          data: {
            display_name: trimmed,
            avatar_color: selectedColor,
            avatar_icon: selectedIcon,
          },
        });
        if (updateErr) {
          showToast({
            variant: 'warning',
            message: `Saved locally, but cloud sync failed: ${updateErr.message}`,
          });
          return;
        }
        setAuthUser({
          ...authUser,
          displayName: trimmed,
          avatarColor: selectedColor,
          avatarIcon: selectedIcon,
        });
      }

      showToast({
        variant: 'success',
        message: authUser ? 'Profile saved & synced!' : 'Profile saved!',
        autoDismissMs: 3000,
      });
    } catch (err) {
      errorHaptic();
      showToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    tapHaptic();
    await supabaseAuth?.auth.signOut();
    await signOutToWelcome();
    router.replace('/');
  };

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.container}
            keyboardShouldPersistTaps="handled"
          >
            {/* Header */}
            <View style={styles.header}>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  router.back();
                }}
                style={styles.backBtn}
                hitSlop={8}
              >
                <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.headerTitle}>SETTINGS</Text>
              <View style={{ width: 40 }} />
            </View>

            {/* Profile Card */}
            <View style={[styles.card, SHADOWS.panel]}>
              <View style={styles.sectionHeader}>
                <Ionicons name="person-circle" size={18} color={COLORS.gold} />
                <Text style={styles.sectionTitle}>PROFILE</Text>
              </View>

              <View style={styles.profileRow}>
                <AvatarBadge
                  name={nameInput || playerName || 'P1'}
                  color={selectedColor}
                  icon={selectedIcon}
                  size={60}
                />
                <View style={styles.nameFieldWrap}>
                  <Text style={styles.fieldLabel}>DISPLAY NAME</Text>
                  <TextInput
                    value={nameInput}
                    onChangeText={(txt) => {
                      setNameInput(txt);
                    }}
                    placeholder="Enter nickname..."
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={20}
                    style={styles.nameInput}
                    autoCapitalize="words"
                    returnKeyType="done"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>AVATAR MASCOT</Text>
              <View style={styles.iconGrid}>
                {AVATAR_ICONS.map((item) => {
                  const active = item.id === selectedIcon;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        tapHaptic();
                        setSelectedIcon(item.id);
                      }}
                      style={[
                        styles.iconChoice,
                        active && {
                          borderColor: COLORS.gold,
                          backgroundColor: COLORS.panelLight,
                        },
                      ]}
                      accessibilityLabel={`Choose ${item.label} avatar`}
                    >
                      <View
                        style={[
                          styles.iconPreview,
                          { backgroundColor: active ? selectedColor : COLORS.panel },
                        ]}
                      >
                        {item.id === 'initials' ? (
                          <Text style={styles.iconInitialsText}>
                            {(nameInput || playerName || 'P')
                              .trim()
                              .slice(0, 2)
                              .toUpperCase()}
                          </Text>
                        ) : (
                          <AvatarIconGlyph
                            icon={item.id}
                            size={18}
                            color={active ? '#FFFFFF' : COLORS.textSecondary}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.iconChoiceLabel,
                          active && { color: COLORS.gold },
                        ]}
                        numberOfLines={1}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>AVATAR COLOR</Text>
              <View style={styles.colorRow}>
                {AVATAR_COLORS.map((color) => {
                  const active = color === selectedColor;
                  return (
                    <Pressable
                      key={color}
                      onPress={() => {
                        tapHaptic();
                        setSelectedColor(color);
                      }}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: color },
                        active && styles.colorSwatchActive,
                      ]}
                    >
                      {active && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                    </Pressable>
                  );
                })}
              </View>

              <ArcadeButton
                label={hasChanges ? 'Save Profile' : 'Saved'}
                variant={hasChanges ? 'emerald' : 'slate'}
                size="md"
                loading={saving}
                disabled={!hasChanges && !saving}
                icon={<Ionicons name="save" size={17} color="#FFFFFF" />}
                onPress={() => void handleSaveProfile()}
              />
            </View>

            {/* Audio & Feedback Card */}
            <View style={[styles.card, SHADOWS.panel]}>
              <View style={styles.sectionHeader}>
                <Ionicons name="options" size={18} color={COLORS.emeraldBright} />
                <Text style={styles.sectionTitle}>AUDIO & FEEDBACK</Text>
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleIcon}>
                  <Ionicons
                    name={muted ? 'volume-mute' : 'volume-high'}
                    size={20}
                    color={muted ? COLORS.coral : COLORS.gold}
                  />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>Sound Effects</Text>
                  <Text style={styles.toggleDesc}>
                    Pop clicks, chimes, timer ticks, and fanfare
                  </Text>
                </View>
                <Switch
                  value={!muted}
                  onValueChange={() => {
                    tapHaptic();
                    void toggleMuted();
                  }}
                  trackColor={{ false: COLORS.panelInset, true: COLORS.emerald }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.toggleRow}>
                <View style={styles.toggleIcon}>
                  <Ionicons
                    name="phone-portrait-outline"
                    size={20}
                    color={hapticsEnabled ? COLORS.emeraldBright : COLORS.textMuted}
                  />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>Haptic Feedback</Text>
                  <Text style={styles.toggleDesc}>
                    Vibrations on taps, line clears, and alerts
                  </Text>
                </View>
                <Switch
                  value={hapticsEnabled}
                  onValueChange={() => {
                    void toggleHaptics();
                  }}
                  trackColor={{ false: COLORS.panelInset, true: COLORS.emerald }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            {/* Account Card */}
            <View style={[styles.card, SHADOWS.panel]}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name={isGuest ? 'person-outline' : 'shield-checkmark'}
                  size={18}
                  color={isGuest ? COLORS.textSecondary : COLORS.emeraldBright}
                />
                <Text style={styles.sectionTitle}>ACCOUNT</Text>
              </View>

              {authUser ? (
                <>
                  <Text style={styles.accountEmail}>{authUser.email}</Text>
                  <Text style={styles.accountSub}>
                    Signed in with Supabase Auth. Your name, color, stats, and match history sync across devices.
                  </Text>
                  <ArcadeButton
                    label="Sign Out"
                    variant="coral"
                    size="md"
                    icon={<Ionicons name="log-out-outline" size={18} color="#FFFFFF" />}
                    onPress={() => void handleSignOut()}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.accountSub}>
                    Playing in Guest Mode. Sign in or create an account to sync your profile and history across devices.
                  </Text>
                  <ArcadeButton
                    label="Sign In / Create Account"
                    variant="blue"
                    size="md"
                    icon={<Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />}
                    onPress={() => setAuthOpen(true)}
                  />
                </>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        <AuthModal visible={authOpen} onClose={() => setAuthOpen(false)} />
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  card: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    padding: 16,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nameFieldWrap: {
    flex: 1,
    gap: 5,
  },
  fieldLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  nameInput: {
    backgroundColor: COLORS.panelInset,
    borderRadius: 13,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  colorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  colorSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSwatchActive: {
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.12 }],
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconChoice: {
    width: '23%',
    minWidth: 68,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 4,
  },
  iconPreview: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  iconInitialsText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  iconChoiceLabel: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '800',
  },
  errorText: {
    color: '#FF8787',
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  savedText: {
    color: COLORS.emeraldBright,
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleInfo: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  toggleDesc: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.panelBorder,
    opacity: 0.55,
  },
  accountEmail: {
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: '900',
  },
  accountSub: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
});
