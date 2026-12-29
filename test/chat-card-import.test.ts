// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { buildChatCardLink, CHAT_CARD_ORIGIN, CHAT_DRAFT_TTL_MS, CHAT_GUEST_DRAFT_KEY, clearGuestChatDraft, isChatCardFragment, isReservedChatTag, parseChatCardFragment, parseChatCardLink, readGuestChatDraft, saveGuestChatDraft, validateChatCardFields, type ChatCardDraft } from '../src/services/chatCardImport';

const draft: ChatCardDraft = { front:'ja', ja:'こんにちは！ 元気？', en:'Hello & how are you? (friend)', es:'¡Hola!', notes:'Example: こんにちは。\nUse with a friend. + = # %', tags:['greeting','daily'] };
beforeEach(()=>{sessionStorage.clear();localStorage.clear();});
describe('ChatGPT card draft links',()=>{
  it('round-trips Unicode, notes, punctuation, and the optional third language through an encoded Markdown link',()=>{
    const link=buildChatCardLink(draft);
    expect(link).toMatch(/^https:\/\/sumi\.sumidev\.com\/#save-card\?/);
    expect(link).toContain('%26');expect(link).toContain('%28');expect(link).toContain('%3D');expect(link).toContain('%23');
    expect(parseChatCardLink(link)).toEqual({ok:true,draft});
    expect(parseChatCardLink('[Review and save flashcard]('+link+')')).toEqual({ok:true,draft});
  });
  it('defaults to Japanese front if available, otherwise English; keeps optional third language empty',()=>{
    expect(parseChatCardFragment('#save-card?ja=%E7%8C%AB&en=cat')).toEqual({ok:true,draft:{front:'ja',ja:'猫',en:'cat',es:'',notes:'',tags:[]}});
    expect(parseChatCardFragment('#save-card?en=cat&es=gato')).toEqual({ok:true,draft:{front:'en',ja:'',en:'cat',es:'gato',notes:'',tags:[]}});
    expect(parseChatCardFragment('#save-card?front=es&ja=%E7%8C%AB&es=gato')).toMatchObject({ok:true,draft:{front:'es'}});
    expect(parseChatCardFragment('#save-card?front=ja&en=cat&es=gato')).toEqual({ok:false});
  });
  it('rejects unknown, duplicate, malformed, missing, ambiguous or credential-like fields',()=>{
    const invalid=[
      '#save-card', '#save-card?ja=猫', '#save-card?ja=猫&en=cat&en=dog',
      '#save-card?ja=%&en=cat','#save-card?ja=%E0%A4%A&en=cat','#save-card?ja=%C0%AF&en=cat',
      '#save-card?ja=%00&en=cat','#save-card?ja=猫&en=cat&token=secret',
      '#save-card?ja=猫&en=cat&front=fr','#save-card?ja=猫&en=cat&front=',
      '#save-card?ja=猫&en=cat&__proto__=x','#save-card?ja=猫&en=cat&notes=a=b',
      '#save-card?ja=猫&en=cat&notes=x#y','#save-card?ja=猫&en=cat&ta%67s=foo',
      '#save-card?ja=猫&en=cat&notes=unencoded words',
    ];
    for(const value of invalid)expect(parseChatCardFragment(value)).toEqual({ok:false});
    expect(isChatCardFragment('#auth_token=secret&auth_state=x')).toBe(false);
    expect(isChatCardFragment('#save-card?ja=x')).toBe(true);
    expect(isChatCardFragment('#another-section')).toBe(false);
  });
  it('rejects malicious/foreign URLs and oversized fields without navigating',()=>{
    for(const url of [
      'https://evil.example/#save-card?ja=x&en=y','https://sumi.sumidev.com.evil.example/#save-card?ja=x&en=y',
      'http://sumi.sumidev.com/#save-card?ja=x&en=y','https://a:b@sumi.sumidev.com/#save-card?ja=x&en=y',
      CHAT_CARD_ORIGIN+'/private#save-card?ja=x&en=y', CHAT_CARD_ORIGIN+'/?ja=x&en=y#save-card?ja=x&en=y',
      'javascript:alert(1)',
    ])expect(parseChatCardLink(url)).toEqual({ok:false});
    expect(parseChatCardFragment('#save-card?ja='+('a'.repeat(501))+'&en=cat')).toEqual({ok:false});
    expect(parseChatCardFragment('#save-card?ja=x&en=y&notes='+('a'.repeat(1201)))).toEqual({ok:false});
    expect(parseChatCardFragment('#save-card?ja=x&en=y&notes='+('%41'.repeat(3000)))).toEqual({ok:false});
  });
  it('rejects the entire reserved library marker namespace and caps tag count while preserving ordinary favorite/deck tags',()=>{
    expect(isReservedChatTag('__SUMITOMO_LIBRARY_V1__deck:Private')).toBe(true);
    expect(parseChatCardFragment('#save-card?ja=x&en=y&tags=__sumitomo_library_v1__favorite')).toEqual({ok:false});
    expect(parseChatCardFragment('#save-card?ja=x&en=y&tags=__SUMITOMO_LIBRARY_V1__deck%3Afoo')).toEqual({ok:false});
    expect(validateChatCardFields({...draft,tags:Array.from({length:13},(_,i)=>'t'+i).join(',')})).toEqual({ok:false});
    expect(validateChatCardFields({...draft,tags:' Favorite, deck:trip, favorite ' })).toMatchObject({ok:true,draft:{tags:['favorite','deck:trip']}});
  });
  it('keeps expiring unbound guest draft only in sessionStorage, validates restored data and clears on expiry/discard',()=>{
    const createdAt=1000;
    expect(saveGuestChatDraft(draft,createdAt)).toBe(true);
    expect(readGuestChatDraft(createdAt+1)).toEqual({draft,createdAt});
    expect(localStorage.getItem(CHAT_GUEST_DRAFT_KEY)).toBeNull();
    expect(readGuestChatDraft(createdAt+CHAT_DRAFT_TTL_MS)).toBeNull();
    expect(sessionStorage.getItem(CHAT_GUEST_DRAFT_KEY)).toBeNull();
    saveGuestChatDraft(draft,createdAt);
    clearGuestChatDraft();
    expect(readGuestChatDraft(createdAt+1)).toBeNull();
    sessionStorage.setItem(CHAT_GUEST_DRAFT_KEY,JSON.stringify({createdAt,draft:{...draft,tags:['__sumitomo_library_v1__favorite']}}));
    expect(readGuestChatDraft(createdAt+1)).toBeNull();
    expect(sessionStorage.getItem(CHAT_GUEST_DRAFT_KEY)).toBeNull();
  });
});
