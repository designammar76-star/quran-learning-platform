import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, View } from 'react-native';

const sessions = [
  { id: 'session-1', student: 'ليان محمود', surah: 'الفاتحة', type: 'جلسة مراجعة', date: 'الأربعاء · ٤:٣٠ م', state: 'موعد افتراضي' },
  { id: 'session-2', student: 'آدم خالد', surah: 'الناس', type: 'تثبيت حفظ', date: 'الخميس · ٥:٠٠ م', state: 'موعد افتراضي' },
  { id: 'session-3', student: 'نور أحمد', surah: 'الفلق', type: 'متابعة التقدم', date: 'السبت · ٦:٠٠ م', state: 'موعد افتراضي' },
];

export default function TeacherRecitationsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();

  return (
    <PreviewPage
      role="teacher"
      title="مركز التسميع والتقييم"
      subtitle="تنظيم جلسات الاستماع والمراجعة التعليمية."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewCard tone="cream">
        <View style={styles.noticeHeading}>
          <AppIcon name="mic" color="#A77B24" size={23} />
          <Text style={styles.noticeTitle}>التسجيل الصوتي غير مفعّل</Text>
        </View>
        <Text style={styles.noticeBody}>هذه الصفحة تعرض تخطيطاً تجريبياً للجلسات فقط. لا توجد ملفات صوتية أو تسجيل أو تشغيل أو تنزيل، إلى أن تُعتمد سياسة الخصوصية والتخزين والاحتفاظ.</Text>
      </PreviewCard>

      <PreviewSection title="مراجعة مواهب التلاوة" subtitle="القبول الفني قرار يدوي من معلم مختص.">
        <PreviewCard tone="mint">
          <View style={styles.noticeHeading}>
            <AppIcon name="sparkles" color="#087C68" size={22} />
            <Text style={styles.noticeTitle}>قائمة مراجعة المواهب</Text>
          </View>
          <Text style={styles.noticeBody}>ستظهر هنا التسجيلات التي أرسلها الطلاب للمراجعة. لا تُشترط موافقة ولي الأمر لقبول الطلب أو بدء التقييم الفني؛ وتظل التسجيلات خاصة ولا تُنشر تلقائياً.</Text>
          <View style={styles.sessionTop}>
            <PreviewPill label="نموذج توضيحي فقط" tone="muted" />
            <View style={styles.sessionCopy}>
              <Text style={styles.student}>طلب تلاوة تجريبي</Text>
              <Text style={styles.surah}>لا يوجد تسجيل حقيقي متاح للمراجعة</Text>
            </View>
            <View style={styles.mic}><AppIcon name="shield" color="#087C68" size={21} /></View>
          </View>
          <View style={styles.reviewRule}>
            <Text style={styles.reviewRuleTitle}>بوابة القبول الإلزامية</Text>
            <Text style={styles.reviewRuleBody}>٦٠٪ على الأقل، مع سلامة المخارج وصحة أساسيات التجويد. لا يمكن تجاوز الشرطين الإلزاميين بالنتيجة الرقمية.</Text>
          </View>
          <Text style={styles.reviewRuleBody}>يسجل المعلم درجته وملاحظاته، ثم يختار يدوياً: قبول فني، طلب إعادة التسجيل/التدريب، أو رفض مسبب.</Text>
        </PreviewCard>
      </PreviewSection>

      <PreviewSection title="جلسات مقترحة" subtitle="أمثلة افتراضية على قائمة متابعة المعلم.">
        {sessions.map((session) => (
          <PreviewCard key={session.id}>
            <View style={styles.sessionTop}>
              <PreviewPill label={session.state} tone="muted" />
              <View style={styles.sessionCopy}>
                <Text style={styles.student}>{session.student}</Text>
                <Text style={styles.surah}>سورة {session.surah} · {session.type}</Text>
              </View>
              <View style={styles.mic}><AppIcon name="mic" color="#087C68" size={21} /></View>
            </View>
            <PreviewRow label="موعد توضيحي" value={session.date} icon="calendar" />
            <PreviewRow label="ملف التلاوة" value="غير متوفر في المعاينة" />
          </PreviewCard>
        ))}
      </PreviewSection>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  reviewRule: { backgroundColor: '#FFFFFF', borderRadius: 13, padding: 11, gap: 5, borderWidth: 1, borderColor: '#DCEDE4' },
  reviewRuleTitle: { color: '#087C68', fontSize: 11, fontWeight: '900', textAlign: 'right' },
  reviewRuleBody: { color: '#64756F', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  noticeHeading: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  noticeTitle: { color: '#76591D', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  noticeBody: { color: '#6F623F', fontSize: 10, lineHeight: 19, textAlign: 'right' },
  sessionTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9 },
  sessionCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  student: { color: '#173A32', fontSize: 12, fontWeight: '900' },
  surah: { color: '#75847E', fontSize: 9 },
  mic: { width: 39, height: 39, borderRadius: 14, backgroundColor: '#EAF5F1', alignItems: 'center', justifyContent: 'center' },
});
