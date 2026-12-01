import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../../lib/supabase';
import { Persona } from '../../../lib/types';
import PersonaCard from '../../../components/PersonaCard';
import { colors, spacing, radius } from '../../../lib/theme';
import { getScenarioConfig, Difficulty } from '../../../lib/scenarios';
import { type ContactMode, getContactModeOptions } from '../../../lib/contact-mode';

export default function PreCallScreen() {
  const { personaId, scenarioType } = useLocalSearchParams<{ personaId: string; scenarioType: string }>();
  const [persona, setPersona] = useState<Persona | null>(null);
  const [loading, setLoading] = useState(true);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [contactMode, setContactMode] = useState<ContactMode>('phone');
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

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
      {/* Scenario label */}
      <View style={styles.scenarioPill}>
        <Text style={styles.scenarioPillText}>{scenario?.label ?? persona.scenario_type}</Text>
      </View>

      {/* Persona info — compact hides the long description */}
      <PersonaCard persona={persona} compact />

      {/* Role context */}
      <View style={styles.roleCard}>
        <Text style={styles.roleLabel}>Your role</Text>
        <Text style={styles.roleValue}>{scenario?.techRole ?? 'Technician'}</Text>
      </View>

      {/* Difficulty */}
      <View style={styles.difficultyCard}>
        <Text style={styles.difficultyTitle}>Difficulty</Text>
        <View style={styles.difficultyRow}>
          {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
            <TouchableOpacity
              key={d}
              style={[
                styles.difficultyPill,
                difficulty === d && (
                  d === 'easy' ? styles.diffPillEasy :
                  d === 'hard' ? styles.diffPillHard :
                  styles.diffPillMedium
                ),
              ]}
              onPress={() => setDifficulty(d)}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.difficultyPillText,
                difficulty === d && styles.difficultyPillTextActive,
              ]}>
                {d.charAt(0).toUpperCase() + d.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Contact mode */}
      {contactModeOptions.length > 0 && (
        <View style={styles.difficultyCard}>
          <Text style={styles.difficultyTitle}>How are you reaching them?</Text>
          <View style={styles.difficultyRow}>
            {contactModeOptions.map(({ value, label }) => (
              <TouchableOpacity
                key={value}
                style={[styles.difficultyPill, contactMode === value && styles.diffPillMedium]}
                onPress={() => setContactMode(value)}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.difficultyPillText,
                  contactMode === value && styles.difficultyPillTextActive,
                ]}>
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Opening line */}
      {!!persona.first_message && contactMode === 'phone' && (
        <View style={styles.openingCard}>
          <Text style={styles.openingLabel}>They'll say</Text>
          <Text style={styles.openingText}>"{persona.first_message}"</Text>
        </View>
      )}

      {/* Tips */}
      <View style={styles.tipsCard}>
        <Text style={styles.tipsTitle}>Before you call</Text>
        <Text style={styles.tipLine}>• Speak naturally — the AI will respond in real time</Text>
        <Text style={styles.tipLine}>• Try to handle objections and close</Text>
        <Text style={styles.tipLine}>• You'll get scored when the call ends</Text>
      </View>
      </ScrollView>

      {/* CTA — pinned outside scroll so it's always visible */}
      <TouchableOpacity
        style={styles.button}
        onPress={handleStartCall}
        activeOpacity={0.85}
      >
        <Ionicons name="mic" size={22} color="#fff" style={{ marginRight: spacing.sm }} />
        <Text style={styles.buttonText}>Start Call</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  loadingText: { color: colors.textMuted, fontSize: 14 },

  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.lg },
  scroll: { paddingTop: spacing.lg, paddingBottom: spacing.md },

  scenarioPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(2,132,199,0.15)',
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
  },
  scenarioPillText: {
    color: colors.accentLight,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },

  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleLabel: { color: colors.textMuted, fontSize: 13 },
  roleValue: { color: colors.text, fontSize: 14, fontWeight: '600' },

  difficultyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  difficultyTitle: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing.sm },
  difficultyRow: { flexDirection: 'row', gap: spacing.sm },
  difficultyPill: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  diffPillEasy: { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: 'rgba(16,185,129,0.4)' },
  diffPillMedium: { backgroundColor: 'rgba(14,165,233,0.15)', borderColor: 'rgba(56,189,248,0.4)' },
  diffPillHard: { backgroundColor: 'rgba(239,68,68,0.15)', borderColor: 'rgba(239,68,68,0.4)' },
  difficultyPillText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  difficultyPillTextActive: { color: colors.text },

  openingCard: {
    backgroundColor: 'rgba(2,132,199,0.08)',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.2)',
  },
  openingLabel: {
    color: colors.accentLight,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.xs,
  },
  openingText: {
    color: colors.text,
    fontSize: 14,
    fontStyle: 'italic',
    lineHeight: 22,
  },

  tipsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  tipsTitle: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing.xs },
  tipLine: { color: colors.textMuted, fontSize: 13, lineHeight: 20 },

  button: {
    flexDirection: 'row',
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.lg,
    minHeight: 58,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 6,
  },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '700', letterSpacing: 0.1 },
});
