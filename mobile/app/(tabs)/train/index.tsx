import { ScrollView, View, Text, StyleSheet, ActivityIndicator, Pressable } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { getSectionedScenarios, getScenarioConfig } from '../../../lib/scenarios';
import { Persona, ScenarioConfig } from '../../../lib/types';
import { colors, spacing, radius } from '../../../lib/theme';
import { Touchable } from '../../../components/Touchable';
import StreakCard from '../../../components/StreakCard';
import { fetchMastery, MasteryMap, MedalTier } from '../../../lib/mastery';
import { fetchRecommendation, Recommendation } from '../../../lib/recommend';

const DEFAULT_ORG_ID = '00000000-0000-0000-0000-000000000001';

const MEDAL_COLORS: Record<MedalTier, string> = { gold: '#FFD60A', silver: '#C7C7CC', bronze: '#D9925B' };
const MEDAL_LABELS: Record<MedalTier, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function ScenarioPickerScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [mastery, setMastery] = useState<MasteryMap | null>(null);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [tab, setTab] = useState<'technician' | 'bizdev'>('technician');
  const sections = getSectionedScenarios();

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      let cancelled = false;
      fetchMastery(profile.id).then(m => {
        if (!cancelled && m) setMastery(m);
      });
      fetchRecommendation(profile.id).then(r => {
        if (!cancelled) setRecommendation(r);
      });
      return () => { cancelled = true; };
    }, [profile]),
  );

  const totalScenarios = sections.reduce((n, s) => n + s.data.length, 0);
  const medaledCount = mastery
    ? mastery.counts.gold + mastery.counts.silver + mastery.counts.bronze
    : 0;

  const handleSelectScenario = async (scenario: ScenarioConfig) => {
    setLoading(true);
    setSelectedType(scenario.type);

    const orgId = profile?.organization_id ?? DEFAULT_ORG_ID;

    const { data, error } = await supabase
      .from('personas')
      .select('id, name, scenario_type, personality_type, brief_description, speaker_label, gender, system_prompt, first_message')
      .eq('scenario_type', scenario.type)
      .eq('is_active', true)
      .eq('organization_id', orgId)
      .limit(20);

    if (error) console.error('[personas] query error:', JSON.stringify(error));

    if (error || !data || data.length === 0) {
      if (orgId !== DEFAULT_ORG_ID) {
        const { data: fallback, error: fallbackErr } = await supabase
          .from('personas')
          .select('id, name, scenario_type, personality_type, brief_description, speaker_label, gender, system_prompt, first_message')
          .eq('scenario_type', scenario.type)
          .eq('is_active', true)
          .eq('organization_id', DEFAULT_ORG_ID)
          .limit(20);

        if (fallbackErr) console.error('[personas] fallback error:', JSON.stringify(fallbackErr));

        if (fallback && fallback.length > 0) {
          setLoading(false);
          setSelectedType(null);
          const persona: Persona = fallback[Math.floor(Math.random() * fallback.length)];
          router.push({ pathname: '/(tabs)/train/pre-call', params: { scenarioType: scenario.type, personaId: persona.id } });
          return;
        }
      }

      setLoading(false);
      setSelectedType(null);
      const { Alert } = require('react-native');
      Alert.alert('No personas available', 'No active personas are set up for this scenario. Contact your manager.');
      return;
    }

    const persona: Persona = data[Math.floor(Math.random() * data.length)];
    setLoading(false);
    setSelectedType(null);
    router.push({
      pathname: '/(tabs)/train/pre-call',
      params: { scenarioType: scenario.type, personaId: persona.id },
    });
  };

  const recommendedScenario = recommendation ? getScenarioConfig(recommendation.scenarioType) : undefined;
  const visibleSections = sections
    .filter(sec => (tab === 'technician' ? sec.title === 'Technician' : sec.title !== 'Technician'))
    .map(sec => ({ ...sec, title: sec.title === 'Technician' ? 'Technician' : sec.data[0]?.callType === 'discovery' ? 'Discovery meeting' : 'Cold call' }));
  const firstName = profile?.full_name?.split(' ')[0];

  const renderRow = (item: ScenarioConfig) => {
    const isLoading = loading && selectedType === item.type;
    const m = mastery?.byScenario[item.type];
    const tier = m?.tier ?? null;
    return (
      <Touchable key={item.type} style={styles.row} onPress={() => handleSelectScenario(item)} disabled={loading}>
        <View style={styles.iconWrap}>
          <Ionicons name={item.iconName as any} size={22} color={colors.accentLight} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.label}>{item.label}</Text>
          <Text style={styles.description} numberOfLines={1}>{item.description}</Text>
        </View>
        {isLoading ? (
          <ActivityIndicator color={colors.accentLight} size="small" />
        ) : (
          <View style={styles.rowMeta}>
            <View style={styles.medalRow}>
              <View style={[styles.medalDot, { backgroundColor: tier ? MEDAL_COLORS[tier] : colors.textDim }]} />
              <Text style={[styles.medalText, { color: tier ? MEDAL_COLORS[tier] : colors.textMuted }]}>
                {tier ? MEDAL_LABELS[tier] : 'New'}
              </Text>
            </View>
            <Text style={styles.best}>{m?.best ? `Best ${m.best}` : 'Not tried'}</Text>
          </View>
        )}
      </Touchable>
    );
  };

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.greeting}>{greeting()}{firstName ? `, ${firstName}` : ''}</Text>
        <Text style={styles.screenTitle}>Pick your next rep</Text>
      </View>

      <View style={styles.streakWrap}>
        <StreakCard />
      </View>

      {mastery && (
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Mastery</Text>
            <Text style={styles.cardMeta}>{medaledCount} of {totalScenarios} medaled</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round((medaledCount / Math.max(totalScenarios, 1)) * 100)}%` }]} />
          </View>
          <View style={styles.medalCounts}>
            {(['gold', 'silver', 'bronze'] as MedalTier[]).map(t => (
              <View key={t} style={styles.medalRow}>
                <View style={[styles.medalDot, { backgroundColor: MEDAL_COLORS[t] }]} />
                <Text style={styles.medalCountText}>{mastery.counts[t]} {t}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {recommendation && recommendedScenario && (
        <View style={styles.recCard}>
          <Text style={styles.recEyebrow}>Recommended for you</Text>
          <Text style={styles.recTitle}>{recommendation.headline}</Text>
          <View style={styles.recFooter}>
            <Text style={styles.recMeta} numberOfLines={1}>{recommendedScenario.label} · last score {recommendation.score}</Text>
            <Touchable style={styles.recButton} onPress={() => handleSelectScenario(recommendedScenario)} disabled={loading}>
              <Text style={styles.recButtonText}>Start</Text>
              <Ionicons name="arrow-forward" size={16} color="#fff" />
            </Touchable>
          </View>
        </View>
      )}

      <View style={styles.segment} accessibilityRole="tablist">
        {([['technician', 'Technician'], ['bizdev', 'Business development']] as const).map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={[styles.segmentItem, tab === key && styles.segmentItemOn]}
          >
            <Text style={[styles.segmentText, tab === key && styles.segmentTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {visibleSections.map(sec => (
        <View key={sec.title} style={styles.group}>
          <Text style={styles.sectionHeader}>{sec.title}</Text>
          {sec.data.map(renderRow)}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.lg },

  header: { gap: 4 },
  greeting: { fontSize: 13, color: colors.textMuted },
  screenTitle: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.3 },
  streakWrap: {},

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg - 4, gap: 12 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  cardMeta: { color: colors.textMuted, fontSize: 13 },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.accent },
  medalCounts: { flexDirection: 'row', gap: 16 },
  medalCountText: { color: '#C7C7CC', fontSize: 13 },

  recCard: { backgroundColor: 'rgba(14,165,233,0.10)', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderAccent, padding: 18, gap: 10 },
  recEyebrow: { color: colors.accentLight, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  recTitle: { color: colors.text, fontSize: 17, fontWeight: '700', lineHeight: 22 },
  recFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  recMeta: { color: colors.textMuted, fontSize: 13, flex: 1 },
  recButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.accent },
  recButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },

  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentItemOn: { backgroundColor: colors.surfaceHigh },
  segmentText: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  segmentTextOn: { color: colors.text },

  group: { gap: 10 },
  sectionHeader: { color: colors.textMuted, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 72,
    gap: spacing.md,
  },
  iconWrap: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  rowText: { flex: 1, gap: 3, minWidth: 0 },
  label: { color: colors.text, fontSize: 15, fontWeight: '600' },
  description: { color: colors.textMuted, fontSize: 13 },
  rowMeta: { alignItems: 'flex-end', gap: 4, flexShrink: 0 },
  medalRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  medalDot: { width: 8, height: 8, borderRadius: 4 },
  medalText: { fontSize: 12, fontWeight: '600' },
  best: { color: colors.textMuted, fontSize: 12 },
});
