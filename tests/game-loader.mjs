import vm from 'node:vm';import fs from 'node:fs';import path from 'node:path';
export function loadGame(file,globals={}){
 const cache=new Map(),sandbox=vm.createContext({console,Date,Math,JSON,Promise,...globals});
 function load(f){f=path.resolve(f);if(cache.has(f))return cache.get(f).exports;const module={exports:{}};cache.set(f,module);const fn=vm.runInContext('(function(require,module){'+fs.readFileSync(f,'utf8')+'\n})',sandbox,{filename:f});fn(name=>{if(!name.startsWith('.'))throw Error('CLIENT_NODE_IMPORT');return load(path.resolve(path.dirname(f),name));},module);return module.exports;}
 return load(file);
}
