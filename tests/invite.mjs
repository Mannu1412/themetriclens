/* Tries to get into the invite-only course without an invitation, with the local Firebase emulators. The course here is made up. How to run: see rules.mjs */
import http from 'node:http';import {generateKeyPairSync,createSign} from 'node:crypto';
let n=0,bad=0;const ok=(t,v,x='')=>{n++;if(!v)bad++;console.log(v?'ok  ':'FAIL',t,v?'':x)};
const P='demo-tml',A='http://127.0.0.1:9099/identitytoolkit.googleapis.com',F=`http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`,H={'content-type':'application/json',authorization:'Bearer owner'};
const pair=()=>generateKeyPairSync('rsa',{modulusLength:2048}),google=pair(),other=pair(),pem=k=>k.privateKey.export({type:'pkcs8',format:'pem'});
const srv=http.createServer((q,r)=>r.end(q.url==='/keys'?JSON.stringify({keys:[{...google.publicKey.export({format:'jwk'}),kid:'k1',alg:'RS256'}]}):'{"access_token":"owner"}')).listen(8198);
const env={TEST_TOKEN_URL:'http://127.0.0.1:8198/token',TEST_JWKS:'http://127.0.0.1:8198/keys',TEST_FIRESTORE:'http://127.0.0.1:8080',TEST_AUTH:A,FIREBASE_KEY:JSON.stringify({private_key:pem(other),client_email:'s@x',project_id:P})};
const run=(await import(new URL('../netlify/functions/invite.mjs',import.meta.url))).default;
const b64=x=>Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64url'),now=()=>Math.floor(Date.now()/1000);
const token=(uid,o={},h={},k=google)=>{const b=b64({alg:'RS256',kid:'k1',...h})+'.'+b64({iss:'https://securetoken.google.com/'+P,aud:P,sub:uid,iat:now(),auth_time:now(),exp:now()+3600,...o});return b+'.'+createSign('RSA-SHA256').update(b).sign(pem(k),'base64url')};
const ask=async(t,q='',method='GET',body)=>{const r=await run(new Request('http://x/api/invite'+q,{method,headers:{...(t&&{authorization:'Bearer '+t})},...(body&&{body:JSON.stringify(body)})}));return{s:r.status,o:await r.json(),h:r.headers}};
ok('without the key: closed',(await ask('x')).s===503);Object.assign(process.env,env);
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${P}/accounts`,{method:'DELETE',headers:H});await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`,{method:'DELETE'});
const mk=async(email,confirmed=true)=>{const u=await(await fetch(`${A}/v1/accounts:signUp?key=x`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'secret1'})})).json();if(confirmed)await fetch(`${A}/v1/projects/${P}/accounts:update`,{method:'POST',headers:H,body:JSON.stringify({localId:u.localId,emailVerified:true})});return u};
const boss=await mk('boss@example.com'),guest=await mk('Guest@Example.com'),out=await mk('out@example.com'),fake=await mk('late@example.com',false);
await fetch(F+'/admins/'+boss.localId,{method:'PATCH',headers:H,body:JSON.stringify({fields:{a:{integerValue:'1'}}})});
const T=token(boss.localId),G=token(guest.localId),O=token(out.localId);
const course={title:'Made up',dek:'d',weights:{1:100},domains:{1:'One'},modules:[0,1,2].map(i=>({id:'m'+i,t:'M'+i,dek:'d',lessons:[{id:`l${i}-1`,t:'L',min:3,steps:[{t:'SECRET',b:[]}]}]})),bank:[{q:'SECRETQ',o:['a','b','c','d'],a:0,d:1,m:'m1'}],cards:[['SECRETC','x','m1']],plan:{weeks:[{t:'PLANWEEK',days:[{i:['l0-1']}]}]}};
let r=await ask(T);ok('admin, nothing uploaded yet',r.s===200&&r.o.course===null&&r.o.admin,JSON.stringify(r.o));
ok('not a course file',(await ask(T,'','PUT',{course:{title:'x'}})).o.error==='course');
ok('admin puts a course online',(await ask(T,'','PUT',{course})).s===200);
ok('bad address refused',(await ask(T,'','PUT',{emails:['nope']})).o.error==='emails');
r=await ask(T,'','PUT',{emails:[' GUEST@example.com ','late@example.com','guest@example.com']});ok('list saved, tidied',r.o.emails?.join()==='guest@example.com,late@example.com',JSON.stringify(r.o));
/* who gets in */
r=await ask(G);ok('invited person gets in',r.s===200&&r.o.course.modules.length===3&&!r.o.admin&&!r.o.emails,JSON.stringify(r.o));
{const c=async(w,q='?part=card')=>(await ask(w,q)).o,g=await c(G);ok('invited person sees the course card',g.card?.title==='Made up'&&g.card.total===3&&g.card.done===0&&!g.card.admin,JSON.stringify(g));const o=await ask(O,'?part=card');ok('nobody else does',o.s===200&&JSON.stringify(o.o)==='{"card":null}',JSON.stringify(o.o));ok('nor without a login',(await ask('','?part=card')).s===401);ok('admin sees it',(await c(T)).card?.admin===true)}
ok('the course page holds no lesson text',!/SECRET/.test(JSON.stringify(r.o)));ok('never cached, never indexed',/no-store/.test(r.h.get('cache-control'))&&r.h.get('x-robots-tag')==='noindex');
ok('lessons',(await ask(G,'?part=m0')).o.lessons?.[0].steps[0].t==='SECRET');ok('questions',(await ask(G,'?part=bank')).o.bank?.length===1);
for(const p of ['access','../admins/'+boss.localId,'m99','course','m1/../access'])ok('other parts closed: '+p,(await ask(G,'?part='+encodeURIComponent(p))).s>=400);
/* who doesn't */
const no=async(t,k,s,e)=>{for(const q of ['','?part=m1','?part=bank']){const x=await ask(k,q);ok(`${t} ${q}`,x.s===s&&x.o.error===e&&!/SECRET|Made up/.test(JSON.stringify(x.o)),x.s+JSON.stringify(x.o))}};
await no('no login',null,401,'login');await no('not on the list',O,403,'closed');await no('email not confirmed',token(fake.localId),403,'confirm');
for(const [t,k] of Object.entries({'signed by someone else':token(guest.localId,{},{},other),'expired':token(guest.localId,{exp:now()-1}),'another project':token(guest.localId,{aud:'x',iss:'https://securetoken.google.com/x'}),'unknown key':token(guest.localId,{},{kid:'zz'}),'no signature':G.split('.').slice(0,2).join('.')+'.','alg none':b64({alg:'none',kid:'k1'})+'.'+G.split('.')[1]+'.','changed inside':[G.split('.')[0],b64({iss:'https://securetoken.google.com/'+P,aud:P,sub:boss.localId,iat:now(),exp:now()+99}),G.split('.')[2]].join('.'),'odd user id':token('../admins/x'),'emulator token':guest.idToken}))ok('refused: '+t,(await ask(k)).s===401);
r=await ask(token(out.localId,{email:'guest@example.com',email_verified:true}));ok('an email claimed in the token is not trusted',r.s===403);
/* the database itself is closed to browsers, also for an invited person and for one who isn't */
for(const [t,k] of [['invited',guest.idToken],['not invited',out.idToken],['no login',null]])for(const d of ['invites/m1','invites/bank','invites/access','invites','inviteProgress/'+guest.localId]){const h={'content-type':'application/json',...(k&&{authorization:'Bearer '+k})};ok(`database read closed, ${t}: ${d.split('/').slice(0,2).join('/').slice(0,20)}`,(await fetch(F+'/'+d,{headers:h})).status===403)}
ok('database write closed',(await fetch(F+'/invites/access',{method:'PATCH',headers:{'content-type':'application/json',authorization:'Bearer '+out.idToken},body:JSON.stringify({fields:{j:{stringValue:'{"emails":["out@example.com"]}'}}})})).status===403);
/* only admins change things */
ok('invited person can\'t change the list',(await ask(G,'','PUT',{emails:['x@y.zz']})).o.error==='admin');ok('or the course',(await ask(G,'','PUT',{course})).o.error==='admin');ok('stranger can\'t either',(await ask(O,'','PUT',{emails:['out@example.com']})).s===403);ok('stranger can\'t save progress',(await ask(O,'','POST',{state:{a:1}})).s===403);
/* progress */
ok('the plan comes with the course',(await ask(G)).o.course?.plan?.weeks[0].t==='PLANWEEK');ok('a stranger gets no plan',!JSON.stringify((await ask(O)).o).includes('PLANWEEK'));ok('progress saved',(await ask(G,'','POST',{state:{done:{'l0-1':1}}})).s===200);ok('and comes back',(await ask(G)).o.state.done?.['l0-1']===1);ok('only their own',!(await ask(T)).o.state.done);ok('huge progress refused',(await ask(G,'','POST',{state:{a:'x'.repeat(2e5)}})).s===400);
ok('shorter course file',(await ask(T,'','PUT',{course:{...course,modules:course.modules.slice(0,2)}})).s===200&&(await ask(G,'?part=m2')).s===404);ok('progress stays with new lessons',(await ask(G)).o.state.done?.['l0-1']===1);
/* logins that were ended: a password reset or log-out everywhere, and a switched-off account */
{const set=o=>fetch(`${A}/v1/projects/${P}/accounts:update`,{method:'POST',headers:H,body:JSON.stringify(o)});
ok('refused: a login from before a password reset',(await ask(token(guest.localId,{auth_time:now()-9999}))).s===401&&(await ask(token(boss.localId,{auth_time:now()-9999}),'','PUT',{emails:['x@y.zz']})).s===401);
const dead=await mk('dead@example.com');await fetch(F+'/admins/'+dead.localId,{method:'PATCH',headers:H,body:JSON.stringify({fields:{a:{integerValue:'1'}}})});const D=token(dead.localId);ok('a second admin gets in',(await ask(D)).s===200);await set({localId:dead.localId,disableUser:true});ok('refused: a switched-off account, also an admin',(await ask(D)).s===401);
await fetch(`${A}/v1/projects/${P}/accounts:delete`,{method:'POST',headers:H,body:JSON.stringify({localId:dead.localId})});ok('refused: a deleted account',(await ask(D)).s===401)}
/* closing it */
await ask(T,'','PUT',{emails:[]});await no('taken off the list',G,403,'closed');ok('admin still in',(await ask(T)).s===200);
ok('deleting an account forgets the progress',(await ask(G,'','DELETE')).s===200&&(await fetch(F+'/inviteProgress/'+guest.localId,{headers:H})).status===404);
console.log(n-bad+'/'+n);srv.close();process.exit(bad?1:0)
