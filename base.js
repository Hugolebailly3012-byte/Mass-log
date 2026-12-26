/* Remplace la base de Claude par Supabase, avec copie locale pour marcher sans réseau. */
{
const C=window.MUSCU||{},URL_=String(C.url||'').trim().replace(/^(https:\/\/[^\/]+).*$/,'$1'),CLE=String(C.cle||'').trim();
const lit=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},ecrit=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let ses=lit('muscu-session',null),docs=lit('muscu-docs',{}),file=lit('muscu-file',{}),num=Date.now();
const ecoute={},$=i=>document.getElementById(i),statut=t=>setTimeout(()=>{$('etat').textContent=t},0);
const req=(p,o={})=>fetch(URL_+p,{...o,signal:AbortSignal.timeout?AbortSignal.timeout(o.ms||8000):undefined,headers:{apikey:CLE,'Content-Type':'application/json',...o.headers}});
class Deconnecte extends Error{}
const garde=j=>{ses={jeton:j.access_token,refresh:j.refresh_token,fin:Date.now()+j.expires_in*1000,uid:j.user.id};ecrit('muscu-session',ses)};
let enCours=null;
function jeton(){
  if(!ses)return Promise.reject(new Deconnecte());
  if(ses.fin-Date.now()>60000)return Promise.resolve(ses.jeton);
  return enCours??=(async()=>{
    const r=await req('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:ses.refresh})});
    if([400,401,403].includes(r.status))throw new Deconnecte();
    if(!r.ok)throw new Error('réseau');
    garde(await r.json());return ses.jeton;
  })().finally(()=>enCours=null);
}
async function api(q,o={}){
  const t=await jeton(),r=await req('/rest/v1/muscu_docs'+q,{...o,headers:{Authorization:'Bearer '+t,...o.headers}});
  if(r.status===401){ses.fin=0;throw new Error('jeton')}
  if(!r.ok)throw Object.assign(new Error('serveur '+r.status),{http:r.status});
  return r;
}
const diffuse=()=>{for(const c in ecoute)ecoute[c]({metadata:{fromCache:false},docs:Object.keys(docs).filter(p=>p.startsWith(c+'/')).map(p=>({id:p.slice(c.length+1),data:()=>docs[p]}))})};
let envoi=null;
function envoie(){return envoi??=(async()=>{
  for(let p;p=Object.keys(file)[0];){
    const f=file[p],i=p.indexOf('/'),col=p.slice(0,i),id=p.slice(i+1);
    if(f.v===null)await api(`?col=eq.${encodeURIComponent(col)}&id=eq.${encodeURIComponent(id)}`,{method:'DELETE'});
    else await api('?on_conflict=user_id,col,id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:ses.uid,col,id,data:f.v,updated_at:new Date().toISOString()})});
    if(file[p]?.n===f.n)delete file[p];ecrit('muscu-file',file);
  }
})().finally(()=>envoi=null)}
async function recoit(){
  const n={};
  for(let o=0;;o+=1000){const l=await(await api(`?select=col,id,data&order=col,id&limit=1000&offset=${o}`)).json();for(const x of l)n[x.col+'/'+x.id]=x.data;if(l.length<1000)break}
  for(const p in file)if(file[p].v===null)delete n[p];else n[p]=file[p].v;
  docs=n;ecrit('muscu-docs',docs);diffuse();
}
function souci(e){
  if(e instanceof Deconnecte){connexion();return}
  statut(e.http?`Erreur ${e.http} : prévenir Claude`:Object.keys(file).length?'Gardé sur le téléphone, envoi au retour du réseau':'Hors ligne');
}
async function synchro(){try{await envoie();await recoit();statut('À jour')}catch(e){souci(e)}}
const ecris=async(p,v)=>{
  if(v===null)delete docs[p];else docs[p]=v;file[p]={v,n:++num};
  ecrit('muscu-docs',docs);ecrit('muscu-file',file);
  try{await envoie()}catch(e){souci(e)}
};
let ouvert;const attend=new Promise(r=>ouvert=r);
async function demarre(){
  $('porte').hidden=true;$('sortie').hidden=false;
  try{await envoie();await recoit()}catch(e){if(e instanceof Deconnecte){connexion();return}if(!Object.keys(docs).length){souci(e);setTimeout(demarre,5000);return}souci(e)}
  ouvert();
}
function connexion(){$('porte').hidden=false;$('sortie').hidden=true}
$('porte').addEventListener('submit',async e=>{
  e.preventDefault();const m=$('p-msg');m.textContent='Connexion…';
  try{
    const r=await req('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('p-mail').value.trim(),password:$('p-mdp').value})});
    if(!r.ok){m.textContent=r.status===400?'Email ou mot de passe incorrect.':`Connexion refusée (erreur ${r.status}). Vérifie config.js.`;return}
    const j=await r.json();
    if(lit('muscu-uid',j.user.id)!==j.user.id){docs={};file={};ecrit('muscu-docs',docs);ecrit('muscu-file',file)}
    ecrit('muscu-uid',j.user.id);garde(j);$('p-mdp').value='';m.textContent='';demarre();
  }catch{m.textContent='Pas de réponse. Vérifie ta connexion Internet.'}
});
$('sortie').addEventListener('click',async()=>{
  try{await envoie()}catch{}
  if(Object.keys(file).length){statut('Attends le réseau : des saisies ne sont pas encore envoyées');return}
  const t=ses?.jeton;ses=null;for(const k of['muscu-session','muscu-docs','muscu-file','muscu-uid'])localStorage.removeItem(k);
  if(t)await Promise.race([req('/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+t}}).catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);
  location.reload();
});
addEventListener('online',()=>ses&&synchro());
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ses&&$('porte').hidden)synchro()});
setInterval(()=>{if(ses&&Object.keys(file).length)synchro()},30000);
const db={collection:c=>({onSnapshot(f){ecoute[c]=f;setTimeout(diffuse,0)}}),doc:p=>({set:v=>ecris(p,v),delete:()=>ecris(p,null)})};
const downloads={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}};
async function sto(p,o={}){
  const t=await jeton(),r=await req('/storage/v1/object'+p,{ms:60000,...o,headers:{Authorization:'Bearer '+t,...o.headers}});
  if(!r.ok){const m=await r.text();throw Object.assign(new Error(m),{bucket:/bucket not found|row-level security/i.test(m)})}
  return r;
}
const photos={
  liste:async()=>(await(await sto('/list/photos',{method:'POST',body:JSON.stringify({prefix:ses.uid,limit:1000,sortBy:{column:'name',order:'asc'}})})).json()).map(x=>x.name),
  lire:async n=>(await sto(`/authenticated/photos/${ses.uid}/${n}`,{cache:'no-cache'})).blob(),
  ajoute:(n,b)=>sto(`/photos/${ses.uid}/${n}`,{method:'POST',body:b,headers:{'Content-Type':'image/jpeg','x-upsert':'true'}}),
  ote:n=>sto(`/photos/${ses.uid}/${n}`,{method:'DELETE'})
};
const compte={async mdp(p){const t=await jeton(),r=await req('/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+t},body:JSON.stringify({password:p})});if(!r.ok)throw new Error('refus')}};
window.claude={use:async n=>n==='compte'?compte:n==='photos'?photos:n==='db'?(await attend,db):n==='downloads'?downloads:null};
if(!URL_||!CLE){$('porte').hidden=false;$('p-form').hidden=true;$('p-msg').textContent='Il reste à remplir config.js avec l\'adresse et la clé publique Supabase.'}
else if(ses)demarre();else connexion();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
