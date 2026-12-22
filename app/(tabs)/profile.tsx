import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/PressableScale';
import { StatusPill } from '@/components/StatusPill';
import { Avatar, Button, Card, EmptyState, Loading, Screen, Text } from '@/components/ui';
import { SHOW_DEMO_CONTENT } from '@/constants/demo';
import { SCREENING_SUBMISSIONS_ENABLED } from '@/constants/screening';
import { AI_FEATURES } from '@/constants/ai';
import { isClaimStale } from '@/constants/status';
import { useAllBadges, useUserBadges } from '@/hooks/useGamification';
import { useMyScreening, useScreeningQueue } from '@/hooks/useScreening';
import { useCountUp } from '@/hooks/useCountUp';
import { useIsModerator, useModerationQueue } from '@/hooks/useModeration';
import { useMyProfile } from '@/hooks/useProfile';
import { useMyRescues, useMySightings } from '@/hooks/useSightings';
import { colors, fontFamily, layout, motion, palette, radius, shadow, spacing } from '@/theme';
import { isScreeningCleared } from '@/types/models';
import { compactNumber, levelProgress, timeAgo } from '@/utils/format';
import { isActiveRescue, sortRescues } from '@/utils/rescues';

const LEVEL_TITLES = [
  'Newcomer',
  'Cat Friend',
  'Street Saver',
  'Alley Guardian',
  'Rescue Hero',
  'Cat Legend',
];
const levelTitle = (level: number) =>
  LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)] ?? 'Guardian';

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: profile, isLoading, isRefetching, refetch } = useMyProfile();
  const { data: allBadges = [] } = useAllBadges();
  const { data: earned = [] } = useUserBadges(profile?.id);
  const { data: sightings = [] } = useMySightings();
  const { data: rescueList = [] } = useMyRescues();
  const { data: isModerator } = useIsModerator();
  // Both queries stay disabled unless the viewer is a moderator.
  const { data: openReports } = useModerationQueue();
  const { data: waitingChecks } = useScreeningQueue();
  const moderationWaiting = [
    openReports?.length
      ? `${openReports.length} report${openReports.length === 1 ? '' : 's'}`
      : null,
    waitingChecks?.length
      ? `${waitingChecks.length} background check${waitingChecks.length === 1 ? '' : 's'}`
      : null,
  ].filter(Boolean);
  const { data: screening } = useMyScreening();
  const screeningCleared = isScreeningCleared(screening);

  const reduced = useReducedMotion() ?? false;
  if (isLoading) return <Loading label="Loading your profile…" />;
  if (!profile)
    return (
      <Screen>
        <EmptyState
          title="Could not load your profile"
          message="Check your connection and try again."
          actionLabel={isRefetching ? 'Retrying…' : 'Try again'}
          onAction={isRefetching ? undefined : () => void refetch()}
        />
      </Screen>
    );

  const earnedIds = new Set(earned.map((b) => b.badge_id));
  const rescues = sortRescues(rescueList);
  const lvl = levelProgress(profile.points);
  const role = profile.is_guardian ? 'Guardian' : profile.wants_to_adopt ? 'Adopter' : 'Member';

  return (
    <ScrollView
      style={[styles.flex, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />
      }
    >
      {/* Identity banner */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(0).duration(motion.enter).springify().damping(motion.damping)
        }
      >
        <LinearGradient
          colors={[palette.green900, palette.green700]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.banner}
        >
          <View style={styles.bannerDecoration} pointerEvents="none">
            <Ionicons name="paw" size={164} color={colors.glass} />
          </View>
          <View style={styles.bannerTop}>
            <Text variant="overline" color="rgba(255,255,255,0.78)">
              Your guardian journey
            </Text>
            <PressableScale
              onPress={() => router.push('/settings')}
              hitSlop={10}
              scaleTo={0.88}
              accessibilityRole="imagebutton"
              accessibilityLabel="Settings"
            >
              <Ionicons name="settings-outline" size={22} color={colors.white} />
            </PressableScale>
          </View>

          <View style={styles.identityRow}>
            <View style={styles.avatarRing}>
              <Avatar url={profile.avatar_url} name={profile.username} size={64} />
            </View>
            <View style={styles.identityInfo}>
              <Text variant="title" color={colors.white} numberOfLines={1}>
                {profile.username}
              </Text>
              <View style={styles.rolePill}>
                <View style={styles.roleDot} />
                <Text variant="caption" color={colors.white}>
                  {role} · Level {lvl.level}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.levelRow}>
            <Text variant="smallStrong" color={colors.white}>
              Level {lvl.level} · {levelTitle(lvl.level)}
            </Text>
            <Text style={styles.xpText}>
              {compactNumber(lvl.intoLevel)} / {compactNumber(lvl.span)} XP
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(6, lvl.progress * 100)}%` }]} />
          </View>
        </LinearGradient>

        {profile.bio ? (
          <Text variant="body" style={styles.bio}>
            {profile.bio}
          </Text>
        ) : null}
      </Animated.View>

      {/* Kibble wallet */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(2 * motion.stagger)
                .duration(motion.enter)
                .springify()
                .damping(motion.damping)
        }
      >
        <Card style={styles.kibbleCard}>
          <View style={styles.kibbleInfo}>
            <Text variant="caption" muted>
              {SHOW_DEMO_CONTENT ? 'SPENDABLE KIBBLE' : 'KIBBLE EARNED'}
            </Text>
            <KibbleBalance balance={profile.kibble_balance} />
            <Text variant="caption" muted>
              {SHOW_DEMO_CONTENT
                ? 'Redeem for brand perks — your rank stays put.'
                : 'Earn Kibble by helping cats in your community.'}
            </Text>
          </View>
          {SHOW_DEMO_CONTENT && (
            <Button title="Redeem" size="sm" onPress={() => router.push('/rewards')} />
          )}
        </Card>
      </Animated.View>

      <Button
        title="See community impact & rankings"
        variant="outline"
        onPress={() => router.push('/leaderboard')}
      />

      {/* Moderation (moderators/admins only) */}
      {isModerator ? (
        <Animated.View
          entering={
            reduced
              ? undefined
              : FadeInDown.delay(2 * motion.stagger)
                  .duration(motion.enter)
                  .springify()
                  .damping(motion.damping)
          }
        >
          <Card onPress={() => router.push('/moderation')} style={styles.kibbleCard}>
            <View style={styles.kibbleInfo}>
              <Text variant="caption" muted>
                MODERATION
              </Text>
              <Text variant="bodyStrong">🛡️ Reports and background checks</Text>
              <Text variant="small" muted>
                {moderationWaiting.length > 0
                  ? `${moderationWaiting.join(' and ')} waiting`
                  : 'Nothing waiting'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Card>
        </Animated.View>
      ) : null}

      {/* 🐾 Lost-cat reunification (AI-M4 #5) — entry point to the "I lost my
          cat" post + matches screen. Hidden until the flag is on. */}
      {AI_FEATURES.lostCatReunion ? (
        <Animated.View
          entering={
            reduced
              ? undefined
              : FadeInDown.delay(2.5 * motion.stagger)
                  .duration(motion.enter)
                  .springify()
                  .damping(motion.damping)
          }
        >
          <Card onPress={() => router.push('/lost-cat')} style={styles.kibbleCard}>
            <View style={styles.kibbleInfo}>
              <Text variant="caption" muted>
                LOST YOUR CAT?
              </Text>
              <Text variant="bodyStrong">🐾 Post them — we&apos;ll watch every sighting</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Card>
        </Animated.View>
      ) : null}

      {/* Background check — required before adopting */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(2.75 * motion.stagger)
                .duration(motion.enter)
                .springify()
                .damping(motion.damping)
        }
      >
        <Card onPress={() => router.push('/adopt/screening')} style={styles.kibbleCard}>
          <View style={styles.kibbleInfo}>
            <Text variant="caption" muted>
              BACKGROUND CHECK
            </Text>
            <Text variant="bodyStrong">
              {screeningCleared
                ? '✅ Cleared — you can adopt'
                : screening?.status === 'pending'
                  ? '⏳ Submitted — ID review pending'
                  : screening?.status === 'needs_review'
                    ? '👀 Needs a quick manual review'
                    : !SCREENING_SUBMISSIONS_ENABLED
                      ? 'New background checks are paused'
                      : screening?.status === 'rejected'
                        ? '❌ Not approved — tap to re-apply'
                        : '🔍 Get screened to adopt'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Card>
      </Animated.View>

      {/* Stats */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(3 * motion.stagger)
                .duration(motion.enter)
                .springify()
                .damping(motion.damping)
        }
        style={styles.statsRow}
      >
        <Stat label="Reports" value={profile.reports_count} icon="scan-outline" />
        <Stat label="Rescues" value={profile.rescues_count} icon="heart-outline" />
        <Stat label="Rehomed" value={profile.adoptions_count} icon="home-outline" />
      </Animated.View>

      {/* Badges */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(4 * motion.stagger)
                .duration(motion.enter)
                .springify()
                .damping(motion.damping)
        }
      >
        <Text variant="heading" style={styles.sectionTitle}>
          Badges
        </Text>
        <View style={styles.badgeGrid}>
          {allBadges.map((b, i) => {
            const has = earnedIds.has(b.id);
            return (
              <Animated.View
                key={b.id}
                entering={
                  reduced
                    ? undefined
                    : ZoomIn.delay(Math.min(i, 8) * (motion.stagger / 2))
                        .duration(motion.enter)
                        .springify()
                        .damping(motion.damping)
                }
                style={[styles.badge, !has && styles.badgeLocked]}
              >
                <Text style={[styles.badgeIcon, !has && styles.badgeIconLocked]}>{b.icon}</Text>
                <Text
                  variant="caption"
                  center
                  numberOfLines={2}
                  color={has ? colors.text : colors.textMuted}
                >
                  {b.name}
                </Text>
              </Animated.View>
            );
          })}
        </View>
      </Animated.View>

      {/* My rescues: the cats this person is (or was) the Guardian for */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(4.5 * motion.stagger)
                .duration(motion.enter)
                .springify()
                .damping(motion.damping)
        }
      >
        <Text variant="heading" style={styles.sectionTitle}>
          Your rescues ({rescues.length})
        </Text>
        {rescues.length === 0 ? (
          <Text variant="small" muted style={styles.empty}>
            Cats you claim as a Guardian will appear here, so you can always find them and post an
            update.
          </Text>
        ) : (
          <View style={styles.mineList}>
            {rescues.slice(0, 8).map((s) => {
              const quiet = isActiveRescue(s.status) && isClaimStale(s.claimed_at, s.updated_at);
              return (
                <Card
                  key={s.id}
                  onPress={() => router.push(`/sighting/${s.id}`)}
                  style={styles.mineRow}
                >
                  <View style={styles.mineInfo}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {s.title?.trim() || 'Cat sighting'}
                    </Text>
                    <View style={styles.rescueMeta}>
                      <StatusPill status={s.status} />
                      {s.claimed_at ? (
                        <Text variant="caption" muted>
                          Claimed {timeAgo(s.claimed_at)}
                        </Text>
                      ) : null}
                    </View>
                    {quiet ? (
                      <Text variant="small" color={colors.accentDark}>
                        No update in a while. Post where things stand, or release it.
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Card>
              );
            })}
          </View>
        )}
      </Animated.View>

      {/* My sightings */}
      <Animated.View
        entering={
          reduced
            ? undefined
            : FadeInDown.delay(5 * motion.stagger)
                .duration(motion.enter)
                .springify()
                .damping(motion.damping)
        }
      >
        <Text variant="heading" style={styles.sectionTitle}>
          My reports ({sightings.length})
        </Text>
        {sightings.length === 0 ? (
          <Text variant="small" muted style={styles.empty}>
            You haven't reported any cats yet. Tap the + button to add one!
          </Text>
        ) : (
          <View style={styles.mineList}>
            {sightings.slice(0, 8).map((s) => (
              <Card
                key={s.id}
                onPress={() => router.push(`/sighting/${s.id}`)}
                style={styles.mineRow}
              >
                <View style={styles.mineInfo}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {s.title?.trim() || 'Cat sighting'}
                  </Text>
                  <StatusPill status={s.status} />
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Card>
            ))}
          </View>
        )}
      </Animated.View>
    </ScrollView>
  );
}

function KibbleBalance({ balance }: { balance: number }) {
  const shown = useCountUp(balance);
  return <Text variant="title">🐟 {compactNumber(shown)}</Text>;
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <Card style={styles.stat}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <Text variant="title">{value}</Text>
      <Text variant="caption" muted>
        {label.toUpperCase()}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: {
    padding: spacing.xl,
    paddingBottom: spacing.bottomClearance,
    gap: spacing.xl,
    width: '100%',
    maxWidth: layout.contentMax,
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerInfo: { flex: 1, gap: 4 },
  roleRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 2, flexWrap: 'wrap' },
  gear: { padding: spacing.xs },
  bio: { marginTop: spacing.sm },
  section: {},
  kibbleCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  kibbleInfo: { flex: 1, gap: 2 },
  statsRow: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.lg },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: { marginBottom: spacing.sm },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badge: {
    width: '23%',
    aspectRatio: 0.85,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xs,
    gap: 4,
  },
  badgeLocked: { backgroundColor: colors.divider, borderColor: 'transparent' },
  badgeIcon: { fontSize: 26 },
  badgeIconLocked: { opacity: 0.32 },
  empty: { paddingVertical: spacing.md },
  mineList: { gap: spacing.sm },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mineInfo: { flex: 1, gap: spacing.xs },
  rescueMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },

  bannerDecoration: {
    position: 'absolute',
    right: -spacing.xl,
    top: spacing.xxl,
    transform: [{ rotate: '-18deg' }],
  },
  banner: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.xl,
    ...shadow.glow,
  },
  bannerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  identityInfo: { flex: 1, gap: 6 },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  roleDot: { width: 7, height: 7, borderRadius: 999, backgroundColor: palette.green100 },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  xpText: { fontFamily: fontFamily.mono, fontSize: 11.5, color: 'rgba(255,255,255,0.9)' },
  track: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(11,61,40,0.28)',
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: colors.white, borderRadius: radius.pill },
});
