/* Runs the learner's Python away from the page. Files are written fresh for every run. */
import {loadPyodide} from './py/pyodide.mjs';
let py;
const boot=loadPyodide({indexURL:new URL('./py/',import.meta.url).href}).then(p=>{py=p;postMessage({id:'boot'})},e=>postMessage({id:'boot',err:String(e)}));
onmessage=async e=>{await boot;const{id,code,files}=e.data;let out='',n=0;const add=s=>{if(n<20000){out+=s+'\n';n+=s.length}};
 py.setStdout({batched:add});py.setStderr({batched:add});
 try{py.runPython('import os,sys\nfor f in os.listdir("."):\n    if os.path.isfile(f): os.remove(f)\nfor m in ("tiffin_api","tiffin_ai"): sys.modules.pop(m,None)\nif "." not in sys.path: sys.path.insert(0,".")\nimport importlib; importlib.invalidate_caches()');
  for(const f in files)py.FS.writeFile(f,files[f]??'');const g=py.toPy({__name__:'__main__'});py.runPython(code,{globals:g,filename:'script.py'});g.destroy();postMessage({id,out})}
 catch(x){const m=String(x.message||x);const l=[...m.matchAll(/File "script\.py", line (\d+)/g)].pop();postMessage({id,out,err:m,line:l?+l[1]:0})}};
