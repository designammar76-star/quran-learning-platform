import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { AppIcon } from '../../components/app-icon';
import type { TeacherTabParamList } from '../../navigation/types';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { fetchChatMessages, fetchOlderChatMessages, hasOlderChatMessages, fetchConversations, fetchMessagingContacts, openPrivateConversation, sendChatMessage } from '../../src/api/classrooms-messaging';
import type { ChatMessage, Conversation, MessagingContact } from '../../src/api/classrooms-messaging';

export default function TeacherCommunicationScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();
  const route = useRoute<RouteProp<TeacherTabParamList, 'Communication'>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const sessionTokenRef = useRef<string | null>(token ?? null);
  const selectedRef = useRef<string | null>(null);
  const [appState, setAppState] = useState(AppState.currentState);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<MessagingContact[]>([]);
  const [openingContact, setOpeningContact] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'reconnecting'>('connected');
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  const refresh = useCallback(async () => {
    const requestToken = token;
    if (!requestToken) { setConversations([]); setContacts([]); setMessages([]); setSelected(null); setLoading(false); return; }
    setError(null);
    try {
      const [list, relatedContacts] = await Promise.all([fetchConversations(requestToken), fetchMessagingContacts(requestToken)]);
      if (sessionTokenRef.current !== requestToken) return;
      setConversations(list); setContacts(relatedContacts);
      setSelected(current => list.some(item => item.id === current) ? current : list[0]?.id ?? null);
    } catch {
      if (sessionTokenRef.current === requestToken) setError('تعذر تحميل المحادثات. تحقق من الاتصال ثم أعد المحاولة.');
    } finally {
      if (sessionTokenRef.current === requestToken) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    sessionTokenRef.current = token ?? null;
    setConversations([]); setContacts([]); setMessages([]); setSelected(null);
    setDraft(''); setOpeningContact(null); setSending(false); setError(null); setConnectionStatus('connected'); setHasOlder(false); setLoadingOlder(false);
    setLoading(Boolean(token));
    if (token) void refresh(); else setLoading(false);
    return () => { if (sessionTokenRef.current === token) sessionTokenRef.current = null; };
  }, [token, refresh]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { setMessages([]); setHasOlder(false); }, [selected]);

  useEffect(() => {
    const classroomId = route.params?.classroomId;
    if (!classroomId || loading || error) return;
    const target = conversations.find(item => item.classroomId === classroomId && item.type === 'classroom_group');
    if (target) setSelected(target.id);
    else setError('لم نعثر على محادثة نشطة لهذه الحلقة. تحقق من عضويتك ثم حدّث القائمة.');
    navigation.setParams({ classroomId: undefined });
  }, [route.params?.classroomId, conversations, loading, error, navigation]);

  useEffect(() => {
    if (!token || !selected) { setMessages([]); setConnectionStatus('connected'); return; }
    if (appState !== 'active') return;
    const requestToken = token;
    let active = true;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const [rows, list] = await Promise.all([fetchChatMessages(requestToken, selected), fetchConversations(requestToken)]);
        if (!active || sessionTokenRef.current !== requestToken || selectedRef.current !== selected) return;
        setMessages(rows); setConversations(list); setConnectionStatus('connected'); setHasOlder(hasOlderChatMessages(selected)); failures = 0;
        timer = setTimeout(poll, 5000);
      } catch {
        if (!active || sessionTokenRef.current !== requestToken || selectedRef.current !== selected) return;
        failures += 1; setConnectionStatus('reconnecting');
        timer = setTimeout(poll, Math.min(30000, 2000 * (2 ** Math.min(failures - 1, 4))));
      }
    };
    timer = setTimeout(poll, 0);
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [token, selected, appState]);

  const openContact = async (contact: MessagingContact) => {
    const requestToken = token;
    if (!requestToken || openingContact) return;
    setOpeningContact(contact.id);
    try {
      const conversationId = await openPrivateConversation(requestToken, contact.id);
      if (sessionTokenRef.current !== requestToken) return;
      await refresh();
      if (sessionTokenRef.current === requestToken) setSelected(conversationId);
    } catch {
      if (sessionTokenRef.current === requestToken) Alert.alert('تعذر فتح المحادثة', 'تأكد من استمرار العلاقة التعليمية النشطة.');
    } finally {
      if (sessionTokenRef.current === requestToken) setOpeningContact(null);
    }
  };

  const send = async () => {
    const requestToken = token;
    const conversationId = selected;
    const body = draft.trim();
    if (!requestToken || !conversationId || !body || sending) return;
    setSending(true);
    try {
      await sendChatMessage(requestToken, conversationId, body);
      if (sessionTokenRef.current !== requestToken || selectedRef.current !== conversationId) return;
      const rows = await fetchChatMessages(requestToken, conversationId);
      if (sessionTokenRef.current !== requestToken || selectedRef.current !== conversationId) return;
      setDraft(''); setMessages(rows); await refresh();
    } catch {
      if (sessionTokenRef.current === requestToken && selectedRef.current === conversationId) Alert.alert('تعذر إرسال الرسالة', 'لم نؤكد الإرسال. بقي النص محفوظاً؛ راجع المحادثة قبل إعادة المحاولة لتجنب التكرار.');
    } finally {
      if (sessionTokenRef.current === requestToken) setSending(false);
    }
  };

  const loadOlder = async () => {
    const requestToken = token;
    const conversationId = selected;
    if (!requestToken || !conversationId || loadingOlder || !hasOlder) return;
    setLoadingOlder(true);
    try {
      const page = await fetchOlderChatMessages(requestToken,conversationId);
      if (sessionTokenRef.current !== requestToken || selectedRef.current !== conversationId) return;
      setMessages(page.messages);
      setHasOlder(page.hasMore);
    } catch {
      if (sessionTokenRef.current === requestToken && selectedRef.current === conversationId) Alert.alert('تعذر تحميل الرسائل', 'تحقق من الاتصال ثم حاول مجدداً.');
    } finally {
      if (sessionTokenRef.current === requestToken) setLoadingOlder(false);
    }
  };

  const active = conversations.find(item => item.id === selected);
  return <WorkspacePage role="teacher" title="التواصل التعليمي" subtitle="محادثات الغرف والطلاب المرتبطين بحسابك." onBack={() => navigation.navigate('Home')}>
    {loading ? <ActivityIndicator color="#087C68" /> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {connectionStatus === 'reconnecting' ? <Text style={styles.connection}>انقطع الاتصال مؤقتاً؛ ستتم إعادة المحاولة تلقائياً.</Text> : null}
    <PreviewSection title="محادثات خاصة جديدة" subtitle="جهات الاتصال مقتصرة على العلاقات التعليمية النشطة." trailing={String(contacts.length)}>
      {contacts.filter(contact => contact.role === 'student').map(contact => <Pressable key={contact.id} disabled={openingContact !== null} onPress={() => void openContact(contact)} style={styles.conversation}>
        <Text style={styles.conversationTitle}>{contact.displayName}</Text>
        <Text style={styles.preview}>{openingContact === contact.id ? 'جارٍ فتح المحادثة...' : 'فتح محادثة خاصة'}</Text>
      </Pressable>)}
    </PreviewSection>
    <PreviewSection title="المحادثات" subtitle="المراسلة محصورة بأعضاء الغرف والعلاقة التعليمية." trailing={String(conversations.length)}>
      {!loading && !error && conversations.length === 0 ? <PreviewEmptyState icon="info" title="لا توجد محادثات بعد" body="ستظهر محادثة الحلقة أو المعلم هنا بعد تفعيل العضوية." /> : conversations.map(item => <Pressable key={item.id} onPress={() => setSelected(item.id)} style={[styles.conversation, selected === item.id && styles.selected]}>
        <Text style={styles.conversationTitle}>{item.title}</Text><Text style={styles.preview} numberOfLines={1}>{item.lastMessage ?? 'ابدأ محادثتك التعليمية'}</Text>
      </Pressable>)}
    </PreviewSection>
    {active ? <PreviewSection title={active.title} subtitle="رسائل نصية ضمن صلاحيات العضوية.">
      {hasOlder ? <Pressable disabled={loadingOlder} onPress={() => void loadOlder()} style={styles.refresh}><Text style={styles.refreshText}>{loadingOlder ? 'جارٍ تحميل الرسائل السابقة...' : 'تحميل الرسائل السابقة'}</Text></Pressable> : null}
      {messages.map(message => <PreviewCard key={message.id} tone={message.senderId === session?.user.id ? 'mint' : 'white'}>
        <Text style={styles.sender}>{message.senderName}</Text><Text style={styles.message}>{message.body}</Text>
      </PreviewCard>)}
      <TextInput value={draft} onChangeText={setDraft} placeholder="اكتب رسالتك..." textAlign="right" multiline maxLength={2000} style={styles.input} />
      <Pressable disabled={!draft.trim() || sending} onPress={() => void send()} style={[styles.send, (!draft.trim() || sending) && styles.disabled]}>
        <AppIcon name="message" color="#FFFFFF" size={15} /><Text style={styles.sendText}>{sending ? 'جارٍ الإرسال...' : 'إرسال الرسالة'}</Text>
      </Pressable>
    </PreviewSection> : null}
    <Pressable onPress={() => { setLoading(true); void refresh(); }} style={styles.refresh}><AppIcon name="clock" color="#087C68" size={16} /><Text style={styles.refreshText}>تحديث المحادثات</Text></Pressable>
  </WorkspacePage>;
}
const styles = StyleSheet.create({
  conversation: { borderWidth: 1, borderColor: '#E2ECE7', borderRadius: 13, padding: 12, gap: 4 },
  selected: { borderColor: '#087C68', backgroundColor: '#F0F8F4' },
  conversationTitle: { color: '#173A32', fontSize: 12, fontWeight: '900', textAlign: 'right' },
  preview: { color: '#75847E', fontSize: 10, textAlign: 'right' },
  sender: { color: '#087C68', fontSize: 10, fontWeight: '900', textAlign: 'right' },
  message: { color: '#173A32', fontSize: 12, lineHeight: 20, textAlign: 'right' },
  input: { minHeight: 48, maxHeight: 110, borderWidth: 1, borderColor: '#DDE9E3', borderRadius: 12, padding: 10, color: '#173A32' },
  send: { minHeight: 43, borderRadius: 12, backgroundColor: '#087C68', flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 7 },
  sendText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  disabled: { opacity: 0.5 },
  error: { color: '#A34D43', fontSize: 11, textAlign: 'right' },
  connection: { color: '#A16D22', fontSize: 10, textAlign: 'right', backgroundColor: '#FFF7E6', borderRadius: 9, padding: 8 },
  refresh: { minHeight: 40, flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
});
