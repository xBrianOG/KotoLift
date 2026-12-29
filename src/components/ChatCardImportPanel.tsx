import { useState } from 'react';
import { Copy, Link2 } from 'lucide-react';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { CHAT_CARD_PROMPT, parseChatCardLink, type ChatCardDraft } from '../services/chatCardImport';
import './chat-card-import.css';

export function ChatCardImportPanel({ onDraft }: { onDraft: (draft: ChatCardDraft) => void }) {
  const { language, t } = useInterfaceLanguage();
  const [link,setLink] = useState('');
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  const prompt = CHAT_CARD_PROMPT[language];
  async function copyPrompt() {
    setStatus('');
    try { await navigator.clipboard.writeText(prompt); setStatus('Prompt copied.'); }
    catch { setStatus('Copy the text manually from the box below.'); }
  }
  function reviewLink() {
    const parsed = parseChatCardLink(link);
    if (!parsed.ok) { setError('This card link is invalid or too long. Ask ChatGPT for a new draft link.'); return; }
    setError(''); setLink(''); onDraft(parsed.draft);
  }
  return <details className="card chat-import-panel">
    <summary><Link2 size={17}/>{t('Import from ChatGPT')}</summary>
    <p>{t('Copy this prompt into ChatGPT. Ask for a card link, then open it to review and save. No card is saved automatically.')}</p>
    <button type="button" className="btn btn-secondary btn-full" onClick={copyPrompt}><Copy size={17}/>{t('Copy ChatGPT prompt')}</button>
    {status && <p role="status">{t(status)}</p>}
    <textarea aria-label={t('ChatGPT prompt')} readOnly value={prompt} rows={4} onFocus={event=>event.target.select()}/>
    <label htmlFor="chat-card-link" className="font-semibold text-sm">{t('Or paste a card draft link')}</label>
    <textarea id="chat-card-link" value={link} onChange={event=>{setLink(event.target.value);setError('');}} rows={2} placeholder="https://sumi.sumidev.com/#save-card?…" maxLength={8342}/>
    {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
    <button type="button" className="btn btn-primary btn-full" disabled={!link.trim()} onClick={reviewLink}>{t('Review pasted draft')}</button>
    <p className="chat-import-privacy">{t('Draft text is visible in the link itself. Do not include passwords or sensitive information.')}</p>
  </details>;
}
