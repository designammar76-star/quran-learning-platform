import { ApiError } from './api-client';

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;

  if (error.code === 'SESSION_EXPIRED' || error.code === 'AUTH_SESSION_UNAVAILABLE') {
    return 'انتهت جلسة الدخول أو تعذرت استعادتها. سجّل الدخول مجدداً.';
  }
  if (error.code === 'API_NOT_CONFIGURED') {
    return 'عنوان الخادم غير مضبوط في إعدادات التطبيق.';
  }
  if (error.code === 'API_TIMEOUT' || error.code === 'API_NETWORK_ERROR') {
    return 'تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.';
  }
  if (error.code === 'GUARDIAN_CONSENT_REQUIRED') {
    return 'لا يمكن إكمال العملية قبل توثيق موافقة ولي الأمر.';
  }
  if (error.code === 'TEACHER_VERIFICATION_PENDING') {
    return 'حساب المعلم لم يحصل على الاعتماد بعد.';
  }
  if (error.code === 'CLASSROOM_ALREADY_JOINED') {
    return 'أنت عضو بالفعل في هذه الحلقة.';
  }
  if (error.code === 'CLASSROOM_MEMBERSHIP_CLOSED') {
    return 'تعذر إعادة فتح طلب الانضمام السابق. تواصل مع المعلم.';
  }
  if (error.code === 'INDIVIDUAL_CLASSROOM_UNAVAILABLE' || error.code === 'INDIVIDUAL_CLASSROOM_FULL') {
    return 'هذه الحلقة الفردية غير متاحة حالياً لطالب آخر.';
  }
  if (error.code === 'TASK_DEADLINE_PASSED') {
    return 'انتهى موعد تسليم هذه المهمة.';
  }
  if (error.code === 'TASK_ASSIGNMENT_NOT_SUBMITTABLE') {
    return 'لا يمكن إعادة التسليم قبل طلب المعلم للمراجعة.';
  }
  if (error.status === 401) return 'يلزم تسجيل الدخول مجدداً للمتابعة.';
  if (error.status === 403) return 'لا تملك الصلاحية اللازمة لهذه العملية.';
  if (error.status === 404) return 'لم يعد هذا العنصر متاحاً لحسابك.';
  if (error.status === 409) return 'تعذر تنفيذ العملية بسبب تعارض في حالة العنصر.';
  return fallback;
}

export function formatArabicDate(value: string | null | undefined): string {
  if (!value) return 'غير محدد';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'غير محدد';
  return date.toLocaleDateString('ar', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function classroomTypeLabel(type: 'group' | 'individual'): string {
  return type === 'group' ? 'حلقة جماعية' : 'حلقة فردية';
}

export function taskTypeLabel(type: 'reading' | 'review'): string {
  return type === 'reading' ? 'قراءة' : 'مراجعة';
}

export function taskStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'assigned': return 'بانتظار البدء';
    case 'submitted': return 'بانتظار مراجعة المعلم';
    case 'passed': return 'اجتازت المراجعة';
    case 'needs_revision': return 'تحتاج إلى تعديل';
    case 'rejected': return 'لم تُقبل';
    default: return 'لا توجد محاولة بعد';
  }
}
