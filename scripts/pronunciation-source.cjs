// Extract only public prompt text; never connect to the account database.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path');
function read(name){
  const code=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'..',name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const exports={};new Function('exports',code)(exports);return exports;
}
const {englishLearningPath}=read('src/content/englishLearningPath.ts');
const {englishPacks}=read('src/content/englishPhrases.ts');
const phrases=[...englishLearningPath.flatMap(l=>l.phrases),...englishPacks.flatMap(l=>l.phrases)];
console.log(JSON.stringify({en:[...new Set(phrases.map(p=>p.en))],ja:[...new Set([...phrases.map(p=>p.ja),'もったいない','勿体ない','勿体無い','こんにちは','ありがとう'])]}));
