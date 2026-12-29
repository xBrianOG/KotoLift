/** Browser-local handoff only. Never place authentication credentials or account IDs in a link. */
export type ChatCardLanguage = 'ja' | 'en' | 'es';
export type ChatCardDraft = {
  front: ChatCardLanguage;
  ja: string;
  en: string;
  es: string;
  notes: string;
  tags: string[];
};
export type ChatCardFields = Omit<ChatCardDraft, 'front' | 'tags'> & { front?: string; tags: string };
export const CHAT_CARD_ORIGIN = 'https://sumi.sumidev.com';
export const CHAT_CARD_FRAGMENT = '#save-card';
export const MAX_CHAT_LINK_LENGTH = 8192;
export const MAX_CHAT_PHRASE_LENGTH = 500;
export const MAX_CHAT_NOTES_LENGTH = 1200;
export const MAX_CHAT_TAG_COUNT = 12;
const MAX_TAG_LENGTH = 80;
export const CHAT_GUEST_DRAFT_KEY = 'sumitomo.chat-card-draft.v1';
export const CHAT_DRAFT_TTL_MS = 15 * 60_000;
const KEYS = new Set(['front', 'ja', 'en', 'es', 'notes', 'tags']);
const LANGS: ChatCardLanguage[] = ['ja', 'en', 'es'];

export type ChatCardResult = { ok: true; draft: ChatCardDraft } | { ok: false };
const invalid: ChatCardResult = { ok: false };
export const isChatCardFragment = (hash: string) => hash === CHAT_CARD_FRAGMENT || hash.startsWith(CHAT_CARD_FRAGMENT + '?') || hash.startsWith(CHAT_CARD_FRAGMENT + '/');
// Reject the entire reserved namespace, not just currently understood metadata markers.
export const isReservedChatTag = (tag: string) => tag.trim().toLowerCase().startsWith('__sumitomo_library_v1__');
function validText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit && !Array.from(value).some(char => {
    const n = char.charCodeAt(0);
    return (n < 32 && n !== 9 && n !== 10 && n !== 13) || (n >= 127 && n < 160) || (char.length === 1 && n >= 0xd800 && n <= 0xdfff);
  });
}
function parseTags(raw: string): string[] | null {
  if (!validText(raw, MAX_CHAT_TAG_COUNT * (MAX_TAG_LENGTH + 1))) return null;
  const tags = raw.split(',').map(tag => tag.trim().toLowerCase()).filter(Boolean);
  if (tags.length > MAX_CHAT_TAG_COUNT || tags.some(tag => !validText(tag, MAX_TAG_LENGTH) || /[\r\n\t]/.test(tag) || isReservedChatTag(tag))) return null;
  return [...new Set(tags)];
}
/** Validate links, storage, and edited imported drafts using the same schema. */
export function validateChatCardFields(fields: ChatCardFields): ChatCardResult {
  const { ja, en, es, notes } = fields;
  if (![ja, en, es].every(text => validText(text, MAX_CHAT_PHRASE_LENGTH)) || !validText(notes, MAX_CHAT_NOTES_LENGTH)) return invalid;
  const texts = { ja: ja.trim(), en: en.trim(), es: es.trim() };
  const filled = LANGS.filter(lang => texts[lang]);
  if (filled.length < 2) return invalid;
  const front = fields.front === undefined ? filled[0] : fields.front;
  if (!LANGS.includes(front as ChatCardLanguage) || !texts[front as ChatCardLanguage]) return invalid;
  const tags = parseTags(fields.tags);
  if (tags === null) return invalid;
  return { ok: true, draft: { front: front as ChatCardLanguage, ...texts, notes: notes.trim(), tags } };
}

export function parseChatCardFragment(hash: string): ChatCardResult {
  if (!hash.startsWith(CHAT_CARD_FRAGMENT + '?') || hash.length > MAX_CHAT_LINK_LENGTH) return invalid;
  const raw = hash.slice(CHAT_CARD_FRAGMENT.length + 1);
  if (!raw) return invalid;
  const values: Record<string, string> = Object.create(null);
  try {
    for (const part of raw.split('&')) {
      const equal = part.indexOf('=');
      if (equal < 1) return invalid;
      const key = part.slice(0, equal), encoded = part.slice(equal + 1);
      if (!KEYS.has(key) || Object.prototype.hasOwnProperty.call(values,key) || /[=#\r\n\t ]/.test(encoded)) return invalid;
      // decodeURIComponent throws for malformed percent sequences and broken UTF-8;
      // standard URLSearchParams '+' for a space is supported as well.
      values[key] = decodeURIComponent(encoded.replace(/\+/g,' '));
    }
  } catch { return invalid; }
  return validateChatCardFields({ front: values.front, ja: values.ja ?? '', en: values.en ?? '', es: values.es ?? '', notes: values.notes ?? '', tags: values.tags ?? '' });
}

/** Paste accepts only our exact HTTPS origin/root, or its fragment. Never fetch the pasted URL. */
export function parseChatCardLink(input: string): ChatCardResult {
  const value = input.trim();
  if (value.length > MAX_CHAT_LINK_LENGTH + 150) return invalid;
  if (value.startsWith('#')) return parseChatCardFragment(value);
  // A copied Markdown link can be pasted as text, too.
  const link = /^\[[^\]\r\n]{1,100}\]\((https:\/\/[^\r\n]+)\)$/.exec(value)?.[1] ?? value;
  try {
    const url = new URL(link);
    if (url.origin !== CHAT_CARD_ORIGIN || url.username || url.password || url.pathname !== '/' || url.search) return invalid;
    return parseChatCardFragment(url.hash);
  } catch { return invalid; }
}

export function buildChatCardLink(draft: ChatCardDraft): string {
  const parsed = validateChatCardFields({ ...draft, tags: draft.tags.join(',') });
  if (!parsed.ok) throw new Error('Invalid card draft');
  const value = parsed.draft;
  const encode = (input: string) => encodeURIComponent(input).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
  const pairs: [string, string][] = [['front',value.front],['ja',value.ja],['en',value.en],['es',value.es],['notes',value.notes],['tags',value.tags.join(',')]];
  const hash = CHAT_CARD_FRAGMENT + '?' + pairs.filter(([,text])=>Boolean(text)).map(([key,text])=>key+'='+encode(text)).join('&');
  if (hash.length > MAX_CHAT_LINK_LENGTH) throw new Error('Card link is too long');
  return CHAT_CARD_ORIGIN + '/' + hash;
}

export type GuestChatDraft = { draft: ChatCardDraft; createdAt: number };
export function saveGuestChatDraft(draft: ChatCardDraft, createdAt = Date.now()): boolean {
  try {
    sessionStorage.setItem(CHAT_GUEST_DRAFT_KEY, JSON.stringify({ draft, createdAt }));
    return true;
  } catch { return false; }
}
export function clearGuestChatDraft(): void {
  try { sessionStorage.removeItem(CHAT_GUEST_DRAFT_KEY); } catch { /* unavailable */ }
}
export function readGuestChatDraft(now = Date.now()): GuestChatDraft | null {
  try {
    const raw = sessionStorage.getItem(CHAT_GUEST_DRAFT_KEY);
    if (!raw) return null;
    if (raw.length > MAX_CHAT_LINK_LENGTH + 1000) throw new Error('Invalid stored draft');
    const saved = JSON.parse(raw);
    if (!saved || typeof saved.createdAt !== 'number' || !Number.isFinite(saved.createdAt) || saved.createdAt > now || now - saved.createdAt >= CHAT_DRAFT_TTL_MS || !saved.draft || !Array.isArray(saved.draft.tags) || saved.draft.tags.some((tag: unknown)=>typeof tag!=='string')) throw new Error('Invalid stored draft');
    const draft = saved.draft;
    const validated = validateChatCardFields({ front:draft.front,ja:draft.ja,en:draft.en,es:draft.es,notes:draft.notes,tags:draft.tags.join(',') });
    if (!validated.ok) throw new Error('Invalid stored draft');
    return { draft: validated.draft, createdAt: saved.createdAt };
  } catch { clearGuestChatDraft(); return null; }
}

/** Plain-language copyable prompt. ChatGPT creates a link, never submits the card. */
export const CHAT_CARD_PROMPT = {
  en: `When I say "Add to Sumitomo Benkyo", make ONE editable flashcard draft link. Use the format ${CHAT_CARD_ORIGIN}/#save-card?front=ja&ja=...&en=...&es=...&notes=...&tags=...
Give at least two nonempty translations (Japanese ja, English en, optional Spanish es). Default front=ja if Japanese is present; otherwise en or es. Include useful explanation or an example in notes (optional), and simple comma-separated tags (optional). Omit empty fields. Encode each value separately with UTF-8 encodeURIComponent and also percent-encode ! ' ( ) *; never encode the parameter names, separators or complete URL together. Keep each phrase under 500 characters, notes under 1200 characters, at most 12 tags and the entire fragment under 8192 characters. Return a Markdown link labeled [Review and save flashcard](actual link). Do not include passwords, tokens, private data or account information. This is only a draft; I will edit and confirm saving in Sumitomo Benkyo.`,
  ja: `私が「住友勉強に追加」または「Add to Sumitomo Benkyo」と言ったら、編集・確認できるカードのリンクを1つ作ってください。形式は ${CHAT_CARD_ORIGIN}/#save-card?front=ja&ja=...&en=...&es=...&notes=...&tags=... です。
日本語 ja、英語 en、スペイン語 es のうち2言語以上の訳を含めてください。日本語があれば front=ja を初期値とし、なければ en または es を指定してください。文法や例文は notes（任意）、簡単なタグは tags（任意・カンマ区切り）に入れてください。空の項目は省略してください。各値を個別に UTF-8 の encodeURIComponent で変換し、! ' ( ) * もパーセントエンコードしてください。項目名・区切り記号・URL全体はまとめてエンコードしないでください。各フレーズは500文字以内、notes は1200文字以内、タグは12個以内、全フラグメントは8192文字以内にしてください。[カードを確認して保存](実際のリンク) のMarkdownリンクを返してください。パスワード、トークン、個人情報やアカウント情報は含めないでください。これは下書きであり、住友勉強で私が内容を編集・確認してから保存します。`,
};
