import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, Pressable, LayoutAnimation } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';
import { Persona } from '../../../lib/types';
import { useAuth } from '../../../context/AuthContext';
import { Touchable } from '../../../components/Touchable';
import { colors, spacing, radius } from '../../../lib/theme';
import { getScenarioConfig, Difficulty } from '../../../lib/scenarios';
import { type ContactMode, getContactModeOptions } from '../../../lib/contact-mode';

const DEFAULT_ORG_ID = '00000000-0000-0000-0000-000000000001';

// Plain-language summary of DIFFICULTY_MODIFIERS in lib/scenarios.ts — keep in sync.
const DIFFICULTY_COPY: Record<Difficulty, (name: string) => string> = {
  easy: (n) => `${n} starts guarded but warms up once you show empathy. One small objection.`,
  medium: (n) => `${n} brushes off your first attempt and raises one or two real objections.`,
  hard: (n) => `${n} opens dismissive and pushes back hard. You'll need a compelling close.`,
};

function initials(name: string): string {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

export default function PreCallScreen() {
  const { personaId } = useLocalSearchParams<{ personaId: string; scenarioType: string }>();
  const { profile } = useAuth();
  const [persona, setPersona] = useState<Persona | null>(null);
  const [loading, setLoading] = useState(true);
  const [shuffling, setShuffling] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [contactMode, setContactMode] = useState<ContactMode>('phone');
  const [tipsOpen, setTipsOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!personaId) return;
    supabase
      .from('personas')
      .select('*')
      .eq('id', personaId)
      .single()
      .then(({ data }) => {
        setPersona(data);
        setLoading(false);
      });
  }, [personaId]);

  // Re-roll to a different random persona in the same scenario, without leaving the screen.
  const handleShuffle = async () => {
    if (!persona || shuffling) return;
    setShuffling(true);
    const fetchFor = (orgId: string) =>
      supabase
        .from('personas')
        .select('*')
        .eq('scenario_type', persona.scenario_type)
        .eq('is_active', true)
        .eq('organization_id', orgId)
        .neq('id', persona.id)
        .limit(20);
    const orgId = profile?.organization_id ?? DEFAULT_ORG_ID;
    let { data } = await fetchFor(orgId);
    if ((!data || data.length === 0) && orgId !== DEFAULT_ORG_ID) {
      ({ data } = await fetchFor(DEFAULT_ORG_ID));
    }
    if (data && data.length > 0) {
      setPersona(data[Math.floor(Math.random() * data.length)] as Persona);
    }
    setShuffling(false);
  };

  const handleStartCall = () => {
    if (!persona) return;
    router.push({
      pathname: '/(tabs)/train/call',
      params: { personaId: persona.id, difficulty, contactMode },
    });
  };

  if (loading || !persona) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} size="large" />
        <Text style={styles.loadingText}>Loading scenario…</Text>
      </View>
    );
  }

  const scenario = getScenarioConfig(persona.scenario_type);
  const contactModeOptions = scenario ? getContactModeOptions(scenario) : [];
  const firstName = persona.name.split(' ')[0];
  const inPerson = contactMode !== 'phone';
  const goal = (inPerson && scenario?.goalInPerson) || scenario?.goal;
  const startVerb = inPerson ? 'Start visit' : 'Start call';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <Touchable style={styles.back} onPress={() => router.back()} accessibilityLabel="Back to scenarios">
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>{scenario?.techRole ?? 'Technician'}</Text>
            <Text style={styles.scenarioTitle} numberOfLines={1}>{scenario?.label ?? persona.scenario_type}</Text>
          </View>
        </View>

        {/* Persona hero */}
        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(persona.name)}</Text>
          </View>
          <Text style={styles.name}>{persona.name}</Text>
          {!!persona.personality_type && (
            <View style={styles.traitChip}>
              <Text style={styles.traitText}>{persona.personality_type}</Text>
            </View>
          )}
          {!!persona.brief_description && (
            <Text style={styles.brief}>{persona.brief_description}</Text>
          )}
          <Touchable style={styles.shuffle} onPress={handleShuffle} disabled={shuffling} accessibilityLabel="Practice with a different person">
            {shuffling
              ? <ActivityIndicator size="small" color={colors.text} />
              : <Ionicons name="shuffle-outline" size={16} color={colors.text} />}
            <Text style={styles.shuffleText}>Different person</Text>
          </Touchable>
        </View>

        {/* Contact mode */}
        {contactModeOptions.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.label}>How you meet</Text>
            <View style={styles.segment}>
              {contactModeOptions.map(({ value, label }) => (
                <Pressable
                  key={value}
                  onPress={() => setContactMode(value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: contactMode === value }}
                  style={[styles.segmentItem, contactMode === value && styles.segmentItemOn]}
                >
                  <Text style={[styles.segmentText, contactMode === value && styles.segmentTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Difficulty */}
        <View style={styles.block}>
          <Text style={styles.label}>Difficulty</Text>
          <View style={styles.segment}>
            {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
              <Pressable
                key={d}
                onPress={() => setDifficulty(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: difficulty === d }}
                style={[styles.segmentItem, difficulty === d && styles.segmentItemOn]}
              >
                <Text style={[styles.segmentText, difficulty === d && styles.segmentTextOn]}>
                  {d.charAt(0).toUpperCase() + d.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.difficultyDesc}>{DIFFICULTY_COPY[difficulty](firstName)}</Text>
        </View>

        {/* Opening line */}
        <View style={styles.card}>
          <Text style={styles.label}>They'll open with</Text>
          {!inPerson && persona.first_message ? (
            <Text style={styles.opener}>“{persona.first_message}”</Text>
          ) : (
            <Text style={styles.openerMuted}>
              {firstName} greets you in person. No script, so listen and react.
            </Text>
          )}
        </View>

        {/* Goal */}
        {!!goal && (
          <View style={styles.goalCard}>
            <Ionicons name="flag-outline" size={20} color={colors.scoreGreen} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.label, { color: colors.scoreGreen, marginBottom: 0 }]}>Your goal</Text>
              <Text style={styles.goalText}>{goal}</Text>
            </View>
          </View>
        )}

        {/* Tips */}
        <View style={styles.card}>
          <Pressable
            style={styles.tipsHeader}
            onPress={() => { LayoutAnimation.easeInEaseOut(); setTipsOpen(o => !o); }}
            accessibilityRole="button"
            accessibilityState={{ expanded: tipsOpen }}
          >
            <Text style={styles.tipsTitle}>Before you start</Text>
            <Ionicons name={tipsOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </Pressable>
          {tipsOpen && (
            <View style={{ gap: 8, paddingTop: 4 }}>
              <Text style={styles.tipLine}>Speak naturally. They respond in real time.</Text>
              <Text style={styles.tipLine}>Handle objections, then ask for the next step.</Text>
              <Text style={styles.tipLine}>You're scored against your team's playbook when the call ends.</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Touchable style={styles.button} onPress={handleStartCall}>
          <Ionicons name={inPerson ? 'walk-outline' : 'call'} size={20} color="#fff" />
          <Text style={styles.buttonText}>{startVerb} with {firstName}</Text>
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  loadingText: { color: colors.textMuted, fontSize: 14 },

  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.lg, gap: 18 },

  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: colors.textMuted, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  scenarioTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },

  hero: { alignItems: 'center', gap: 12, padding: 20, paddingTop: 24, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#0D2A3A', borderWidth: 1, borderColor: colors.borderAccent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.accentLight, fontSize: 32, fontWeight: '600' },
  name: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
  traitChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.surfaceHigh },
  traitText: { color: '#C7C7CC', fontSize: 12, fontWeight: '600' },
  brief: { color: '#C7C7CC', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  shuffle: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.borderStrong },
  shuffleText: { color: colors.text, fontSize: 13, fontWeight: '600' },

  block: { gap: 8 },
  label: { color: colors.textMuted, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 2 },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentItemOn: { backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderStrong },
  segmentText: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  segmentTextOn: { color: colors.text },
  difficultyDesc: { color: colors.textMuted, fontSize: 13, lineHeight: 18, minHeight: 36 },

  card: { gap: 8, padding: spacing.md + 2, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  opener: { color: colors.text, fontSize: 16, lineHeight: 23, fontStyle: 'italic' },
  openerMuted: { color: '#C7C7CC', fontSize: 14, lineHeight: 20 },

  goalCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: 'rgba(48,209,88,0.08)', borderWidth: 1, borderColor: 'rgba(48,209,88,0.25)' },
  goalText: { color: colors.text, fontSize: 14, fontWeight: '600' },

  tipsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  tipsTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  tipLine: { color: '#C7C7CC', fontSize: 14, lineHeight: 20 },

  footer: { paddingHorizontal: spacing.lg, paddingTop: 14, paddingBottom: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  button: { flexDirection: 'row', gap: 10, backgroundColor: colors.accent, borderRadius: 16, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
