import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon } from '../../components/app-icon';
import {
  PreviewCard,
  PreviewPage,
  PreviewPill,
  PreviewRow,
  PreviewSection,
} from '../../components/preview-ui';
import { StyleSheet, Text, View } from 'react-native';

const messages = [
  {
    id: 'message-1',
    author: 'المعلمة سارة',
    time: 'اليوم · ٤:١٥ م',
    body: 'أحسنت في متابعة وردك اليومي. خصص وقتًا قصيرًا للمراجعة قبل اللقاء القادم.',
    kind: 'توجيه تعليمي',
  },
  {
    id: 'message-2',
    author: 'إدارة الحلقة',
    time: 'أمس · ٧:٠٠ م',
    body: 'موعد اللقاء القادم مخصص لمراجعة المحفوظ والاستماع إلى أسئلة الطلاب.',
    kind: 'إعلان الحلقة',
  },
];

export default function StudentCommunicationScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <PreviewPage
      role="student"
      title="التواصل مع معلمك"
      subtitle="إعلانات الحلقة والتوجيهات التعليمية في مكان واحد."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewSection title="صندوق الرسائل" subtitle="أمثلة محلية لتوضيح شكل المحادثة.">
        <PreviewCard tone="mint">
          <View style={styles.summary}>
            <View style={styles.iconCircle}>
              <AppIcon name="message" color="#087C68" size={22} />
            </View>
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryTitle}>التواصل مرتبط بالحلقات</Text>
              <Text style={styles.summaryBody}>في النسخة الفعلية ستظهر هنا محادثات المعلم والطالب وفق العلاقة التعليمية وصلاحياتها.</Text>
            </View>
          </View>
          <PreviewRow label="الرسائل الخاصة" value="طالب ↔ معلمه فقط" />
          <PreviewRow label="رسائل الحلقة" value="ضمن أعضاء الحلقة" />
        </PreviewCard>
      </PreviewSection>

      <PreviewSection title="أمثلة على الرسائل" subtitle="لا يوجد إرسال أو استقبال حقيقي في هذه المعاينة.">
        {messages.map((message) => (
          <PreviewCard key={message.id}>
            <View style={styles.messageTop}>
              <PreviewPill label={message.kind} tone="blue" />
              <Text style={styles.author}>{message.author}</Text>
            </View>
            <Text style={styles.messageBody}>{message.body}</Text>
            <Text style={styles.time}>{message.time}</Text>
          </PreviewCard>
        ))}
      </PreviewSection>
    </PreviewPage>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  iconCircle: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  summaryCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  summaryTitle: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  summaryBody: { color: '#64756F', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  messageTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  author: { color: '#173A32', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  messageBody: { color: '#465A52', fontSize: 12, lineHeight: 22, textAlign: 'right' },
  time: { color: '#8B9A93', fontSize: 9, textAlign: 'left' },
});
