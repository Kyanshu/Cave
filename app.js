"use strict";
const $=id=>document.getElementById(id);
const ratings=["À ne pas racheter","Pas terrible mais pas cher","Correct","Bon","Excellent"];
const ratingColors=["#a52132","#a94f09","#87620b","#427520","#137044"];
const types={"":"Non renseigné",rouge:"Rouge",blanc:"Blanc",rose:"Rosé",effervescent:"Effervescent",autre:"Autre"};
const storageKey="cave-auth-v1";
const fields=["name","rating","wine_type","vintage","country","region","price_cents","tasting_date","food_pairing","comments","saq_url","photo_path"];
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const price=n=>n==null?"":new Intl.NumberFormat("fr-CA",{style:"currency",currency:"CAD"}).format(n/100);
const dateText=d=>d?new Date(d+"T12:00:00").toLocaleDateString("fr-CA",{year:"numeric",month:"long",day:"numeric"}):"";
const fallback="./icons/icon-192.png";
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
const option=(value,label)=>{const o=make("option","",label);o.value=value;return o};
const message=e=>e?.message||String(e||"Erreur inconnue");
const check=({data,error})=>{if(error)throw error;return data};
const show=id=>{for(const k of ["login","library","detail","editor","fatal"])$(k).hidden=k!==id;window.scrollTo(0,0)};
const status=s=>$("status").textContent=s;
const network=()=>navigator.onLine;
const unsafeKey=k=>{if(typeof k!=="string")return true;if(k.startsWith("sb_publishable_"))return false;try{return JSON.parse(atob(k.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role!=="anon"}catch{return true}};
function validSaq(s){if(!s)return true;try{const u=new URL(s);return u.protocol==="https:"&&["saq.com","www.saq.com"].includes(u.hostname)&&!u.username&&!u.password}catch{return false}}
function same(a,b){return fields.every(k=>(a[k]??null)===(b[k]??null))}
let db,client,user=null,profile=null,state={rows:[],queue:[]},channel=null,refreshing=false,editId=null,editBase=null,detailId=null,photo=null,photoRemoved=false,photoBusy=false,editorUrl=null,epoch=0;
let photoUrls=new Map(),photoTasks=new Map();
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open("cave-private-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("kv");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function kv(key,value,mode="readonly"){return new Promise((resolve,reject)=>{const tx=db.transaction("kv",mode),s=tx.objectStore("kv");const r=mode==="readonly"?s.get(key):value===undefined?s.delete(key):s.put(value,key);let result; r.onsuccess=()=>result=r.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
const stateKey=()=>user?"state:"+user.id:"";
async function saveState(){if(user)await kv(stateKey(),state,"readwrite")}
async function clearUserCache(id){await new Promise((resolve,reject)=>{const tx=db.transaction("kv","readwrite"),o=tx.objectStore("kv"),r=o.openCursor();r.onsuccess=()=>{const c=r.result;if(c){if(c.key==="state:"+id||String(c.key).startsWith("photo:"+id+":"))c.delete();c.continue()}};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
function dropUrls(){for(const u of photoUrls.values())URL.revokeObjectURL(u);photoUrls.clear();photoTasks.clear()}
function combined(){const map=new Map(state.rows.map(w=>[w.id,w]));for(const op of state.queue){if(op.kind==="delete")map.delete(op.id);else map.set(op.id,{...op.data,id:op.id,_pending:true})}return [...map.values()]}
function photoKey(path){return "photo:"+user.id+":"+path}
async function imageURL(w){const path=w.photo_path;if(!path||!user)return fallback;let key=photoKey(path),token=epoch;
 if(photoUrls.has(key))return photoUrls.get(key);
 if(!photoTasks.has(key))photoTasks.set(key,(async()=>{let blob=await kv(key);if(!blob&&network()){const r=await client.storage.from("cave-photos").download(path);if(!r.error){blob=r.data;if(token===epoch)await kv(key,blob,"readwrite")}}
 if(!blob||token!==epoch)return fallback;const url=URL.createObjectURL(blob);photoUrls.set(key,url);return url})().catch(()=>fallback).finally(()=>photoTasks.delete(key)));
 return photoTasks.get(key)
}
function imageFor(w,cls){const i=make("img",cls);i.alt="";i.src=fallback;imageURL(w).then(u=>{if(i.isConnected)i.src=u});return i}
function ratingNode(n){let e=make("span","rating",ratings[n-1]||"");e.style.color=ratingColors[n-1]||"#75666a";return e}
function meta(w){return [types[w.wine_type]&&w.wine_type?types[w.wine_type]:"",w.vintage,w.country,price(w.price_cents)].filter(Boolean).join(" · ")}
const filterDefs={
 "type-filter":{all:"Tous types",plural:"types",options:[]},
 "rating-filter":{all:"Toutes notes",plural:"notes",options:[]},
 "country-filter":{all:"Tous pays",plural:"pays",options:[]}
};
const activeFilters=Object.fromEntries(Object.keys(filterDefs).map(id=>[id,new Set()]));
function matchesSelection(selected,value){return selected.size===0||selected.has(String(value??""))}
function filterMatches(w,q,selected){
 return (!q||norm([w.name,w.country,w.region,w.food_pairing,w.comments].join(" ")).includes(q))
 &&matchesSelection(selected["type-filter"],w.wine_type)
 &&matchesSelection(selected["rating-filter"],w.rating)
 &&matchesSelection(selected["country-filter"],w.country);
}
function updateFilterSummary(id){
 const root=$(id),def=filterDefs[id],selected=activeFilters[id],labels=def.options.filter(([v])=>selected.has(v)).map(([,label])=>label);
 const text=labels.length===0?def.all:labels.length===1?labels[0]:labels.length+" "+def.plural;
 const summary=root.querySelector("summary");
 summary.querySelector(".filter-summary").textContent=text;
 summary.title=labels.join(", ")||def.all;
 summary.setAttribute("aria-label",root.querySelector("strong").textContent+": "+(labels.join(", ")||def.all));
 root.classList.toggle("filter-active",selected.size>0);
 root.querySelector(".filter-clear").disabled=selected.size===0;
}
function setFilterOptions(id,options){
 const def=filterDefs[id],selected=activeFilters[id],root=$(id);
 // Keep checkbox state and keyboard focus intact during background refreshes.
 if(JSON.stringify(def.options)===JSON.stringify(options)){updateFilterSummary(id);return}
 def.options=options;
 const available=new Set(options.map(([v])=>v));
 for(const v of [...selected])if(!available.has(v))selected.delete(v);
 const body=root.querySelector(".filter-options");body.replaceChildren();
 if(!options.length)body.append(make("p","filter-empty","Aucun choix disponible"));
 for(const [value,label] of options){
  const row=make("label","filter-choice"),input=make("input");input.type="checkbox";input.value=value;input.checked=selected.has(value);
  const text=id==="rating-filter"?ratingNode(Number(value)):make("span","",label);
  input.addEventListener("change",()=>{if(input.checked)selected.add(value);else selected.delete(value);updateFilterSummary(id);render()});
  row.append(input,text);body.append(row);
 }
 updateFilterSummary(id);
}
function closeFilters(except){for(const id of Object.keys(filterDefs))if(id!==except)$(id).open=false}
function clearFilters(){for(const id of Object.keys(filterDefs)){activeFilters[id].clear();$(id).querySelectorAll("input[type=checkbox]").forEach(i=>i.checked=false);updateFilterSummary(id)}closeFilters()}
function updateResetButton(){
 $("reset-filters").disabled=!$("search").value&&Object.values(activeFilters).every(selected=>selected.size===0);
}
function resetAllFilters(){
 clearFilters();
 $("search").value="";
 render();
}
function initFilters(){
 $("reset-filters").onclick=resetAllFilters;

 for(const id of Object.keys(filterDefs)){
  const root=$(id);
  root.querySelector("summary").addEventListener("click",()=>{if(!root.open)closeFilters(id)});
  root.querySelector(".filter-clear").onclick=()=>{activeFilters[id].clear();root.querySelectorAll("input[type=checkbox]").forEach(i=>i.checked=false);updateFilterSummary(id);render()};
  root.querySelector(".filter-done").onclick=()=>{root.open=false;root.querySelector("summary").focus()};
 }
 setFilterOptions("type-filter",Object.entries(types).sort(([a],[b])=>a===""?1:b===""?-1:0));
 setFilterOptions("rating-filter",ratings.map((r,i)=>[String(i+1),r]));
 setFilterOptions("country-filter",[]);
 document.addEventListener("click",e=>{if(!e.target.closest(".multi-filter"))closeFilters()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"){const open=document.querySelector(".multi-filter[open]");if(open){open.open=false;open.querySelector("summary").focus()}}});
}
function render(){if(!user)return;const all=combined();
 const countries=[...new Set(all.map(w=>w.country||""))].sort((a,b)=>a.localeCompare(b,"fr"));
 setFilterOptions("country-filter",countries.map(c=>[c,c||"Non renseigné"]));
 const q=norm($("search").value),sort=$("sort").value;
 const list=all.filter(w=>filterMatches(w,q,activeFilters));
 updateResetButton();
 list.sort((a,b)=>sort==="name"?a.name.localeCompare(b.name,"fr"):sort==="rating"?b.rating-a.rating||a.name.localeCompare(b.name,"fr"):sort==="price"?(a.price_cents??Infinity)-(b.price_cents??Infinity)||a.name.localeCompare(b.name,"fr"):(b.tasting_date||b.created_at||"").localeCompare(a.tasting_date||a.created_at||""));
 $("count").textContent=list.length===all.length?all.length+" "+(all.length===1?"vin enregistré":"vins enregistrés"):list.length+" / "+all.length+" vins";
 $("cards").replaceChildren();for(const w of list){const b=make("button","wine-card"),body=make("div");body.append(make("h3","",w.name),make("p","",meta(w)),ratingNode(w.rating));if(w.food_pairing)body.append(make("p","",w.food_pairing));if(w._pending)body.append(make("p","","En attente de synchronisation"));b.append(imageFor(w,"thumb"),body,make("span","chevron","›"));b.addEventListener("click",()=>openDetail(w.id));$("cards").append(b)}
 $("empty").hidden=!!list.length;$("empty").querySelector("h3").textContent=all.length?"Aucun résultat":"Notre cave est encore vide";$("empty").querySelector("p").textContent=all.length?"Essaie une autre recherche ou un autre filtre.":"Ajoute votre première bouteille.";
 const p=$("pending");p.hidden=!state.queue.length;p.replaceChildren();
 if(state.queue.length){p.append(make("div","",state.queue.length+" modification(s) à synchroniser."));for(const op of state.queue.filter(o=>o.error)){const row=make("div");row.append(make("p","",(op.data?.name||op.label||"Fiche")+": "+op.error));const retry=make("button","secondary","Réessayer");retry.onclick=()=>{op.error="";saveState().then(refresh)};const discard=make("button","danger","Abandonner");discard.onclick=async()=>{if(refreshing||!confirm("Abandonner cette modification locale ? La version du serveur sera conservée."))return;state.queue=state.queue.filter(x=>x!==op);await saveState();render();refresh()};row.append(retry,discard);p.append(row)}}
}
function openDetail(id){const w=combined().find(x=>x.id===id);if(!w){goLibrary();return}detailId=id;const root=$("detail-body");root.replaceChildren();const head=make("div","detail-head");head.append(imageFor(w,"details-photo"),make("h2","",w.name),make("p","",meta(w)),ratingNode(w.rating));root.append(head);const dl=make("dl","detail-data");
 const entries=[["Région",w.region],["Date de dégustation",dateText(w.tasting_date)],["Plat accompagné",w.food_pairing],["Commentaires",w.comments]];
 for(const [k,v] of entries){const d=make("div");d.append(make("dt","",k),make("dd","",v||"Non renseigné"));dl.append(d)}
 if(w.saq_url&&validSaq(w.saq_url)){const d=make("div"),dd=make("dd"),a=make("a","","Ouvrir la fiche SAQ ↗");a.href=w.saq_url;a.target="_blank";a.rel="noopener noreferrer";dd.append(a);d.append(make("dt","","SAQ"),dd);dl.append(d)}root.append(dl);
 const actions=make("div","action-row"),edit=make("button","primary","Modifier"),del=make("button","danger","Supprimer");edit.disabled=del.disabled=!!w._pending;edit.onclick=()=>openEditor(w);del.onclick=()=>removeWine(w);actions.append(edit,del);root.append(actions);if(w._pending)root.append(make("p","","Modification locale en attente. Attends sa synchronisation avant de modifier cette fiche de nouveau."));show("detail")}
function goLibrary(){detailId=null;show("library");render()}
const form=$("wine-form");
function resetEditorPhoto(){if(editorUrl)URL.revokeObjectURL(editorUrl);editorUrl=null;photo=null;photoRemoved=false;photoBusy=false;$("camera").value=$("gallery").value="";$("photo-status").textContent=""}
function preview(src){$("photo-preview").hidden=!src;$("photo-placeholder").hidden=!!src;$("remove-photo").hidden=!src;if(src)$("photo-preview").src=src;else $("photo-preview").removeAttribute("src")}
function openEditor(w){editId=w?.id||null;editBase=w?{...w}:null;resetEditorPhoto();form.reset();$("editor-title").textContent=w?"Modifier le vin":"Ajouter un vin";$("form-status").textContent="";$("duplicate").hidden=true;
 for(const key of ["name","wine_type","vintage","country","region","tasting_date","food_pairing","comments","saq_url"])form.elements[key].value=w?.[key]??(key==="tasting_date"?today():"");
 form.elements.price.value=w?.price_cents!=null?(w.price_cents/100).toFixed(2).replace(".",","):"";
 if(w?.rating)form.elements.rating.value=String(w.rating);
 preview(null);if(w?.photo_path)imageURL(w).then(u=>{if(!$("editor").hidden&&editId===w.id&&!photo&&!photoRemoved)preview(u===fallback?null:u)});show("editor")
}
function duplicateFor(name){const n=norm(name);return n&&combined().find(w=>w.id!==editId&&(norm(w.name)===n||norm(w.name).split(" ").sort().join(" ")===n.split(" ").sort().join(" ")))}
form.elements.name.addEventListener("input",()=>{const d=duplicateFor(form.elements.name.value);$("duplicate").hidden=!d;if(d)$("duplicate").textContent="Ce vin semble déjà enregistré : "+d.name+". Modifie sa fiche plutôt que d'en créer une nouvelle."});
async function compress(file){if(file.size>35*1024*1024)throw Error("Photo trop volumineuse (35 Mo maximum).");const src=URL.createObjectURL(file),img=new Image();try{await new Promise((r,j)=>{img.onload=r;img.onerror=()=>j(Error("Format illisible. Essaie une photo JPEG ou PNG."));img.src=src});let size=1000;for(let attempt=0;attempt<7;attempt++){const scale=Math.min(1,size/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.77));if(blob&&blob.size<=220000)return blob;size=Math.round(size*.78)}throw Error("Impossible de compresser la photo.")}finally{URL.revokeObjectURL(src)}}
for(const id of ["camera","gallery"])$(id).onchange=async e=>{const file=e.target.files[0];if(!file||photoBusy)return;photoBusy=true;$("save").disabled=true;$("photo-status").textContent="Compression…";try{photo=await compress(file);photoRemoved=false;if(editorUrl)URL.revokeObjectURL(editorUrl);editorUrl=URL.createObjectURL(photo);preview(editorUrl);$("photo-status").textContent="Photo compressée : "+Math.round(photo.size/1024)+" Ko"}catch(e){$("photo-status").textContent=message(e)}finally{photoBusy=false;$("save").disabled=false;e.target.value=""}};
$("remove-photo").onclick=()=>{if(photoBusy)return;photo=null;photoRemoved=true;preview(null);$("photo-status").textContent=""};
form.onsubmit=async e=>{e.preventDefault();if(!user||photoBusy)return;const f=new FormData(form),old=editBase;if(editId&&!state.rows.some(w=>w.id===editId)){$("form-status").textContent="Cette fiche a été supprimée. Retourne à la bibliothèque.";return}
 const name=String(f.get("name")).trim();if(!name||duplicateFor(name)){$("form-status").textContent="Nom manquant ou vin déjà présent.";return}
 const p=String(f.get("price")).trim().replace(",",".");if(p&&!/^\d{1,7}(\.\d{1,2})?$/.test(p)){$("form-status").textContent="Prix invalide : utilise un montant comme 16,95.";return}
 const url=String(f.get("saq_url")).trim();if(!validSaq(url)){$("form-status").textContent="Utilise un lien HTTPS de saq.com.";return}
 const rating=Number(f.get("rating"));if(!ratings[rating-1]){$("form-status").textContent="Choisis une appréciation.";return}
 const id=editId||crypto.randomUUID(),path=photo?id+"/"+crypto.randomUUID()+".jpg":photoRemoved?null:old?.photo_path||null;
 const data={name,rating,wine_type:f.get("wine_type"),vintage:f.get("vintage")?Number(f.get("vintage")):null,country:f.get("country").trim(),region:f.get("region").trim(),price_cents:p?Math.round(Number(p)*100):null,tasting_date:f.get("tasting_date")||null,food_pairing:f.get("food_pairing").trim(),comments:f.get("comments").trim(),saq_url:url,photo_path:path};
 const op={id,kind:old?"update":"insert",base:old?.updated_at||null,oldPath:old?.photo_path||null,newPhoto:!!photo,data};
 $("save").disabled=true;try{if(photo)await kv(photoKey(path),photo,"readwrite");state.queue.push(op);try{await saveState()}catch(e){state.queue.pop();throw e}resetEditorPhoto();goLibrary();refresh()}catch(e){$("form-status").textContent="Enregistrement local impossible : "+message(e)}finally{$("save").disabled=false}};
async function removeWine(w){if(!confirm("Supprimer définitivement « "+w.name+" » ?"))return;if(state.queue.some(o=>o.id===w.id))return;const op={id:w.id,kind:"delete",base:w.updated_at,oldPath:w.photo_path,label:w.name};state.queue.push(op);try{await saveState();goLibrary();refresh()}catch(e){state.queue=state.queue.filter(o=>o!==op);alert("Suppression locale impossible : "+message(e))}}
async function authorize(uid){return check(await client.from("cave_allowed_users").select("user_id,display_name").eq("user_id",uid).maybeSingle())}
async function loadRows(){const result=[];for(let offset=0;;offset+=500){const batch=check(await client.from("cave_wines").select("*").order("id").range(offset,offset+499));result.push(...batch);if(batch.length<500)return result}}
async function flush(op){
 const current=check(await client.from("cave_wines").select("*").eq("id",op.id).maybeSingle());
 if(op.kind==="delete"&&!current)return;
 if(op.kind!=="delete"&&current&&same(current,op.data))return;
 if(op.kind==="insert"&&current)throw Error("Identifiant déjà utilisé.");
 if(op.kind!=="insert"&&(!current||current.updated_at!==op.base))throw Error("Cette fiche a changé sur un autre appareil. Abandonne la modification locale, puis recommence à partir de la version actuelle.");
 if(op.newPhoto){const blob=await kv(photoKey(op.data.photo_path));if(!blob)throw Error("Photo locale introuvable.");check(await client.storage.from("cave-photos").upload(op.data.photo_path,blob,{upsert:true,contentType:"image/jpeg"}))}
 if(op.kind==="insert"){check(await client.from("cave_wines").insert({id:op.id,...op.data}).select("id").single())}
 else if(op.kind==="update"){const r=check(await client.from("cave_wines").update(op.data).eq("id",op.id).eq("updated_at",op.base).select("id"));if(!r.length)throw Error("Conflit : actualise la fiche avant de la modifier.")}
 else{const r=check(await client.from("cave_wines").delete().eq("id",op.id).eq("updated_at",op.base).select("id"));if(!r.length)throw Error("Conflit : actualise la fiche avant de la supprimer.")}
}
async function cleanup(op){if(op.oldPath&&op.oldPath!==op.data?.photo_path){try{await client.storage.from("cave-photos").remove([op.oldPath]);await kv(photoKey(op.oldPath),undefined,"readwrite")}catch{/* nettoyage non bloquant */}}}
async function refresh(){if(!user||refreshing)return;if(!network()){status("Hors connexion · données locales");render();return}refreshing=true;const token=epoch;status("Synchronisation…");try{
 const session=check(await client.auth.getSession()).session;if(!session||session.user.id!==user.id){await lock("Session expirée. Reconnecte-toi.",false);return}
 const allowed=await authorize(user.id);if(token!==epoch)return;if(!allowed){await lock("Compte non autorisé à accéder à Cave.",true);await client.auth.signOut({scope:"local"});localStorage.removeItem(storageKey);return}
 profile=allowed;state.profile=allowed;state.authorizedAt=Date.now();
 // Charger les données avant les opérations ; garder la file intacte en cas d'échec réseau.
 state.rows=await loadRows();await saveState();
 for(const op of [...state.queue]){if(token!==epoch)return;if(op.error)continue;try{await flush(op);await cleanup(op);
 // Charger à nouveau avant de retirer la modification optimiste.
 state.rows=await loadRows();state.queue=state.queue.filter(x=>x!==op);await saveState()
 }catch(e){if(!network()||/fetch|network|timeout|failed to|502|503/i.test(message(e)))throw e;op.error=e.code==="23505"?"Ce vin existe déjà. Abandonne cet ajout et modifie la fiche existante.":message(e);await saveState()}}
 if(token!==epoch)return;state.rows=await loadRows();await saveState();status(state.queue.length?"Synchronisation incomplète · voir les modifications":"À jour · "+new Date().toLocaleTimeString("fr-CA",{hour:"2-digit",minute:"2-digit"}));render();
 if(!$("detail").hidden&&detailId)openDetail(detailId);
 }catch(e){if(token===epoch){status("Synchronisation indisponible · données locales");render()}}finally{refreshing=false}}
function subscribe(){if(channel)client.removeChannel(channel);channel=client.channel("cave-wines-v1-"+user.id).on("postgres_changes",{event:"*",schema:"public",table:"cave_wines"},()=>refresh()).subscribe(s=>{if(s==="SUBSCRIBED")refresh()})}
async function enter(session,allowed){epoch++;user=session.user;state=(await kv(stateKey()))||{rows:[],queue:[]};profile=allowed||state.profile;if(!profile||profile.user_id!==user.id){await lock("Compte non autorisé.",true);return}
 if(allowed){state.profile=allowed;state.authorizedAt=Date.now();await saveState()}
 $("greeting").textContent="Bonjour "+profile.display_name;$("logout").hidden=false;goLibrary();if(network()){subscribe();refresh()}else status("Hors connexion · données locales")}
async function lock(msg,purge){const id=user?.id;epoch++;if(channel){client.removeChannel(channel);channel=null}dropUrls();user=null;profile=null;state={rows:[],queue:[]};clearFilters();setFilterOptions("country-filter",[]);$("search").value="";$("sort").value="recent";$("cards").replaceChildren();$("detail-body").replaceChildren();form.reset();resetEditorPhoto();$("logout").hidden=true;show("login");$("login-status").textContent=msg||"";if(purge&&id)await clearUserCache(id)}
$("logout").onclick=async()=>{if(refreshing){alert("Attends la fin de la synchronisation avant de te déconnecter.");return}if(state.queue.length&&!confirm("Des modifications ne sont pas synchronisées. Te déconnecter les effacera de cet appareil. Continuer ?"))return;const id=user?.id;try{await lock("",true);if(network())await client.auth.signOut({scope:"local"})}catch(e){alert("Déconnexion locale : "+message(e))}finally{localStorage.removeItem(storageKey);if(id)try{await clearUserCache(id)}catch{}location.reload()}};
$("login-form").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector("button");b.disabled=true;$("login-status").textContent="Connexion…";try{const r=check(await client.auth.signInWithPassword({email:f.elements.email.value.trim(),password:f.elements.password.value}));f.elements.password.value="";const allowed=await authorize(r.user.id);if(!allowed){await client.auth.signOut({scope:"local"});throw Error("Ce compte n'est pas autorisé à utiliser Cave.")}await enter(r.session,allowed);$("login-status").textContent=""}catch(e){$("login-status").textContent=message(e)}finally{b.disabled=false}};
async function init(){
 const config=window.CAVE_CONFIG||{};let valid=false;try{const u=new URL(config.url);valid=u.protocol==="https:"&&/^[a-z0-9]+\.supabase\.co$/.test(u.hostname)&&!unsafeKey(config.key)}catch{}
 if(!valid){$("fatal-text").textContent="Complète config.js avec l’URL et la clé publique du projet Cuisine (publishable ou anon). N’utilise jamais la clé secrète.";show("fatal");return}
 if(!window.supabase){$("fatal-text").textContent="Le module de connexion n’a pas pu être chargé. Réessaie avec Internet.";show("fatal");return}
 try{db=await openDB();client=window.supabase.createClient(config.url,config.key,{auth:{storageKey,autoRefreshToken:true,persistSession:true,detectSessionInUrl:false}});
 if(!network()){let session;try{session=JSON.parse(localStorage.getItem(storageKey)||"null")}catch{}if(session?.user?.id){const cached=await kv("state:"+session.user.id);if(cached?.profile?.user_id===session.user.id){await enter(session,null);return}}show("login");$("login-status").textContent="Une première connexion Internet est nécessaire.";return}
 const session=check(await client.auth.getSession()).session;if(session){const allowed=await authorize(session.user.id);if(allowed){await enter(session,allowed);return}await client.auth.signOut({scope:"local"});$("login-status").textContent="Compte non autorisé."}show("login");
 }catch(e){show("login");$("login-status").textContent="Connexion indisponible : "+message(e)}
}
initFilters();form.elements.wine_type.append(...Object.entries(types).map(([k,v])=>option(k,v)));

ratings.forEach((r,i)=>{const l=make("label","rating-option"),input=make("input");input.type="radio";input.name="rating";input.value=String(i+1);input.required=true;l.append(input,ratingNode(i+1));$("rating-options").append(l)});
for(const id of ["search","sort"])$(id).addEventListener(id==="search"?"input":"change",render);
$("add").onclick=()=>openEditor(null);$("refresh").onclick=refresh;document.querySelector("[data-back]").onclick=goLibrary;$("cancel-edit").onclick=()=>{if(photoBusy)return;if(confirm("Quitter sans enregistrer les modifications ?")){resetEditorPhoto();goLibrary()}};
window.addEventListener("online",()=>{if(user){subscribe();refresh()}});window.addEventListener("offline",()=>{if(user)status("Hors connexion · données locales")});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&user)refresh()});setInterval(()=>{if(user&&!document.hidden)refresh()},45000);
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
init();
