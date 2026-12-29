// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it} from 'vitest';
import {InterfaceLanguageProvider,readInterfaceLanguage,persistInterfaceLanguage,translate,translateInterfaceError,useInterfaceLanguage} from '../src/services/interfaceLanguage';
let node:HTMLDivElement,root:Root;
beforeEach(()=>{localStorage.clear();(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;node=document.createElement('div');document.body.appendChild(node);root=createRoot(node);});
afterEach(()=>{act(()=>root.unmount());node.remove();});
function Probe(){const {language,t,setLanguage}=useInterfaceLanguage();return <><h1>{t('Settings')}</h1><p>{language}</p><button onClick={()=>setLanguage(language==='en'?'ja':'en')}>Toggle</button></>}
const render=(ownerId?:string)=>act(()=>root.render(<InterfaceLanguageProvider ownerId={ownerId}><Probe/></InterfaceLanguageProvider>));
describe('device-local interface language',()=>{
 it('defaults to English and supports named interpolation, with safe fallback',()=>{expect(translate('en','{count} cards',{count:4})).toBe('4 cards');expect(translate('ja','{count} cards',{count:4})).toBe('4枚のカード');expect(translate('ja','uncatalogued phrase')).toBe('uncatalogued phrase');expect(translate('ja','constructor')).toBe('constructor');expect(readInterfaceLanguage('one')).toBe('en');});
 it('switches immediately, persists for the same account, never affects study preferences',()=>{localStorage.setItem('review.direction:one','ja-en');render('one');expect(node.textContent).toContain('Settings');act(()=>node.querySelector('button')!.click());expect(node.textContent).toContain('設定');expect(document.documentElement.lang).toBe('ja');expect(readInterfaceLanguage('one')).toBe('ja');expect(localStorage.getItem('review.direction:one')).toBe('ja-en');render('two');expect(node.textContent).toContain('Settings');expect(document.documentElement.lang).toBe('en');render('one');expect(node.textContent).toContain('設定');act(()=>node.querySelector('button')!.click());expect(readInterfaceLanguage('one')).toBe('en');});
 it('ignores malformed account preferences and persists an explicit guest language separately',()=>{
   localStorage.setItem('sumitomo.interface-language.v1:one','xx');expect(readInterfaceLanguage('one')).toBe('en');
   render();expect(node.textContent).toContain('Settings');
   act(()=>node.querySelector('button')!.click());expect(readInterfaceLanguage()).toBe('ja');
   render('one');expect(node.textContent).toContain('設定');expect(readInterfaceLanguage('one')).toBe('ja');
   persistInterfaceLanguage(undefined,'en');render('two');expect(node.textContent).toContain('Settings');
   render('one');expect(node.textContent).toContain('設定');render();expect(node.textContent).toContain('Settings');
 });
 it('localizes known errors and uses safe readable Japanese fallback for unknown errors',()=>{
   expect(translateInterfaceError('ja','Invalid email or password','Authentication failed')).toBe('メールアドレスまたはパスワードが正しくありません。');
   expect(translateInterfaceError('ja','backend detail','Authentication failed')).toBe('ログインできませんでした。もう一度お試しください。');
   expect(translateInterfaceError('en','backend detail','Authentication failed')).toBe('backend detail');
 });
});
