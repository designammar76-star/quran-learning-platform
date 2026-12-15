import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppIcon } from '../../components/app-icon';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { TeacherTabParamList } from '../../navigation/types';
import { PreviewCard, PreviewEmptyState, WorkspacePage, PreviewSection } from '../../components/preview-ui';
import { useAuth } from '../../src/auth/auth-provider';
import { fetchChatMessages, fetchConversations, fetchMessagingContacts, openPrivateConversation, sendChatMessage } from '../../src/api/classrooms-messaging';
import type { ChatMessage, Conversation, MessagingContact } from '../../src/api/classrooms-messaging';

export default function TeacherCommunicationScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TeacherTabParamList>>();
  const { session } = useAuth();
  const token = session?.access_token;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<MessagingContact[]>([]);
  const [openingContact, setOpeningContact] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!token) { setConversations([]); setContacts([]); setMessages([]); setSelected(null); setLoading(false); return; }
    setError(null);
    try {
      const [list, relatedContacts] = await Promise.all([fetchConversations(token), fetchMessagingContacts(token)]);
      setConversations(list);
      setContacts(relatedContacts);
      setSelected(current => list.some(item => item.id === current) ? current : list[0]?.id ?? null);
    } catch { setError('تعذر تحميل المحادثات.'); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { setConversations([]); setContacts([]); setMessages([]); setSelected(null); setLoading(true); void refresh(); }, [refresh]);
  useEffect(() => {
    if (!token || !selected) { setMessages([]); return; }
    let active = true;
    void fetchChatMessages(token, selected).then(rows => { if (active) setMessages(rows); }).catch(() => { if (active) setError('تعذر تحميل الرسائل أو لم تعد عضواً في هذه المحادثة.'); });
    return () => { active = false; };
  }, [token, selected]);
  const openContact = async (contact: MessagingContact) => {
    if (!token || openingContact) return;
    setOpeningContact(contact.id);
    try {
      const conversationId = await openPrivateConversation(token, contact.id);
      await refresh();
      setSelected(conversationId);
    } catch {
      Alert.alert('تعذر فتح المحادثة', 'تأكد من استمرار العلاقة التعليمية النشطة.');
    } finally { setOpeningContact(null); }
  };
  const send = async () => {
    const body = draft.trim();
    if (!token || !selected || !body || sending) return;
    setSending(true);
    try { await sendChatMessage(token, selected, body); setDraft(''); setMessages(await fetchChatMessages(token, selected)); await refresh(); }
    catch { Alert.alert('تعذر إرسال الرسالة', 'تحقق من عضويتك في المحادثة ثم أعد المحاولة.'); }
    finally { setSending(false); }
  };
  const active = conversations.find(item => item.id === selected);
  return <WorkspacePage role="teacher" title="التواصل التعليمي" subtitle="محادثات الغرف والطلاب المرتبطين بحسابك." onBack={() => navigation.navigate("Home")}>
    {loading ? <ActivityIndicator color="#087C68" /> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <PreviewSection title="محادثات خاصة جديدة" subtitle="جهات الاتصال مقتصرة على العلاقات التعليمية النشطة." trailing={String(contacts.length)}>
      {contacts.filter(contact => contact.role === 'student').map(contact => <Pressable key={contact.id} disabled={openingContact !== null} onPress={() => void openContact(contact)} style={styles.conversation}>
        <Text style={styles.conversationTitle}>{contact.displayName}</Text>
        <Text style={styles.preview}>{openingContact === contact.id ? 'جارٍ فتح المحادثة...' : 'فتح محادثة خاصة'}</Text>
      </Pressable>)}
    </PreviewSection>
    <PreviewSection title="المحادثات" subtitle="المراسلة محصورة بأعضاء الغرف والعلاقة التعليمية." trailing={String(conversations.length)}>
      {!loading && !error && conversations.length === 0 ? <PreviewEmptyState icon="info" title="لا توجد محادثات بعد" body="ستظهر محادثة الحلقة أو معلمك هنا بعد تفعيل عضويتك." /> : conversations.map(item => <Pressable key={item.id} onPress={() => setSelected(item.id)} style={[styles.conversation, selected === item.id && styles.selected]}>
        <Text style={styles.conversationTitle}>{item.title}</Text>
        <Text style={styles.preview} numberOfLines={1}>{item.lastMessage ?? 'ابدأ محادثتك التعليمية'}</Text>
      </Pressable>)}
    </PreviewSection>
    {active ? <PreviewSection title={active.title} subtitle="رسائل نصية ضمن صلاحيات العضوية.">
      {messages.map(message => <PreviewCard key={message.id} tone={message.senderId === session?.user.id ? 'mint' : 'white'}>
        <Text style={styles.sender}>{message.senderName}</Text><Text style={styles.message}>{message.body}</Text>
      </PreviewCard>)}
      <TextInput value={draft} onChangeText={setDraft} placeholder="اكتب رسالتك..." textAlign="right" multiline maxLength={2000} style={styles.input} />
      <Pressable disabled={!draft.trim() || sending} onPress={() => void send()} style={[styles.send, (!draft.trim() || sending) && styles.disabled]}><AppIcon name="message" color="#FFFFFF" size={15} /><Text style={styles.sendText}>{sending ? 'جارٍ الإرسال...' : 'إرسال الرسالة'}</Text></Pressable>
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
  refresh: { minHeight: 40, flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#EAF5F1', borderRadius: 12 },
  refreshText: { color: '#087C68', fontSize: 10, fontWeight: '800' },
});
