// @vitest-environment jsdom
import React,{act} from 'react';
import { createRoot,type Root } from 'react-dom/client';
import { beforeEach,afterEach,describe,it,expect,vi } from 'vitest';
import type { ChatCardDraft } from '../src/services/chatCardImport';
const fake=vi.hoisted(()=>({owner:'account-a',signedIn:true,create:vi.fn(),review:vi.fn()}));
vi.mock('../src/services/auth',()=>({getStoredUser:()=>({id:fake.owner,name:'Learner',email:'learner@example.invalid'}),isLoggedIn:()=>fake.signedIn}));
vi.mock('../src/services/cards',()=>({createCard:fake.create}));
vi.mock('../src/services/review',()=>({ensureReviewStates:fake.review}));
vi.mock('../src/services/settings',()=>({getLearningSettings:()=>({nativeLang:'en',secondaryLang:'ja'})}));
import { AddCardScreen } from '../src/components/AddCardScreen';
const draft:ChatCardDraft={front:'es',ja:'猫',en:'cat',es:'gato',notes:'Original grammar note',tags:['animals']};
let root:Root,container:HTMLDivElement;
beforeEach(()=>{(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);fake.owner='account-a';fake.signedIn=true;fake.create.mockReset().mockResolvedValue({id:'c'});fake.review.mockReset().mockResolvedValue(undefined);});
afterEach(()=>{act(()=>root.unmount());container.remove();});
async function render(onSave=vi.fn(),onDismiss=vi.fn()){await act(async()=>root.render(<AddCardScreen importedDraft={draft} expectedOwner="account-a" onSave={onSave} onDismissDraft={onDismiss}/>));return {onSave,onDismiss};}
const button=(text:string)=>[...container.querySelectorAll('button')].find(x=>x.textContent?.trim()===text)!;
async function input(id:string,value:string){
 const el=container.querySelector('#'+id) as HTMLInputElement|HTMLTextAreaElement;
 const proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
 await act(async()=>{Object.getOwnPropertyDescriptor(proto,'value')?.set?.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));});
}
describe('explicit imported draft confirmation',()=>{
 it('starts editable with all supplied languages, notes/front, visible account and no API writes',async()=>{
   await render();
   expect(container.textContent).toContain('learner@example.invalid');
   expect((container.querySelector('#chat-card-front-language') as HTMLSelectElement).value).toBe('es');
   expect((container.querySelector('#chat-card-notes') as HTMLTextAreaElement).value).toBe(draft.notes);
   expect((container.querySelector('#chat-card-text-ja') as HTMLTextAreaElement).value).toBe('猫');
   expect(fake.create).not.toHaveBeenCalled();expect(fake.review).not.toHaveBeenCalled();
 });
 it('only creates the edited card once on explicit confirmation and preserves notes/front',async()=>{
   const saved=vi.fn();await render(saved);
   await input('chat-card-text-en','a cat');
   await input('chat-card-notes','Edited note');
   const submit=button('Confirm and save card');
   await act(async()=>{submit.click();submit.click();});
   expect(fake.create).toHaveBeenCalledOnce();
   expect(fake.create).toHaveBeenCalledWith('gato','a cat','gato',['animals'],'Edited note','es',undefined,undefined,undefined,'猫');
   expect(fake.review).toHaveBeenCalledOnce();expect(saved).toHaveBeenCalledOnce();
 });
 it('rejects reserved editable tags and an account change before save',async()=>{
   await render();
   await input('chat-card-tags','__sumitomo_library_v1__favorite');
   await act(async()=>button('Confirm and save card').click());
   expect(container.querySelector('[role=alert]')?.textContent).toContain('Reserved library tags');
   await input('chat-card-tags','animals');
   fake.owner='account-b';
   await act(async()=>button('Confirm and save card').click());
   expect(container.querySelector('[role=alert]')?.textContent).toContain('Your account changed');
   expect(fake.create).not.toHaveBeenCalled();
 });
 it('does not seed review data or invoke save callback if the owner switches in flight',async()=>{
   const save=vi.fn();let resolve!:(card:{id:string})=>void;
   fake.create.mockReturnValueOnce(new Promise(r=>resolve=r));
   await render(save);
   await act(async()=>button('Confirm and save card').click());
   fake.owner='account-b';
   await act(async()=>resolve({id:'c'}));
   expect(fake.review).not.toHaveBeenCalled();expect(save).not.toHaveBeenCalled();
 });
 it('distinguishes a server-confirmed sign-in rejection and preserves the imported draft',async()=>{
   fake.create.mockRejectedValueOnce(Object.assign(new Error('unauthorized'),{name:'CardApiError',status:401}));
   const {onSave}=await render();
   await act(async()=>button('Confirm and save card').click());
   expect(container.querySelector('[role=alert]')?.textContent).toContain('Your sign-in is no longer valid');
   expect((container.querySelector('#chat-card-text-es') as HTMLTextAreaElement).value).toBe('gato');
   expect(onSave).not.toHaveBeenCalled();expect(fake.review).not.toHaveBeenCalled();
   expect(fake.create).toHaveBeenCalledTimes(1);
 });
 it('discard and editable form failure do not silently save or erase draft text',async()=>{
   fake.create.mockRejectedValueOnce(new Error('offline'));
   const {onDismiss,onSave}=await render();
   await act(async()=>button('Confirm and save card').click());
   expect(container.querySelector('[role=alert]')?.textContent).toContain('Could not confirm the save');
   expect((container.querySelector('#chat-card-text-es') as HTMLTextAreaElement).value).toBe('gato');
   expect(onSave).not.toHaveBeenCalled();
   await act(async()=>button('Discard draft').click());
   expect(onDismiss).toHaveBeenCalledOnce();
 });
});
