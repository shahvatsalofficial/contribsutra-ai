// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {cp,mkdir,lstat,readdir,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {existingRoot} from './util.mjs';
const SELF_ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
export const IDE_PATHS={claude:'.claude/skills',cursor:'.cursor/skills',codex:'.agents/skills',gemini:'.gemini/skills',copilot:'.github/skills',opencode:'.agents/skills'};
export async function installSkills(target,ide){
 const rel=IDE_PATHS[ide];if(!rel)throw new Error('Unsupported IDE');
 const root=await existingRoot(target);const base=path.resolve(root,rel);
 let current=root;
 for(const part of rel.split('/')){current=path.join(current,part);let st;try{st=await lstat(current);}catch(e){if(e.code==='ENOENT'){await mkdir(current);continue;}throw e;}if(st.isSymbolicLink()||!st.isDirectory())throw new Error('Refusing symlink or non-directory in skill destination');}
 const source=path.join(SELF_ROOT,'skills');const skills=(await readdir(source,{withFileTypes:true})).filter(e=>e.isDirectory()).map(e=>e.name);
 // Fail closed before copying any files: never overwrite a previous installation.
 for(const name of skills){try{await lstat(path.join(base,name));throw new Error(`Refusing to overwrite skill ${name}`);}catch(e){if(e.code!=='ENOENT')throw e;}}
 for(const name of skills)await cp(path.join(source,name),path.join(base,name),{recursive:true,force:false,errorOnExist:true});
 return {ide,destination:rel,installed:skills.length,names:skills};
}
export async function listSkillNames(){
 const source=path.join(SELF_ROOT,'skills');
 return (await readdir(source,{withFileTypes:true})).filter(e=>e.isDirectory()).map(e=>e.name).sort();
}
async function destination(target,ide){
 const rel=IDE_PATHS[ide];if(!rel)throw new Error('Unsupported IDE');
 const root=await existingRoot(target);const base=path.resolve(root,rel);
 let current=root;
 for(const part of rel.split('/')){current=path.join(current,part);let st;try{st=await lstat(current);}catch(e){if(e.code==='ENOENT')return {rel,base,missing:true};throw e;}if(st.isSymbolicLink()||!st.isDirectory())throw new Error('Refusing symlink or non-directory in skill destination');}
 return {rel,base,missing:false};
}
export async function verifySkills(target,ide){
 const names=await listSkillNames();const dest=await destination(target,ide);
 if(dest.missing)return {ide,destination:dest.rel,verified:false,missing:names,mismatched:[]};
 const missing=[],mismatched=[];
 for(const name of names){
  const from=path.join(SELF_ROOT,'skills',name),to=path.join(dest.base,name);
  let st;try{st=await lstat(to);}catch(e){if(e.code==='ENOENT'){missing.push(name);continue;}throw e;}
  if(st.isSymbolicLink()||!st.isDirectory()){mismatched.push(name);continue;}
  const want=await fileHashes(from),got=await fileHashes(to);
  const keys=[...new Set([...Object.keys(want),...Object.keys(got)])];
  if(keys.some(k=>want[k]!==got[k]))mismatched.push(name);
 }
 return {ide,destination:dest.rel,verified:missing.length===0&&mismatched.length===0,missing,mismatched};
}
async function fileHashes(dir,prefix=''){
 const out={};
 for(const e of await readdir(dir,{withFileTypes:true})){
  if(e.isSymbolicLink())throw new Error('Refusing symlink in skill tree');
  const rel=prefix?`${prefix}/${e.name}`:e.name,full=path.join(dir,e.name);
  if(e.isDirectory())Object.assign(out,await fileHashes(full,rel));
  else if(e.isFile())out[rel]=createHash('sha256').update(await readFile(full)).digest('hex');
 }
 return out;
}
export async function updateSkills(target,ide){
 const names=await listSkillNames();const dest=await destination(target,ide);
 if(dest.missing)return installSkills(target,ide);
 const source=path.join(SELF_ROOT,'skills');
 for(const name of names){
  const to=path.join(dest.base,name);let st;try{st=await lstat(to);}catch(e){if(e.code!=='ENOENT')throw e;}
  if(st?.isSymbolicLink())throw new Error(`Refusing to update through symlink ${name}`);
  await cp(path.join(source,name),to,{recursive:true,force:true});
 }
 return {ide,destination:dest.rel,updated:names.length,names};
}
export async function uninstallSkills(target,ide){
 const names=await listSkillNames();const dest=await destination(target,ide);
 if(dest.missing)return {ide,destination:dest.rel,removed:[]};
 const removed=[];
 for(const name of names){
  const dir=path.join(dest.base,name);let st;try{st=await lstat(dir);}catch(e){if(e.code==='ENOENT')continue;throw e;}
  if(st.isSymbolicLink()||!st.isDirectory())throw new Error(`Refusing to remove ${name}`);
  await rm(dir,{recursive:true});removed.push(name);
 }
 return {ide,destination:dest.rel,removed};
}
