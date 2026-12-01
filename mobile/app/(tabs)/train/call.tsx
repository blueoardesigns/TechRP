import { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, FlatList, StyleSheet, ActivityIndicator, SafeAreaView, Animated, Easing,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import VoiceWave from '../../../components/VoiceWave';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../lib/supabase';
import { Persona, TranscriptEntry } from '../../../lib/types';
import { getVapi, isVapiAvailable } from '../../../lib/vapi';
import { VAPI_ASSISTANT_ID, GROQ_MODEL, pickVoice, getScenarioConfig, DIFFICULTY_MODIFIERS, Difficulty } from '../../../lib/scenarios';
import { type ContactMode, getContactModeModifier, isContactMode } from '../../../lib/contact-mode';
import TranscriptMessage from '../../../components/TranscriptMessage';
import { colors, spacing, radius } from '../../../lib/theme';

type CallStatus = 'connecting' | 'connected' | 'ending';

export default function CallScreen() {
  const { personaId, difficulty: diffParam, contactMode: modeParam } = useLocalSearchParams<{
    personaId: string; difficulty?: string; contactMode?: string;
  }>();
  const difficulty: Difficulty = (['easy', 'medium', 'hard'].includes(diffParam ?? '') ? diffParam : 'medium') as Difficulty;
  const contactMode: ContactMode = isContactMode(modeParam) ? modeParam : 'phone';
  const [persona, setPersona] = useState<Persona | null>(null);
  const [messages, setMessages] = useState<TranscriptEntry[]>([]);
  const [callStatus, setCallStatus] = useState<CallStatus>('connecting');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const breathe = useRef(new Animated.Value(1)).current;
  const listRef = useRef<FlatList>(null);
  const messagesRef = useRef<TranscriptEntry[]>([]);
  const callStartRef = useRef<Date>(new Date());
  const vapiCallIdRef = useRef<string | null>(null);
  const everConnectedRef = useRef(false);
  const personaRef = useRef<Persona | null>(null);
  const router = useRouter();

  // Call timer: counts only while connected.
  useEffect(() => {
    if (callStatus !== 'connected') return;
    const t = setInterval(() => setSecs(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [callStatus]);

  // Avatar "breathes" while connecting so the wait feels alive.
  useEffect(() => {
    if (callStatus !== 'connecting' || startupError) { breathe.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1.045, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [callStatus, startupError, breathe]);

  useEffect(() => {
    if (!personaId) return;
    if (!isVapiAvailable()) {
      setCallStatus('connecting');
      return;
    }
    supabase.from('personas').select('*').eq('id', personaId).single().then(({ data }) => {
      if (data) {
        personaRef.current = data as Persona;
        setPersona(data);
        startCall(data);
      }
    });
    return () => {
      try { getVapi().stop(); } catch (_) {}
    };
  }, [personaId]);

  const startCall = async (p: Persona) => {
    const vapi = getVapi();
    const voiceId = pickVoice(p);

    // Clear any stale listeners from a previous session before registering new ones.
    vapi.removeAllListeners();

    vapi.on('call-start', () => {
      everConnectedRef.current = true;
      setCallStatus('connected');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    });
    vapi.on('speech-start', () => setIsSpeaking(true));
    vapi.on('speech-end', () => setIsSpeaking(false));
    vapi.on('message', (msg: any) => {
      if (msg.type === 'transcript' && msg.transcriptType === 'final') {
        const entry: TranscriptEntry = {
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.transcript,
          timestamp: new Date().toISOString(),
        };
        messagesRef.current = [...messagesRef.current, entry];
        setMessages([...messagesRef.current]);
      }
    });
    vapi.on('call-end', () => handleCallEnd());
    vapi.on('error', (e: any) => {
      const errStr = (() => {
        try { return JSON.stringify(e); } catch { return String(e); }
      })();
      console.error('[Vapi] error:', errStr);
      // Cache so the assessment error screen can surface it later
      AsyncStorage.setItem('last_grading_error', `Vapi error during call: ${errStr.slice(0, 500)}`).catch(() => {});
    });

    callStartRef.current = new Date();
    vapiCallIdRef.current = null;
    try {
      const scenario = getScenarioConfig(p.scenario_type);
      const openingOverrides = contactMode === 'phone'
        ? { firstMessage: p.first_message }
        : { firstMessageMode: 'assistant-speaks-first-with-model-generated-message' };

      const callInfo = await vapi.start(VAPI_ASSISTANT_ID, {
        model: {
          provider: 'groq',
          model: GROQ_MODEL,
          messages: [{
            role: 'system',
            content:
              DIFFICULTY_MODIFIERS[difficulty] +
              getContactModeModifier(contactMode, scenario?.group ?? 'technician') +
              p.system_prompt,
          }],
        },
        voice: { provider: '11labs', voiceId, model: 'eleven_flash_v2_5', speed: 1.07 },
        ...openingOverrides,
        maxDurationSeconds: 600,
      } as any);
      if ((callInfo as any)?.id) vapiCallIdRef.current = (callInfo as any).id;
    } catch (e: any) {
      console.error('[Vapi] start failed:', e);
      setStartupError(e?.message ?? 'Could not start the call. Check your network or microphone permission.');
      setCallStatus('connecting');
    }
  };

  const handleEndCall = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCallStatus('ending');
    getVapi().stop();
  };

  const navigatedRef = useRef(false);
  const navigateToAssessment = (sessionId: string) => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    router.replace({
      pathname: '/(tabs)/train/assessment',
      params: { sessionId },
    });
  };

  const handleCallEnd = async () => {
    setCallStatus('ending');
    if (everConnectedRef.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    // Guard: if there's no transcript, there's nothing to grade. This covers both
    // "call never connected" AND "call connected but ended before any final
    // transcript was captured" (which previously saved an empty session and then
    // hit /api/assess with messages: [] → 400).
    if (messagesRef.current.length === 0) {
      const reason = everConnectedRef.current
        ? 'Call connected but ended before any speech was captured.'
        : 'Call never connected.';
      console.warn('[CallEnd] Empty transcript — returning to train screen without saving. Reason:', reason);
      await AsyncStorage.setItem('last_grading_error', `${reason} Try training again — check microphone permission and network.`).catch(() => {});
      if (!navigatedRef.current) {
        navigatedRef.current = true;
        router.replace('/(tabs)/train');
      }
      return;
    }

    const activePersona = personaRef.current ?? persona;
    if (!activePersona) {
      console.warn('[CallEnd] No persona — navigating away anyway');
      await AsyncStorage.setItem('last_save_error', 'No persona loaded when call ended.');
      navigateToAssessment('');
      return;
    }
    const transcript = messagesRef.current;
    const pendingPayload = {
      persona_id: activePersona.id,
      persona_name: activePersona.name,
      persona_scenario_type: activePersona.scenario_type,
      transcript,
      assessment: null,
      contact_mode: contactMode,
      vapi_call_id: vapiCallIdRef.current,
      started_at: callStartRef.current.toISOString(),
      ended_at: new Date().toISOString(),
    };
    // ALWAYS cache the transcript locally first so it's never lost
    try {
      await AsyncStorage.setItem('pending_session', JSON.stringify(pendingPayload));
      await AsyncStorage.removeItem('last_save_error');
    } catch (e) { console.warn('[CallEnd] AsyncStorage cache failed:', e); }

    // Hard ceiling: ALWAYS navigate within 15s.
    const failsafe = setTimeout(() => {
      console.warn('[CallEnd] Save failsafe fired (15s) — navigating without sessionId');
      AsyncStorage.setItem('last_save_error', 'Save took longer than 15 seconds. Your transcript is cached and can be retried.').catch(() => {});
      navigateToAssessment('');
    }, 15000);

    try {
      const { data: authData } = await Promise.race([
        supabase.auth.getUser(),
        new Promise<any>((_, reject) => setTimeout(() => reject(new Error('auth timeout (5s)')), 5000)),
      ]);
      const userId = authData?.user?.id ?? null;
      if (!userId) throw new Error('No authenticated user');

      let organizationId: string | null = null;
      let profileUserId: string | null = null;
      try {
        const { data: profileData } = await Promise.race([
          supabase.from('users').select('id, organization_id').eq('auth_user_id', userId).single(),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('profile timeout (3s)')), 3000)),
        ]);
        organizationId = (profileData as any)?.organization_id ?? null;
        profileUserId = (profileData as any)?.id ?? null;
      } catch (e) {
        console.warn('[CallEnd] Profile fetch failed, continuing without org:', e);
      }

      const insertPayload: any = { ...pendingPayload, user_id: profileUserId ?? userId, organization_id: organizationId };

      const insertResult: any = await Promise.race([
        supabase.from('training_sessions').insert(insertPayload).select('id').single(),
        new Promise<any>((_, reject) => setTimeout(() => reject(new Error('insert timeout (10s)')), 10000)),
      ]);
      if (insertResult?.error) {
        console.error('[CallEnd] Insert error:', JSON.stringify(insertResult.error));
        throw new Error(insertResult.error.message || insertResult.error.code || 'DB insert failed');
      }
      const sessionId = (insertResult?.data as { id: string } | null)?.id ?? '';
      if (!sessionId) throw new Error('Insert returned no session id');

      // Success — clear cache
      await AsyncStorage.removeItem('pending_session').catch(() => {});
      clearTimeout(failsafe);
      navigateToAssessment(sessionId);
    } catch (e: any) {
      const errMsg = e?.message ?? String(e);
      console.error('[CallEnd] Save flow exception:', errMsg);
      await AsyncStorage.setItem('last_save_error', errMsg).catch(() => {});
      clearTimeout(failsafe);
      navigateToAssessment('');
    }
  };

  const speakerLabel = persona?.speaker_label ?? 'Contact';
  const personaInitials = persona?.name
    ? persona.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';

  if (!isVapiAvailable()) {
    return (
      <View style={styles.container}>
        <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <Ionicons name="mic-off-outline" size={48} color={colors.textDim} />
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 16, textAlign: 'center' }}>
            Voice calls require a device build
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 8, textAlign: 'center', lineHeight: 22 }}>
            This feature isn't available in Expo Go. Install via TestFlight to make calls.
          </Text>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeTop}>
        {/* Call header */}
        <View style={styles.header}>
          {/* Avatar + status */}
          <View style={styles.avatarSection}>
            <View style={styles.timerPill}>
              {callStatus === 'connected' && <View style={[styles.liveDot, styles.liveDotActive]} />}
              <Text style={styles.timerText}>
                {callStatus === 'connecting'
                  ? 'Calling…'
                  : `${callStatus === 'ending' ? 'Call ended' : 'Live'} · ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`}
              </Text>
            </View>
            <Animated.View style={[
              styles.avatarRing,
              callStatus === 'connected' && isSpeaking && styles.avatarRingActive,
              { transform: [{ scale: breathe }] },
            ]}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{personaInitials}</Text>
              </View>
            </Animated.View>
            <Text style={styles.personaName} numberOfLines={1}>
              {persona?.name ?? 'Connecting…'}
            </Text>
            <VoiceWave active={callStatus === 'connected' && isSpeaking} idle={callStatus === 'connected'} />
            <View style={styles.statusRow}>
              {callStatus === 'connecting' && !startupError && (
                <>
                  <ActivityIndicator color={colors.accentLight} size="small" />
                  <Text style={styles.statusText}>Connecting…</Text>
                </>
              )}
              {startupError && (
                <Text style={[styles.statusText, { color: '#f87171' }]} numberOfLines={2}>
                  Couldn't connect
                </Text>
              )}
              {callStatus === 'connected' && (
                <>
                  <Text style={[styles.statusText, isSpeaking && styles.statusTextActive]}>
                    {isSpeaking ? `${speakerLabel} is speaking` : 'Your turn'}
                  </Text>
                </>
              )}
              {callStatus === 'ending' && (
                <>
                  <ActivityIndicator color={colors.textMuted} size="small" />
                  <Text style={styles.statusText}>Grading your call…</Text>
                </>
              )}
            </View>
          </View>
        </View>
      </SafeAreaView>

      {/* Live transcript */}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => (
          <TranscriptMessage role={item.role} content={item.content} speakerLabel={speakerLabel} />
        )}
        contentContainerStyle={styles.transcript}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="chatbubbles-outline" size={32} color={colors.textDim} />
            <Text style={styles.emptyText}>Conversation will appear{`\n`}as you speak…</Text>
          </View>
        }
      />

      {/* Startup error banner */}
      {startupError && (
        <View style={styles.startupErrorBanner}>
          <Ionicons name="warning-outline" size={18} color="#f87171" />
          <Text style={styles.startupErrorText}>{startupError}</Text>
        </View>
      )}

      {/* End call / Go back */}
      <SafeAreaView style={styles.safeBottom}>
        {startupError ? (
          <TouchableOpacity
            style={styles.endButton}
            onPress={() => router.replace('/(tabs)/train')}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color="#fff" />
            <Text style={styles.endButtonText}>Go Back</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.endButton, callStatus !== 'connected' && styles.endButtonDisabled]}
            onPress={handleEndCall}
            disabled={callStatus !== 'connected'}
            activeOpacity={0.8}
          >
            {callStatus === 'ending' ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="call" size={26} color="#fff" />
            )}
            <Text style={styles.endButtonText}>
              {callStatus === 'ending' ? 'Saving…' : 'End Call'}
            </Text>
          </TouchableOpacity>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  safeTop: { backgroundColor: colors.bg },
  safeBottom: { backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },

  header: {
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: 'center',
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },

  avatarSection: { alignItems: 'center', gap: spacing.sm },
  avatarRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  avatarRingActive: {
    borderColor: colors.accentLight,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 8,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#0D2A3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 28, fontWeight: '600', color: colors.accentLight },
  personaName: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.2,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statusText: { color: colors.textMuted, fontSize: 13 },
  statusTextActive: { color: colors.accentLight, fontWeight: '600' },
  timerPill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 32, paddingHorizontal: 14,
    borderRadius: 999, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border,
    marginBottom: spacing.md,
  },
  timerText: { color: colors.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  liveDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: colors.textDim,
  },
  liveDotActive: { backgroundColor: colors.scoreGreen },

  transcript: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  emptyWrap: { alignItems: 'center', marginTop: 60, gap: spacing.md },
  emptyText: {
    color: colors.textDim,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 22,
  },

  startupErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(248,113,113,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.3)',
    borderRadius: radius.md,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  startupErrorText: { flex: 1, color: '#fca5a5', fontSize: 13, lineHeight: 19 },

  endButton: {
    flexDirection: 'row',
    backgroundColor: colors.danger,
    borderRadius: radius.full,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 56,
    marginBottom: spacing.sm,
    shadowColor: colors.danger,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  endButtonDisabled: { opacity: 0.4 },
  endButtonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
