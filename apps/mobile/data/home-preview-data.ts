/**
 * Explicitly synthetic fixture data for visual preview in native React Native development.
 * Never use these values as production or account data.
 */
export const STUDENT_HOME_PREVIEW = {
  studentName: 'أحمد',
  completedStages: 12,
  weeklyTasks: 8,
  progressPercent: 85,
  currentStage: 'المرحلة الحالية',
  tasks: [
    {
      id: 'review',
      title: 'مراجعة الحفظ',
      subtitle: 'مهمتك التالية',
      badge: 'مطلوب',
      icon: 'book' as const,
      tone: 'gold' as const,
    },
    {
      id: 'recitation',
      title: 'التسميع',
      subtitle: 'نشاط مقترح',
      badge: 'اختبر تلاوتك',
      icon: 'mic' as const,
      tone: 'mint' as const,
    },
  ],
  teacherMessage: 'أحسنت يا بطل، استمر في رحلتك المميزة.',
};

export const TEACHER_HOME_PREVIEW = {
  teacherName: 'أحمد',
  metrics: [
    { id: 'students', icon: 'users' as const, label: 'طالبًا', value: '48', accent: '#087C68' },
    { id: 'classrooms', icon: 'calendar' as const, label: 'حلقات', value: '6', accent: '#087C68' },
    { id: 'pending', icon: 'check' as const, label: 'مهام معلقة', value: '12', accent: '#D5A943' },
    { id: 'progress', icon: 'chart' as const, label: 'معدل الإنجاز', value: '92%', accent: '#087C68' },
  ],
  schedule: [
    { id: 'morning-juniors', time: '09:00 ص', title: 'حلقة الصغار', activity: 'مراجعة الحفظ', tone: 'mint' as const },
    { id: 'advanced', time: '10:30 ص', title: 'حلقة المتقدمين', activity: 'التسميع', tone: 'gold' as const },
    { id: 'private', time: '07:00 م', title: 'حلقة خاصة', activity: 'مراجعة وتقييم', tone: 'mint' as const },
  ],
  upcomingRecitations: 2,
};
