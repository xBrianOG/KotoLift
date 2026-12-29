import { useInterfaceLanguage } from '../services/interfaceLanguage';

export function LegalLinks() {
  const { language } = useInterfaceLanguage();
  const ja = language === 'ja';
  const suffix = ja ? '#ja' : '';
  return (
    <nav aria-label={ja ? '法的情報とサポート' : 'Legal information and support'}
      style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px 18px', marginTop: 'var(--space-lg)', fontSize: 'var(--font-sm)', color: 'var(--text-secondary)' }}>
      <a style={{ color: 'inherit', textDecoration: 'underline' }} href={'https://sumi.sumidev.com/privacy/'+suffix} target="_blank" rel="noopener noreferrer">{ja ? 'プライバシー' : 'Privacy'}</a>
      <a style={{ color: 'inherit', textDecoration: 'underline' }} href={'https://sumi.sumidev.com/terms/'+suffix} target="_blank" rel="noopener noreferrer">{ja ? '利用条件・運営者' : 'Terms & legal notice'}</a>
      <a style={{ color: 'inherit', textDecoration: 'underline' }} href={'https://sumi.sumidev.com/chatgpt-plugin/'+suffix} target="_blank" rel="noopener noreferrer">{ja ? 'サポート' : 'Support'}</a>
    </nav>
  );
}
