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

const rooms = [
  {
    id: 'room-1',
    name: 'حلقة النور',
    teacher: 'المعلمة سارة',
    type: 'جماعية',
    schedule: 'الأحد والثلاثاء · ٥:٠٠ م',
    members: '٨ طلاب',
    state: 'عضوية نشطة',
    tone: 'green' as const,
  },
  {
    id: 'room-2',
    name: 'مراجعة جزء عمّ',
    teacher: 'الأستاذ خالد',
    type: 'فردية',
    schedule: 'الاثنين · ٦:٣٠ م',
    members: 'تعلم فردي',
    state: 'بانتظار الموافقة',
    tone: 'gold' as const,
  },
];

export default function StudentClassroomsScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();

  return (
    <PreviewPage
      role="student"
      title="حلقاتي التعليمية"
      subtitle="مساحات التعلم والمتابعة مع معلمك."
      onBack={() => navigation.navigate('Home')}
    >
      <PreviewSection title="ملخص الحلقات" subtitle="بيانات توضيحية لا تمثل عضويات حقيقية.">
        <PreviewCard tone="mint">
          <PreviewRow label="الحلقات النشطة" value="١" icon="users" />
          <PreviewRow label="طلبات الانضمام" value="١" icon="calendar" />
          <PreviewRow label="المراسلة" value="غير متصلة" icon="bell" />
        </PreviewCard>
      </PreviewSection>

      <PreviewSection title="حلقاتي" subtitle="نموذج للبطاقات التي ستظهر بعد ربط حساب الطالب.">
        {rooms.map((room) => (
          <PreviewCard key={room.id}>
            <PreviewPill label={room.state} tone={room.tone} />
            <AppIcon name="users" color="#087C68" size={25} />
            <AppIcon name="book" color="#D5A943" size={18} />
            <PreviewRow label="اسم الحلقة" value={room.name} />
            <PreviewRow label="المعلم" value={room.teacher} />
            <PreviewRow label="نوع الحلقة" value={room.type} />
            <PreviewRow label="الموعد" value={room.schedule} icon="clock" />
            <PreviewRow label="السعة / المشاركون" value={room.members} />
          </PreviewCard>
        ))}
      </PreviewSection>
    </PreviewPage>
  );
}
