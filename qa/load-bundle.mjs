import {createRequire} from 'node:module';
import {runInThisContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
// Capture the component via the production loader & slot contract, without rewriting any bundle bytes.
export function load(file,primitives){
 const bytes=readFileSync(file),sha=createHash('sha256').update(bytes).digest('hex');
 if(process.env.EXPECTED_BUNDLE_SHA256)assert.equal(sha,process.env.EXPECTED_BUNDLE_SHA256.toLowerCase());
 let module,component,en;
 window.__ModuleLoader__={load(def){assert.equal(def.id,'@deepseek-ai/dsh-client-ui-model-selection');module=def.factory(id=>{
   if(id==='@deepseek-ai/dsh-client-ui-primitives')return primitives;
   assert.ok(['react','react-dom','react/jsx-runtime','@deepseek-ai/cordis','@deepseek-ai/dsh-client-store'].includes(id),id);return require(id);
 })}};
 runInThisContext(bytes.toString('utf8'),{filename:file,timeout:5000});
 const ctx={effect:fn=>fn(),plugin:()=>{},locale:{bind:()=>k=>k,register:(ns,dict)=>{assert.equal(ns,'model');en=dict.en}},sessions:{},modelDirectories:{},get:id=>{assert.equal(id,'commandUi');return {register:()=>{}}},slots:{inject:(_key,fn)=>fn(),register:(spec,fn)=>{assert.equal(spec.name,'conversation.input.model');component=fn}},inject:(_ids,fn)=>fn(ctx)};
 module.apply(ctx);assert.equal(typeof component,'function');console.log(`Mounted production conversation.input.model factory; bytes=${bytes.length}; sha256=${sha}`);return {ModelSelect:component,en};
}
