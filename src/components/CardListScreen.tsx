import {readImmersionReplay,readImmersionYouTube,type ImmersionReplay} from '../services/immersionReplay';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, Edit2, Trash2, Info, X, Star, Layers, CheckSquare, ArrowLeft, ArrowRight } from 'lucide-react';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { deleteCard, updateCard, filterCards, getOwnedCard } from '../services/cards';
import { getStoredUser } from '../services/auth';
import { isCardSessionRejected } from '../services/cardRequestErrors';
import { loadStudyLibrary } from '../services/studyLibrary';
import { loadDifficultCardIds, mutateLibraryCards } from '../services/cardLibrary';
import { cardDeckNames, cardIsFavorite, deriveLibraryDecks, getDeckName, ordinaryTags, mergeEditedTags, normalizeDeckName, normalizeOrdinaryTag, MAX_LIBRARY_SELECTION, type LibraryTagAction } from '../services/libraryTags';
import type { Card } from '../types';
import { getCardSourceText, getCardTranslation } from '../types';
import { getSecondaryLang, type SecondaryLanguage } from '../services/settings';
import './card-library.css';

type LibraryView = 'all' | 'favorites' | 'difficult' | 'decks' | 'deck';
type BulkAction = '' | 'favorite-add' | 'favorite-remove' | 'deck-add' | 'deck-remove' | 'tag-add' | 'tag-remove';
type Notice = { message: string; values?: Record<string, string | number>; failed?: boolean };

function toAction(action: BulkAction, name: string): LibraryTagAction | null {
  try {
    if (action === 'favorite-add' || action === 'favorite-remove') return { kind: 'favorite', add: action === 'favorite-add' };
    if (action === 'deck-add' || action === 'deck-remove') return { kind: 'deck', add: action === 'deck-add', name: normalizeDeckName(name) };
    if (action === 'tag-add' || action === 'tag-remove') return { kind: 'tag', add: action === 'tag-add', name: normalizeOrdinaryTag(name) };
  } catch { /* Wait for valid input. */ }
  return null;
}

export function CardListScreen({ onExplain, onPractice, onBrowseVocabularyDecks, onReplayImmersion, initialView = 'all' }: {
  onExplain?: (card: Card) => void; onPractice?: (cards: Card[]) => void; onBrowseVocabularyDecks?:()=>void; onReplayImmersion?:(replay:ImmersionReplay)=>void; initialView?: 'all' | 'decks';
} = {}) {
  const { t } = useInterfaceLanguage();
  const owner = getStoredUser()?.id;
  const [allCards, setAllCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [view, setView] = useState<LibraryView>(initialView);
  const [selectedDeckTag, setSelectedDeckTag] = useState('');
  const [difficult, setDifficult] = useState<Set<string> | null>(null);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Card | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<BulkAction>('');
  const [actionName, setActionName] = useState('');
  const [updating, setUpdating] = useState(false);
  const [operationProgress, setOperationProgress] = useState({ done: 0, total: 0 });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  // This is a per-view presentation choice, never the global target learning language.
  const [secondaryLang, setSecondaryLang] = useState<SecondaryLanguage>(() => getSecondaryLang());
  const requestIdRef = useRef(0);
  const mounted = useRef(true);
  const mutationLock = useRef(false);
  const sameOwner = () => Boolean(owner && mounted.current && getStoredUser()?.id === owner);

  const decks = useMemo(() => deriveLibraryDecks(allCards), [allCards]);
  const tags = useMemo(() => [...new Set(allCards.flatMap(card => ordinaryTags(card.tags)))].sort(), [allCards]);
  const cardScope = useMemo(() => allCards.filter(card => {
    if (view === 'favorites') return cardIsFavorite(card);
    if (view === 'difficult') return difficult?.has(card.id) || false;
    if (view === 'deck') return card.tags.includes(selectedDeckTag);
    return true;
  }), [allCards, view, difficult, selectedDeckTag]);
  const cards = useMemo(() => filterCards(cardScope, debouncedQuery, selectedTags).filter(card => sourceFilter === 'all' || card.sourceLang === sourceFilter), [cardScope, debouncedQuery, selectedTags, sourceFilter]);
  const favoriteCount = allCards.filter(cardIsFavorite).length;
  const readOnly = offline || loading || Boolean(error);
  const action = toAction(bulkAction, actionName);
  const selectedVisible = cards.filter(card => selectedIds.has(card.id));
  const canMutate = hasLoaded && !readOnly && !updating && !unconfirmed;
  const selectingCount = selectedVisible.length;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadCards = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    if (!owner) { setLoading(false); setError('Your session expired. Please sign in again.'); return; }
    try {
      const library = await loadStudyLibrary(owner);
      if (requestId !== requestIdRef.current || getStoredUser()?.id !== owner) return;
      setAllCards(library.cards);
      setOffline(library.offline);
      setHasLoaded(true);
      if (!library.offline) { setUnconfirmed(false); setNotice(previous => previous?.failed ? null : previous); }
    } catch (failure) {
      if (requestId !== requestIdRef.current || getStoredUser()?.id !== owner) return;
      setError(isCardSessionRejected(failure) ? 'Your session expired. Please sign in again.' : 'Unable to load your cards. The server may still be waking up.');
    } finally { if (requestId === requestIdRef.current) setLoading(false); }
  }, [owner]);

  useEffect(() => {
    mounted.current = true;
    void loadCards();
    const reconnect = () => { if (!mutationLock.current) void loadCards(); };
    window.addEventListener('online', reconnect);
    return () => { mounted.current = false; requestIdRef.current++; window.removeEventListener('online', reconnect); };
  }, [loadCards]);

  useEffect(() => {
    if (!owner || !hasLoaded) return;
    let active = true;
    const refresh = () => void loadDifficultCardIds(owner, allCards).then(ids => {
      if (active && getStoredUser()?.id === owner) { setDifficult(ids); setHistoryUnavailable(false); }
    }).catch(() => { if (active) { setDifficult(null); setHistoryUnavailable(true); } });
    refresh();
    window.addEventListener('study-sync-changed', refresh);
    return () => { active = false; window.removeEventListener('study-sync-changed', refresh); };
  }, [owner, allCards, hasLoaded]);

  function clearSelection() { setSelectedIds(new Set()); }
  function changeView(next: LibraryView, tag = '') {
    setView(next); setSelectedDeckTag(tag); setSelectedTags([]); setSourceFilter('all'); setSearchQuery(''); setDebouncedQuery('');
    setSelecting(false); clearSelection(); setBulkAction(''); setActionName(''); setNotice(previous => previous?.failed ? previous : null);
  }
  function toggleSelected(id: string) {
    setSelectedIds(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_LIBRARY_SELECTION) next.add(id);
      return next;
    });
  }
  function startDeckCreation() {
    changeView('all'); setSelecting(true); setBulkAction('deck-add');
  }
  function runPractice() {
    if (!onPractice || !sameOwner()) return;
    const practice = selecting && selectedVisible.length ? selectedVisible : cards;
    if (practice.length) onPractice(practice);
  }

  async function mutate(ids: string[], change: LibraryTagAction, bulk = false) {
    if (!owner || !sameOwner() || mutationLock.current || readOnly || unconfirmed || !ids.length) return;
    mutationLock.current = true;
    setUpdating(true); setOperationProgress({ done: 0, total: ids.length }); setNotice(null);
    try {
      const result = await mutateLibraryCards(owner, ids, change, (done, total) => {
        if (sameOwner()) setOperationProgress({ done, total });
      }, sameOwner);
      if (!sameOwner()) return;
      const confirmed = new Map(result.confirmed.map(card => [card.id, card.tags]));
      setAllCards(current => current.map(card => confirmed.has(card.id) ? { ...card, tags: confirmed.get(card.id)! } : card));
      if (bulk) setSelectedIds(new Set([...result.failed, ...result.skipped]));
      const uncertain = result.failed.length + result.skipped.length;
      if (uncertain) setUnconfirmed(true);
      setNotice(uncertain ? {
        message: 'Confirmed {done}/{total}. {count} not confirmed. Refresh before retrying.',
        values: { done: result.confirmed.length, total: ids.length, count: uncertain }, failed: true,
      } : { message: '{count} cards updated; {unchanged} already matched.', values: { count: result.changed, unchanged: result.confirmed.length - result.changed } });
    } catch {
      if (sameOwner()) { setUnconfirmed(true); setNotice({ message: 'Could not confirm your changes. Refresh before retrying.', failed: true }); }
    } finally {
      mutationLock.current = false;
      if (sameOwner()) setUpdating(false);
    }
  }

  async function handleDelete(card: Card) {
    if (!sameOwner() || mutationLock.current || readOnly || unconfirmed) return;
    mutationLock.current = true;
    setUpdating(true);
    setOperationProgress({ done: 0, total: 1 });
    setNotice(null);
    try {
      await deleteCard(card.id);
      if (!sameOwner()) return;
      setAllCards(current => current.filter(c => c.id !== card.id));
      setDeleteTarget(null);
      setNotice({ message: 'Card deleted.' });
      void loadCards();
    } catch {
      if (sameOwner()) {
        setDeleteTarget(null);
        setUnconfirmed(true);
        setNotice({ message: 'Could not confirm deletion. Refresh your cards before trying again.', failed: true });
      }
    } finally { mutationLock.current = false; if (sameOwner()) setUpdating(false); }
  }

  const selectedDeckName = getDeckName(selectedDeckTag);
  const viewButtons: Array<{ key: LibraryView; label: string; count?: number }> = [
    { key: 'all', label: 'All cards' }, { key: 'favorites', label: 'Favorites', count: hasLoaded ? favoriteCount : undefined },
    { key: 'difficult', label: 'Difficult', count: difficult?.size }, { key: 'decks', label: 'Decks', count: hasLoaded ? decks.length : undefined },
  ];

  return <div className="screen animate-fade-in library-screen">
    <header className="library-header">
      <h1>{t('My Cards')}</h1>
      <p className="text-secondary">{hasLoaded ? t('{count} cards', { count: view === 'decks' ? allCards.length : cards.length }) : t('Loading cards')}</p>
    </header>
    {onBrowseVocabularyDecks&&<button type="button" className="btn btn-secondary" onClick={onBrowseVocabularyDecks} disabled={updating}><Layers size={18}/>{t('Browse ready-made decks')}<ArrowRight size={16}/></button>}
    <div className="library-tabs" role="group" aria-label={t('Library views')}>
      {viewButtons.map(item => <button key={item.key} type="button" className="btn btn-secondary" aria-pressed={view === item.key || (item.key === 'decks' && view === 'deck')} onClick={() => changeView(item.key)} disabled={updating}>
        {t(item.label)}{item.count !== undefined ? <span className="library-count">{item.count}</span> : null}
      </button>)}
    </div>

    {offline && <div className="library-banner" role="status"><p>{t('Showing downloaded cards. Refresh online before making changes.')}</p><button className="btn btn-secondary" type="button" onClick={loadCards} disabled={loading || updating}>{t('Retry')}</button></div>}
    {error && <div className="library-banner library-banner-error" role="alert"><p>{t(error)}</p><button className="btn btn-secondary" type="button" onClick={loadCards} disabled={loading || updating}>{t('Retry')}</button></div>}
      {updating && <p role="status" className="library-help">{t('Updating {done}/{total}…', operationProgress)}</p>}
      {notice && <div className={`library-banner ${notice.failed ? 'library-banner-error' : ''}`} role={notice.failed ? 'alert' : 'status'}><p>{t(notice.message, notice.values)}</p>{notice.failed && <button type="button" className="btn btn-secondary" disabled={loading || updating} onClick={() => void loadCards()}>{t('Refresh cards')}</button>}</div>}
    {loading && !hasLoaded ? <div className="library-empty"><p role="status">{t('Loading your cards...')}</p></div> : !hasLoaded ? null : view === 'decks' ? <section className="library-decks">
      <h2>{t('Your decks')}</h2>
      <p className="text-secondary text-sm">{t('Decks group your existing cards. A card can belong to more than one deck; empty decks disappear.')}</p>
      <button type="button" className="btn btn-primary btn-full" onClick={startDeckCreation} disabled={!canMutate || !allCards.length}>{t('Choose cards for a deck')} <ArrowRight size={17}/></button>
      {decks.length === 0 ? <p className="library-empty">{t('No decks yet. Choose cards and give your deck a name.')}</p> : decks.map(deck => <button key={deck.tag} type="button" className="library-deck-row card" onClick={() => changeView('deck', deck.tag)}>
        <Layers size={21}/><span><strong>{deck.name}</strong><small>{t('{count} cards', { count: deck.count })}</small></span><ArrowRight size={17}/>
      </button>)}
    </section> : <>
      {view === 'deck' && <div className="library-deck-heading">
        <button type="button" className="btn btn-subtle" onClick={() => changeView('decks')} disabled={updating}><ArrowLeft size={17}/>{t('Your decks')}</button>
        <h2>{selectedDeckName}</h2>
      </div>}
      {view === 'difficult' && <p className="library-help">{t(historyUnavailable ? 'Review history could not be loaded.' : 'Difficult cards were last rated Again in at least one available review direction in your downloaded review history.')}</p>}
      <div className="library-search">
        <Search size={17}/><input aria-label={t('Search cards...')} placeholder={t('Search cards...')} value={searchQuery} onChange={event => { setSearchQuery(event.target.value); clearSelection(); }} disabled={updating}/>
      </div>
      <details className="library-filters">
        <summary>{t('Filters')}{selectedTags.length || sourceFilter !== 'all' ? ' •' : ''}</summary>
        <div className="library-filter-fields">
          <label>{t('Original language')}<select aria-label={t('Original language')} value={sourceFilter} disabled={updating} onChange={event => { setSourceFilter(event.target.value); clearSelection(); }}><option value="all">{t('All languages')}</option>{(['ja','en','es'] as const).map(lang => <option key={lang} value={lang}>{t(lang === 'ja' ? 'Japanese' : lang === 'en' ? 'English' : 'Spanish')}</option>)}</select></label>
          <label>{t('Translation shown')}<select aria-label={t('Translation shown')} value={secondaryLang} onChange={event => setSecondaryLang(event.target.value as SecondaryLanguage)}>{(['ja','en','es'] as const).map(lang => <option key={lang} value={lang}>{t(lang === 'ja' ? 'Japanese' : lang === 'en' ? 'English' : 'Spanish')}</option>)}</select></label>
        </div>
        {tags.length > 0 && <div className="library-tag-filter" role="group" aria-label={t('Tags')}>
          <button type="button" className="tag" aria-pressed={selectedTags.length === 0} onClick={() => { setSelectedTags([]); clearSelection(); }} disabled={updating}>{t('All tags')}</button>
          {tags.map(tag => <button key={tag} type="button" className="tag" aria-pressed={selectedTags.includes(tag)} onClick={() => { setSelectedTags(current => current.includes(tag) ? current.filter(value => value !== tag) : [...current, tag]); clearSelection(); }} disabled={updating}>{tag}</button>)}
        </div>}
      </details>

      <div className="library-actions">
        {onPractice && <button type="button" className="btn btn-primary" onClick={runPractice} disabled={updating || !(selecting ? selectingCount : cards.length)}>{selecting ? t('Practise selected ({count})', { count: selectingCount }) : t('Practise these cards')}</button>}
        <button type="button" className="btn btn-secondary" onClick={() => { setSelecting(!selecting); clearSelection(); setBulkAction(''); setActionName(''); }} disabled={updating || !cards.length || readOnly}><CheckSquare size={17}/>{t(selecting ? 'Done selecting' : 'Select cards')}</button>
      </div>
      {selecting && <section className="library-bulk card" aria-label={t('Selected cards')}>
        <div className="library-selection-top">
          <strong>{t('{count} selected', { count: selectingCount })}</strong>
          <button type="button" className="btn btn-subtle" disabled={updating || !cards.length} onClick={() => setSelectedIds(new Set(cards.slice(0, MAX_LIBRARY_SELECTION).map(card => card.id)))}>{t('Select visible')}</button>
          <button type="button" className="btn btn-subtle" disabled={updating || !selectingCount} onClick={clearSelection}>{t('Clear')}</button>
        </div>
        {cards.length > MAX_LIBRARY_SELECTION && <p className="text-sm text-secondary">{t('Select up to {count} cards at a time.', { count: MAX_LIBRARY_SELECTION })}</p>}
        <label>{t('Action')}<select aria-label={t('Action')} value={bulkAction} onChange={event => { const selected = event.target.value as BulkAction; setBulkAction(selected); setActionName(selected === 'deck-remove' && selectedDeckName ? selectedDeckName : ''); }} disabled={updating}>
          <option value="">{t('Choose an action')}</option>
          <option value="favorite-add">{t('Add to favorites')}</option>
          <option value="favorite-remove">{t('Remove from favorites')}</option>
          <option value="deck-add">{t('Add to deck')}</option>
          <option value="deck-remove">{t('Remove from deck')}</option>
          <option value="tag-add">{t('Add tag')}</option>
          <option value="tag-remove">{t('Remove tag')}</option>
        </select></label>
        {bulkAction === 'deck-add' && <label>{t('Deck name (new or existing)')}<input maxLength={50} list="library-deck-names" value={actionName} onChange={event => setActionName(event.target.value)} disabled={updating}/><datalist id="library-deck-names">{decks.map(deck => <option key={deck.tag} value={deck.name}/>)}</datalist></label>}
        {bulkAction === 'deck-remove' && <label>{t('Deck name')}<select aria-label={t('Deck name')} value={actionName} onChange={event => setActionName(event.target.value)} disabled={updating}><option value="">{t('Choose a deck')}</option>{decks.map(deck => <option key={deck.tag} value={deck.name}>{deck.name}</option>)}</select></label>}
        {bulkAction === 'tag-add' && <label>{t('Tag name')}<input maxLength={80} list="library-tag-names" value={actionName} onChange={event => setActionName(event.target.value)} disabled={updating}/><datalist id="library-tag-names">{tags.map(tag => <option key={tag} value={tag}/>)}</datalist></label>}
        {bulkAction === 'tag-remove' && <label>{t('Tag name')}<select aria-label={t('Tag name')} value={actionName} onChange={event => setActionName(event.target.value)} disabled={updating}><option value="">{t('Choose a tag')}</option>{tags.map(tag => <option key={tag} value={tag}>{tag}</option>)}</select></label>}
        <button type="button" className="btn btn-primary btn-full" disabled={!canMutate || !action || !selectingCount} onClick={() => action && void mutate(selectedVisible.map(card => card.id), action, true)}>{t('Apply to {count} selected', { count: selectingCount })}</button>
        <p className="text-sm text-secondary">{t('Only favorites, deck membership or tags will change. No cards are deleted.')}</p>
      </section>}
      {cards.length === 0 ? <div className="library-empty"><p>{t(view === 'difficult' && difficult === null && !historyUnavailable ? 'Loading review history…' : view === 'difficult' && historyUnavailable ? 'Review history could not be loaded.' : view === 'favorites' ? 'No matching favorites' : view === 'difficult' ? 'No difficult cards in your downloaded review history' : 'No cards found')}</p></div> :
        <div className="library-card-list">
          {cards.map(card => {
            const source = getCardSourceText(card);
            const translation = getCardTranslation(card, secondaryLang) || '';
            const favorite = cardIsFavorite(card);
            const normalTags = ordinaryTags(card.tags);
            const deckNames = cardDeckNames(card);
            const replay=readImmersionReplay(card.notes), youtube=readImmersionYouTube(card.notes);
            return <article key={card.id} className={`library-card-row ${selectedIds.has(card.id) ? 'library-card-selected' : ''}`}>
              {selecting && <label className="library-row-select"><input type="checkbox" checked={selectedIds.has(card.id)} onChange={() => toggleSelected(card.id)} disabled={updating || (!selectedIds.has(card.id) && selectedIds.size >= MAX_LIBRARY_SELECTION)} aria-label={t('Select card {card}', { card: source })}/></label>}
              <div className="library-card-content">
                <div className="library-card-source"><span className="lang-badge">{(card.sourceLang || 'ja').toUpperCase()}</span><strong lang={card.sourceLang}>{source}</strong></div>
                {translation && card.sourceLang !== secondaryLang && <p lang={secondaryLang} className="library-translation">{translation}</p>}
                {!selecting&&replay&&onReplayImmersion?<button type="button" className="immersion-card-replay" onClick={()=>onReplayImmersion(replay)}>{t('Replay original clip')}</button>:!selecting&&youtube?<a className="immersion-card-replay" href={youtube} target="_blank" rel="noreferrer">{t('Replay original clip')}</a>:null}
                {!!(normalTags.length || deckNames.length || difficult?.has(card.id)) && <div className="library-card-tags">
                  {difficult?.has(card.id) && <span className="library-difficult-badge">{t('Difficult')}</span>}
                  {deckNames.map(name => <span className="tag library-deck-chip" key={name}><Layers size={12}/>{name}</span>)}
                  {normalTags.map(tag => <span key={tag} className="tag">{tag}</span>)}
                </div>}
              </div>
              <div className="library-card-controls">
                <button type="button" className={`btn btn-subtle library-star ${favorite ? 'is-favorite' : ''}`} title={t(favorite ? 'Remove from favorites' : 'Add to favorites')} aria-label={t(favorite ? 'Remove favorite {card}' : 'Favorite {card}', { card: source })} aria-pressed={favorite} disabled={!canMutate || selecting} onClick={() => void mutate([card.id], { kind: 'favorite', add: !favorite })}><Star size={18} fill={favorite ? 'currentColor' : 'none'}/></button>
                {!selecting && <>
                  {onExplain && <button type="button" className="btn btn-subtle" title={t('Explain')} aria-label={t('Explain card {card}', { card: source })} disabled={updating} onClick={() => onExplain(card)}><Info size={17}/></button>}
                  <button type="button" className="btn btn-subtle" title={t('Edit')} aria-label={t('Edit card {card}', { card: source })} disabled={!canMutate} onClick={() => setEditingCard(card)}><Edit2 size={17}/></button>
                  <button type="button" className="btn btn-subtle library-delete" title={t('Delete')} aria-label={t('Delete card {card}', { card: source })} disabled={!canMutate} onClick={() => setDeleteTarget(card)}><Trash2 size={17}/></button>
                </>}
              </div>
            </article>;
          })}
        </div>}
    </>}
    {editingCard && owner && createPortal(<EditCardModal card={editingCard} owner={owner} onSave={() => { setEditingCard(null); void loadCards(); }} onClose={() => setEditingCard(null)}/>, document.body)}
    {deleteTarget && createPortal(<div className="library-dialog-overlay" role="dialog" aria-modal="true" aria-label={t('Delete card?')}>
      <div className="card library-delete-dialog">
        <h3>{t('Delete card?')}</h3><p className="text-secondary">"{getCardSourceText(deleteTarget)}"</p>
        <p className="text-sm text-secondary">{t('This permanently deletes this card from your library.')}</p>
        <div className="library-actions">
          <button type="button" className="btn btn-secondary" disabled={updating} onClick={() => setDeleteTarget(null)}>{t('Cancel')}</button>
          <button type="button" className="btn btn-danger" disabled={updating} onClick={() => void handleDelete(deleteTarget)}>{t('Delete')}</button>
        </div>
      </div>
    </div>, document.body)}
  </div>;
}
interface EditCardModalProps {
  card: Card;
  owner: string;
  onSave: () => void;
  onClose: () => void;
}

function EditCardModal({ card, owner, onSave, onClose }: EditCardModalProps) {
  const { t } = useInterfaceLanguage();
  const sourceLang = card.sourceLang || 'ja';
  const [sourceText, setSourceText] = useState(getCardSourceText(card));
  const [enText, setEnText] = useState(getCardTranslation(card, 'en') || '');
  const [esText, setEsText] = useState(getCardTranslation(card, 'es') || '');
  const [jaText, setJaText] = useState(getCardTranslation(card, 'ja') || '');
  const initialTags = ordinaryTags(card.tags).join(', ');
  const [tags, setTags] = useState(initialTags);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const busy = useRef(false);
  const [notes, setNotes] = useState(card.notes || '');

  const handleSave = async () => {
    if (busy.current || getStoredUser()?.id !== owner) return;
    if (!sourceText.trim()) { setSaveError('Please enter the original phrase.'); return; }
    busy.current = true;
    setSaving(true);
    setSaveError('');
    try {
      // Only update tag membership when the learner actually changes the ordinary tags.
      // Keep newly saved favorites or decks from the latest owned row.
      const editedTags = tags === initialTags ? undefined : mergeEditedTags((await getOwnedCard(owner, card.id)).tags, tags.split(',').map(value => value.trim()).filter(Boolean));
      if (getStoredUser()?.id !== owner) return;
      const translations = { ja: sourceLang === 'ja' ? sourceText : jaText, en: sourceLang === 'en' ? sourceText : enText, es: sourceLang === 'es' ? sourceText : esText };
      await updateCard(card.id, {
        sourceText, translations, jaText: translations.ja, enText: translations.en, esText: translations.es,
        tags: editedTags, notes,
      });
      if (getStoredUser()?.id === owner) onSave();
    } catch { setSaveError('Could not save your card. Check your connection and try again.'); }
    finally { busy.current = false; setSaving(false); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Edit Card')} style={{
      position: 'fixed', 
      inset: 0, 
      background: 'rgba(0,0,0,0.4)', 
      display: 'flex', 
      alignItems: 'flex-start', 
      justifyContent: 'center', 
      padding: 'var(--space-lg)',
      paddingTop: 'calc(env(safe-area-inset-top) + var(--space-lg))',
      paddingBottom: 'calc(env(safe-area-inset-bottom) + var(--space-lg))',
      zIndex: 100,
      overflowY: 'auto'
    }}>
      <div style={{
        background: 'var(--surface)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border)',
        padding: 'var(--space-xl)',
        paddingTop: 'var(--space-lg)',
        maxWidth: 480,
        width: '100%',
        marginTop: 'var(--space-xl)',
        marginBottom: 'var(--space-xl)'
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          marginBottom: 'var(--space-xl)'
        }}>
          <h2 style={{ fontWeight: 600, fontSize: 'var(--font-lg)' }}>{t('Edit Card')}</h2>
          <button className="btn btn-subtle" onClick={onClose} disabled={saving} aria-label={t('Close')} style={{ padding: 'var(--space-xs)' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div>
            <label style={{ 
              display: 'block', 
              fontSize: 'var(--font-xs)', 
              color: 'var(--text-secondary)',
              marginBottom: 'var(--space-xs)'
            }}>
              {sourceLang.toUpperCase()}{t(' (Source)')}
            </label>
            <textarea
              aria-label={t('Original phrase')}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              rows={2}
              style={{ width: '100%' }}
            />
          </div>

          {sourceLang !== 'en' && (
            <div>
              <label style={{ 
                display: 'block', 
                fontSize: 'var(--font-xs)', 
                color: 'var(--text-secondary)',
                marginBottom: 'var(--space-xs)'
              }}>
                EN
              </label>
              <textarea
                aria-label={t('English')}
                value={enText}
                onChange={(e) => setEnText(e.target.value)}
                rows={2}
                style={{ width: '100%' }}
              />
            </div>
          )}

          {sourceLang !== 'es' && (
            <div>
              <label style={{ 
                display: 'block', 
                fontSize: 'var(--font-xs)', 
                color: 'var(--text-secondary)',
                marginBottom: 'var(--space-xs)'
              }}>
                ES
              </label>
              <textarea
                aria-label={t('Spanish')}
                value={esText}
                onChange={(e) => setEsText(e.target.value)}
                rows={2}
                style={{ width: '100%' }}
              />
            </div>
          )}

          {sourceLang !== 'ja' && (
            <div>
              <label style={{ 
                display: 'block', 
                fontSize: 'var(--font-xs)', 
                color: 'var(--text-secondary)',
                marginBottom: 'var(--space-xs)'
              }}>
                JA
              </label>
              <textarea
                aria-label={t('Japanese')}
                value={jaText}
                onChange={(e) => setJaText(e.target.value)}
                rows={2}
                style={{ width: '100%' }}
              />
            </div>
          )}

          <div>
            <label style={{ 
              display: 'block', 
              fontSize: 'var(--font-xs)', 
              color: 'var(--text-secondary)',
              marginBottom: 'var(--space-xs)'
            }}>
              {t('Tags')}
            </label>
            <input
              type="text"
              aria-label={t('Tags')}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder={t('grammar, n5, verbs...')}
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label style={{ 
              display: 'block', 
              fontSize: 'var(--font-xs)', 
              color: 'var(--text-secondary)',
              marginBottom: 'var(--space-xs)'
            }}>
              {t('Notes')}
            </label>
            <textarea
              aria-label={t('Notes')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              style={{ width: '100%' }}
            />
          </div>
        </div>

        {saveError && <p role="alert" className="text-sm text-danger mt-md">{t(saveError)}</p>}
        <div style={{ 
          display: 'flex', 
          gap: 'var(--space-sm)', 
          marginTop: 'var(--space-xl)' 
        }}>
          <button className="btn btn-secondary btn-full" onClick={onClose} disabled={saving}>
            {t('Cancel')}
          </button>
          <button className="btn btn-primary btn-full" onClick={handleSave} disabled={saving}>
            {t(saving ? 'Saving…' : 'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
