/** The OBS dock and the post card shown on air. Plain pages, local only. */
import { BRAND_COLORS } from '@shipshitshow/ui/brand';

import { MAX_POST_LENGTH } from './selection';

const BASE = `*{box-sizing:border-box;margin:0}body{font:15px/1.45 -apple-system,system-ui,sans-serif;color:${BRAND_COLORS.white}}`;

export const DOCK_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Live clips</title>
<style>${BASE}
body{background:${BRAND_COLORS.surface_elevated};padding:12px;display:grid;gap:10px}
video{width:100%;aspect-ratio:16/9;background:${BRAND_COLORS.ink};border-radius:6px}
textarea{width:100%;min-height:124px;resize:vertical;background:${BRAND_COLORS.surface_card};color:inherit;border:1px solid ${BRAND_COLORS.surface_border};border-radius:6px;padding:8px;font:inherit}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.row button{flex:1}
button{font:600 14px/1 inherit;font-family:inherit;min-height:40px;padding:0 12px;border:1px solid ${BRAND_COLORS.surface_border};border-radius:6px;background:${BRAND_COLORS.surface_card};color:inherit;cursor:pointer}
button:disabled{opacity:.4;cursor:default}#post{background:${BRAND_COLORS.accent_red};border-color:${BRAND_COLORS.accent_red};color:${BRAND_COLORS.ink}}
:focus-visible{outline:2px solid ${BRAND_COLORS.white};outline-offset:2px}
#count{margin-left:auto;font-variant-numeric:tabular-nums;color:${BRAND_COLORS.text_muted}}#count.over{color:${BRAND_COLORS.accent_red}}
small{color:${BRAND_COLORS.text_muted}}a{color:${BRAND_COLORS.white}}[hidden]{display:none!important}
</style>
<div class="row"><small id="obs"></small><button id="buffer" style="flex:0 0 auto;margin-left:auto"></button></div>
<div class="row"><button id="save">Clip that</button></div>
<p id="status" role="status"></p>
<section id="clip" hidden style="display:grid;gap:10px">
<video id="video" controls muted playsinline></video>
<small id="reason"></small>
<textarea id="text" aria-label="Post text"></textarea>
<div class="row"><small id="note"></small><span id="count"></span></div>
<div class="row"><button id="replay">Show on air</button><button id="post">Post</button><button id="skip">Skip</button></div>
</section>
<script>
const token=new URLSearchParams(location.search).get('t');
const $=(id)=>document.getElementById(id);
let state={},shown='',dirty=false,timer=0,error='';
async function call(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',headers:{'x-live-clip-token':token,'content-type':'application/json'},body:body&&JSON.stringify(body)});
  const data=await r.json(); if(!r.ok) throw new Error(data.error); return data;
}
async function act(name,extra){
  try{ error=''; if(dirty) await save(); await call('/act/'+name,{id:shown,...extra}); }catch(e){ error=e.message; }
  await refresh();
}
async function save(){ clearTimeout(timer); const text=$('text').value; await call('/act/text',{id:shown,text}); if($('text').value===text) dirty=false; }
function count(){ const n=[...$('text').value.trim()].length; $('count').textContent=n+' / ${MAX_POST_LENGTH}'; $('count').className=n>${MAX_POST_LENGTH}?'over':''; }
function draw(){
  const c=state.clip;
  $('obs').textContent=!state.obs?'OBS is not connected':state.buffer?'Ready to clip':'Clipping is off';
  $('buffer').textContent=state.buffer?'Turn off':'Turn on'; $('buffer').hidden=!state.obs; $('save').disabled=!state.obs||!state.buffer;
  $('status').textContent=error||(state.step?state.step+'…':'')||state.message||(c?'':'Press Clip that after something good.');
  $('clip').hidden=!c; if(!c){ shown=''; $('video').removeAttribute('src'); return; }
  if(shown!==c.id){ shown=c.id; dirty=false; $('video').src='/video/'+c.id+'?t='+token; }
  if(!dirty&&$('text').value!==c.post) $('text').value=c.post;
  $('text').readOnly=!['ready','failed'].includes(c.phase);
  $('reason').textContent=c.reason; count();
  $('note').textContent=c.note||(c.phase==='posted'?'Posted.':c.phase==='posting'?'Posting…':state.postingProblem||(c.reviewed?'':'Play the clip before posting.'));
  $('replay').textContent=state.onAir?'Back to the show':'Show on air';
  $('post').textContent=c.phase==='posted'?'Posted':c.phase==='posting'?'Posting…':'Post';
  $('post').disabled=!c.reviewed||!['ready','failed'].includes(c.phase)||!!state.postingProblem;
  $('skip').disabled=c.phase==='posting';
}
async function refresh(){ try{ state=await call('/state'); }catch{ state={...state,obs:false}; error='The clip service is not running.'; draw(); error=''; return; } draw(); }
$('text').oninput=()=>{ dirty=true; count(); clearTimeout(timer); timer=setTimeout(()=>save().catch((e)=>{error=e.message;draw();}),400); };
$('video').onended=()=>act('reviewed');
$('save').onclick=()=>act('clip');
for(const name of ['replay','post','skip','buffer']) $(name).onclick=()=>act(name);
refresh(); setInterval(refresh,1000);
</script></html>`;

export const CARD_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Post</title>
<style>${BASE}
body{width:1920px;height:972px;overflow:hidden;background:transparent}
article{position:absolute;left:1392px;top:108px;width:504px;max-height:756px;overflow:hidden;background:${BRAND_COLORS.surface_elevated};border-left:6px solid ${BRAND_COLORS.accent_red};padding:32px;display:grid;gap:24px}
p{font-size:32px;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere}p.long{font-size:26px}
b{font-size:26px}span{font-size:24px;color:${BRAND_COLORS.text_secondary}}[hidden]{display:none}
</style><article hidden><b id="handle"></b><p id="text"></p><span id="phase"></span></article>
<script>
const token=new URLSearchParams(location.search).get('t');
const $=(id)=>document.getElementById(id);
async function refresh(){
  try{
    const s=await (await fetch('/state',{headers:{'x-live-clip-token':token}})).json(); const c=s.clip;
    document.querySelector('article').hidden=!c; if(!c) return;
    $('handle').textContent=s.handle||'On X'; $('text').textContent=c.post; $('text').className=c.post.length>170?'long':'';
    $('phase').textContent={ready:'Post it?',posting:'Posting…',posted:'Posted on X'}[c.phase]||'';
  }catch{ document.querySelector('article').hidden=true; }
}
refresh(); setInterval(refresh,500);
</script></html>`;
