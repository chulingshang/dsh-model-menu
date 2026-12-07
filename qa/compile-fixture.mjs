import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const qa=path.dirname(fileURLToPath(import.meta.url));
const pkg=path.resolve(qa,'../exact/published/package');
const source=path.join(pkg,'src/client/ModelSelect.tsx');
export function hash(file){return createHash('sha256').update(fs.readFileSync(file)).digest('hex')}
export async function compile(bundleOnly=false){
 const opts={absWorkingDir:qa,stdin:{contents:(bundleOnly?'':`export * from ${JSON.stringify(source)};export {en} from ${JSON.stringify(path.join(pkg,'src/client/locales.ts'))};`)+`export * as primitives from './real-primitives.mjs';`,resolveDir:qa},alias:{'@deepseek-ai/dsh-client-ui-primitives':path.join(qa,'real-primitives.mjs')},plugins:[{name:'resolve-real-primitive-exports',setup(b){b.onResolve({filter:/^@deepseek-ai\/dsh-client-ui-primitives\/src\//},a=>({path:createRequire(import.meta.url).resolve(a.path)}))}}],bundle:true,jsx:'automatic',external:['react','react-dom','clsx'],platform:'node',format:'cjs',outfile:path.join(qa,'.generated','component.cjs'),logLevel:'silent'};
 await build(opts); const m=createRequire(import.meta.url)(opts.outfile);
 const css=fs.readFileSync(opts.outfile.replace('.cjs','.css'),'utf8');
 const style=document.createElement('style'); style.textContent=css; document.head.append(style);
 if(!bundleOnly)console.log('TSX sha256',hash(source),'CSS sha256',hash(path.join(pkg,'src/client/ModelSelect.module.css')));
 return m;
}
