/* Runs the reader's Python away from the page, like js/tsk/py-worker.js, and also has pandas, which is only fetched when the code asks for it.
   Files are written fresh for every run. The .whl files are the packages as Pyodide builds them. */
import{loadPyodide}from'../tsk/py/pyodide.mjs';
const at=f=>new URL(f,import.meta.url).href;
let py,pd=false;
const boot=loadPyodide({indexURL:at('../tsk/py/')}).then(p=>{py=p;postMessage({id:'boot'})},e=>postMessage({id:'boot',err:String(e)}));
const pandas=async()=>{if(pd)return;const b=await Promise.all(['numpy','six','python_dateutil','pytz','pandas'].map(n=>fetch(at(n+'.whl')).then(r=>{if(!r.ok)throw Error('pandas did not load');return r.arrayBuffer()})));for(const x of b)py.unpackArchive(x,'wheel');py.runPython('import importlib,warnings;importlib.invalidate_caches();import pandas as pd;pd.set_option("display.width",110);pd.set_option("display.max_columns",12)');pd=true};
onmessage=async e=>{await boot;const{id,code,files}=e.data;let out='',n=0;const add=s=>{if(n<20000){out+=s+'\n';n+=s.length}};
 try{if(/\bpandas\b|\bnumpy\b/.test(code)){await pandas();postMessage({id:'go',for:id})}}catch(x){return postMessage({id,out:'',err:'Error: pandas did not load. Check your internet and press Run again.'})}
 py.setStdout({batched:add});py.setStderr({batched:add});
 try{py.runPython('import os,sys\nfor f in os.listdir("."):\n    if os.path.isfile(f):\n        sys.modules.pop(f[:-3] if f.endswith(".py") else "",None); os.remove(f)\nif "." not in sys.path: sys.path.insert(0,".")\nimport importlib; importlib.invalidate_caches()');
  for(const f in files)py.FS.writeFile(f,files[f]??'');const g=py.toPy({__name__:'__main__'});py.runPython(code,{globals:g,filename:'script.py'});g.destroy();postMessage({id,out})}
 catch(x){const m=String(x.message||x);const l=[...m.matchAll(/File "script\.py", line (\d+)/g)].pop();postMessage({id,out,err:m,line:l?+l[1]:0})}};
