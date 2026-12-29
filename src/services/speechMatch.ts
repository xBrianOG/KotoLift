// Speech-to-text agreement is not a pronunciation or accent grade.
// Compare in order, normalize typography, bound to 0–100, and penalize extra words.
function tokens(value: string, lang: string): string[] {
  const normalized = value.normalize('NFKC').toLocaleLowerCase().replace(/[’‘]/g,"'");
  if (lang === 'ja') return Array.from(normalized.replace(/[^\p{L}\p{N}]/gu,''));
  return normalized.match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
}
export function speechMatch(expected: string, heard: string, lang: string): number {
  const a=tokens(expected,lang),b=tokens(heard,lang);
  if(!a.length||!b.length) return 0;
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;
  }
  return Math.max(0,Math.round(100*(1-row[b.length]/Math.max(a.length,b.length))));
}
