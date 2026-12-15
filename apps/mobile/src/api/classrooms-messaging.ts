import { MOBILE_RUNTIME_CONFIG } from '../config/runtime-config';
import { PlatformApiError } from './platform-account';

export type Classroom = {
  id: string; type: 'group' | 'individual'; title: string; description: string | null;
  status: string; createdAt: string; teacherName: string; teacherId: string;
  membershipStatus: string | null; memberCount: number;
};
export type MessagingContact = { id: string; displayName: string; role: 'student' | 'teacher' };
export type PendingClassroomMember = { membershipId: string; studentId: string; displayName: string; status: string };
export type TeacherPendingClassroomMember = PendingClassroomMember & { classroomId: string; classroomTitle: string };
export type Conversation = { id: string; type: 'classroom_group' | 'teacher_student_private'; classroomId: string | null; title: string; lastMessage: string | null; lastMessageAt: string };
export type ChatMessage = { id: string; body: string | null; createdAt: string; senderId: string; senderName: string };

function endpoint(path: string): string {
  const raw = MOBILE_RUNTIME_CONFIG.apiUrl.trim();
  if (!raw) throw new PlatformApiError('PLATFORM_API_NOT_CONFIGURED', 0);
  let base: URL;
  try { base = new URL(raw); } catch { throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (base.username || base.password || base.search || base.hash || (base.protocol !== 'https:' && !(base.protocol === 'http:' && local))) {
    throw new PlatformApiError('PLATFORM_API_URL_INVALID', 0);
  }
  return new URL('/api/v1' + path, base.origin).toString();
}
async function request<T>(path: string, token: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const url = endpoint(path);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      method,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
    let payload: unknown = null;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
      const data = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
      throw new PlatformApiError(typeof data.message === 'string' ? data.message : 'PLATFORM_API_REQUEST_FAILED', response.status, typeof data.code === 'string' ? data.code : undefined);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof PlatformApiError) throw error;
    throw new PlatformApiError(controller.signal.aborted ? 'PLATFORM_API_TIMEOUT' : 'PLATFORM_API_UNAVAILABLE', 0);
  } finally { clearTimeout(timeout); }
}
export async function fetchMyClassrooms(token: string): Promise<Classroom[]> {
  return (await request<{ classrooms: Classroom[] }>('/classrooms/me', token)).classrooms;
}
export async function fetchAvailableClassrooms(token: string): Promise<Classroom[]> {
  return (await request<{ classrooms: Classroom[] }>('/classrooms/available', token)).classrooms;
}
export async function createGroupClassroom(token: string, title: string): Promise<void> {
  await request('/classrooms', token, 'POST', { type: 'group', title });
}
export async function createIndividualClassroom(token: string, title: string, studentId: string): Promise<void> {
  await request('/classrooms', token, 'POST', { type: 'individual', title, studentId });
}
export async function requestClassroomJoin(token: string, classroomId: string): Promise<void> {
  await request('/classrooms/' + encodeURIComponent(classroomId) + '/join', token, 'POST');
}
export async function fetchMyPendingClassroomMembers(token: string): Promise<TeacherPendingClassroomMember[]> {
  return (await request<{ members: TeacherPendingClassroomMember[] }>('/classrooms/pending', token)).members;
}
export async function fetchPendingClassroomMembers(token: string, classroomId: string): Promise<PendingClassroomMember[]> {
  return (await request<{ members: PendingClassroomMember[] }>('/classrooms/' + encodeURIComponent(classroomId) + '/pending', token)).members;
}
export async function approveClassroomMember(token: string, classroomId: string, studentId: string): Promise<void> {
  await request('/classrooms/' + encodeURIComponent(classroomId) + '/members/' + encodeURIComponent(studentId) + '/approve', token, 'POST');
}
export async function fetchMessagingContacts(token: string): Promise<MessagingContact[]> {
  return (await request<{ contacts: MessagingContact[] }>('/messaging/contacts', token)).contacts;
}
export async function openPrivateConversation(token: string, otherUserId: string): Promise<string> {
  const result = await request<{ id: string }>('/messaging/private/' + encodeURIComponent(otherUserId), token, 'POST');
  return result.id;
}
export async function fetchConversations(token: string): Promise<Conversation[]> {
  return (await request<{ conversations: Conversation[] }>('/messaging/conversations', token)).conversations;
}

type ChatMessagePage = { messages: ChatMessage[]; nextCursor: string | null; previousCursor: string | null; hasMore: boolean; hasOlder: boolean };
let activeMessagingToken: string | null = null;
const messagePages = new Map<string, { cursor: string | null; olderCursor: string | null; hasOlder: boolean; messages: ChatMessage[] }>();
const pendingMessageKeys = new Map<string, string>();
function prepareMessagingSession(token: string) {
  if (activeMessagingToken !== token) {
    activeMessagingToken = token;
    messagePages.clear();
    pendingMessageKeys.clear();
  }
}
function createIdempotencyKey(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
async function fetchChatMessagePage(token: string, conversationId: string, direction?: { after?: string; before?: string }): Promise<ChatMessagePage> {
  const params = new URLSearchParams({limit:'50'});
  if (direction?.after) params.set('after',direction.after);
  if (direction?.before) params.set('before',direction.before);
  return request<ChatMessagePage>('/messaging/conversations/' + encodeURIComponent(conversationId) + '/messages?' + params.toString(), token);
}
function mergeMessages(...groups: ChatMessage[][]): ChatMessage[] {
  const merged = new Map<string,ChatMessage>();
  for (const group of groups) for (const item of group) merged.set(item.id,item);
  return Array.from(merged.values()).sort((a,b)=>{
    const dateOrder=Date.parse(a.createdAt)-Date.parse(b.createdAt);
    return dateOrder || a.id.localeCompare(b.id);
  }).slice(-500);
}
export function hasOlderChatMessages(conversationId: string): boolean {
  return messagePages.get(conversationId)?.hasOlder ?? false;
}
export async function fetchChatMessages(token: string, conversationId: string): Promise<ChatMessage[]> {
  prepareMessagingSession(token);
  const cached = messagePages.get(conversationId);
  const page = await fetchChatMessagePage(token,conversationId,cached?.cursor ? {after:cached.cursor} : undefined);
  const messages = mergeMessages(cached?.messages ?? [],page.messages);
  messagePages.set(conversationId,{
    cursor:page.nextCursor ?? cached?.cursor ?? null,
    olderCursor:page.previousCursor ?? cached?.olderCursor ?? null,
    hasOlder:page.hasOlder || cached?.hasOlder || false,
    messages,
  });
  return messages;
}
export async function fetchOlderChatMessages(token: string, conversationId: string): Promise<{messages:ChatMessage[];hasMore:boolean}> {
  prepareMessagingSession(token);
  const cached=messagePages.get(conversationId);
  if (!cached) return {messages:await fetchChatMessages(token,conversationId),hasMore:hasOlderChatMessages(conversationId)};
  if (!cached.hasOlder || !cached.olderCursor) return {messages:cached.messages,hasMore:false};
  const page=await fetchChatMessagePage(token,conversationId,{before:cached.olderCursor});
  const messages=mergeMessages(page.messages,cached.messages);
  messagePages.set(conversationId,{
    cursor:cached.cursor,
    olderCursor:page.previousCursor,
    hasOlder:page.hasOlder,
    messages,
  });
  return {messages,hasMore:page.hasOlder};
}
export async function sendChatMessage(token: string, conversationId: string, body: string): Promise<void> {
  prepareMessagingSession(token);
  const key = conversationId + '\\u0000' + body;
  const idempotencyKey = pendingMessageKeys.get(key) ?? createIdempotencyKey();
  pendingMessageKeys.set(key, idempotencyKey);
  await request('/messaging/conversations/' + encodeURIComponent(conversationId) + '/messages', token, 'POST', { body, idempotencyKey });
  pendingMessageKeys.delete(key);
}
