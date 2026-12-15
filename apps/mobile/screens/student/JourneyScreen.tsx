import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewPill, PreviewRow, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { fetchStudentJourney, startJourneyStage } from '../../src/api/quran-journey';
import type { JourneyStage, StudentJourney } from '../../src/api/quran-journey';
const STATUS: Record<JourneyStage['status'], { label: string; tone: 'green' | 'gold' | 'muted' }> = {
  locked: { label: 'مقفلة', tone: 'muted' }, available: { label: 'متاحة للبدء', tone: 'gold' },
  in_progress: { label: 'قيد الحفظ', tone: 'green' }, submitted: { label: 'بانتظار المراجعة', tone: 'gold' },
  needs_revision: { label: 'تحتاج مراجعة', tone: 'gold' }, passed_pending_approval: { label: 'اجتازت الاختبار · بانتظار الاعتماد', tone: 'gold' },
  completed: { label: 'مكتملة', tone: 'green' },
};
export default function StudentJourneyScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const tokenRef = useRef<string | null>(token ?? null);
  const [journey, setJourney] = useState<StudentJourney | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyStage, setBusyStage] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const requestToken = token;
    if (!requestToken) { setJourney(null); setLoading(false); return; }
    try { const result = await fetchStudentJourney(requestToken); if (tokenRef.current === requestToken) { setJourney(result); setError(null); } }
    catch { if (tokenRef.current === requestToken) setError('تعذر تحميل رحلة الحفظ من الخادم.'); }
    finally { if (tokenRef.current === requestToken) setLoading(false); }
  }, [token]);
  useEffect(() => {
    tokenRef.current = token ?? null; setJourney(null); setBusyStage(null); setError(null); setLoading(Boolean(token));
    if (token) void refresh(); else setLoading(false);
    return () => { if (tokenRef.current === token) tokenRef.current = null; };
  }, [token, refresh]);
  const openStage = async (stage: JourneyStage) => {
    const requestToken = token;
    if (!requestToken || busyStage !== null || !['available', 'in_progress'].includes(stage.status)) return;
    setBusyStage(stage.stageNumber);
    try { await startJourneyStage(requestToken, stage.stageNumber); if (tokenRef.current !== requestToken) return; await refresh(); navigation.navigate('Quran'); }
    catch { if (tokenRef.current === requestToken) setError('لم نتمكن من بدء هذه المرحلة. قد تكون المرحلة السابقة لم تعتمد بعد.'); }
    finally { if (tokenRef.current === requestToken) setBusyStage(null); }
  };
  return <WorkspacePage role="student" title="رحلة الحفظ" subtitle="مسارك القرآني الكامل من الفاتحة إلى البقرة عبر ١١٤ مرحلة." onBack={() => navigation.navigate('Home')}>
    <PreviewCard tone="cream">
      <View style={styles.journeyTop}><View style={styles.journeyIcon}><AppIcon name="mapPin" color="#A77B24" size={25} /></View>
        <View style={styles.journeyCopy}><Text style={styles.journeyTitle}>مسارك القرآني</Text><Text style={styles.journeyBody}>تُحمّل حالات المراحل من حسابك في الخادم، ولا يستطيع التطبيق اعتماد مرحلة أو فتح التالية بنفسه.</Text></View>
      </View>
      {journey ? <><PreviewRow label="المراحل المكتملة" value={journey.completedCount + ' / ١١٤'} icon="check" /><PreviewRow label="المرحلة النشطة" value={journey.activeStageNumber ? String(journey.activeStageNumber) : 'لا توجد'} icon="book" /></> : null}
    </PreviewCard>
    {loading ? <ActivityIndicator color="#087C68" /> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <PreviewSection title="مراحل الحفظ" subtitle="تظهر المراحل الـ١١٤ وحالتها الفعلية بعد تحميل بيانات حسابك." trailing={String(journey?.stages.length ?? 0)}>
      {!loading && journey?.stages.length ? journey.stages.map(stage => {
        const status = STATUS[stage.status]; const actionable = stage.status === 'available' || stage.status === 'in_progress';
        return <PreviewCard key={stage.stageNumber}><View style={styles.stageRow}>
          <View style={styles.stageNumber}><Text style={styles.stageNumberText}>{stage.stageNumber}</Text></View>
          <View style={styles.stageCopy}><Text style={styles.stageName}>{stage.surahName}</Text><Text style={styles.stageState}>{stage.verseCount} آية · السورة رقم {stage.surahNumber}</Text></View>
          <PreviewPill label={status.label} tone={status.tone} />
        </View>
        {actionable ? <Pressable disabled={busyStage !== null} onPress={() => void openStage(stage)} style={[styles.startButton, busyStage !== null && styles.disabled]}><Text style={styles.startText}>{busyStage === stage.stageNumber ? 'جارٍ فتح المرحلة...' : stage.status === 'available' ? 'ابدأ الحفظ' : 'متابعة الحفظ'}</Text></Pressable> : null}
        </PreviewCard>;
      }) : !loading ? <PreviewEmptyState icon="book" title="تعذر عرض رحلة الحفظ" body="تحقق من اتصال الحساب والخادم ثم أعد المحاولة." /> : null}
    </PreviewSection>
    <Pressable onPress={() => { setLoading(true); void refresh(); }} style={styles.refresh}><AppIcon name="clock" color="#087C68" size={16} /><Text style={styles.refreshText}>تحديث الرحلة</Text></Pressable>
  </WorkspacePage>;
}
const styles = StyleSheet.create({
  journeyTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  journeyIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#FFF1C9', alignItems: 'center', justifyContent: 'center' },
  journeyCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  journeyTitle: { color: '#173A32', fontSize: 15, fontWeight: '900', textAlign: 'right' },
  journeyBody: { color: '#64756F', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  stageRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  stageNumber: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
  stageNumberText: { color: '#087C68', fontSize: 12, fontWeight: '900' },
  stageCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  stageName: { color: '#173A32', fontSize: 13, fontWeight: '900' },
  stageState: { color: '#75847E', fontSize: 9, textAlign: 'right' },
  startButton: { minHeight: 40, borderRadius: 11, backgroundColor: '#087C68', alignItems: 'center', justifyContent: 'center', marginTop: 9 },
  startText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  error: { color: '#A34D43', fontSize: 11, textAlign: 'right' },
  refresh: { minHeight: 40, flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
});
