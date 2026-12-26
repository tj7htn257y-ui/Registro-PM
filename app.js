'use strict';

const VERSION='1.41';
const APP_URL='https://tj7htn257y-ui.github.io/Registro-PM/';
const LOCAL_KEY='registro-pm-v1-atividades';
const SESSION_KEY='registro-pm-v1-sessao';
const LOCAL_MODE_KEY='registro-pm-v1-modo-local-temporario';
const DISPLAY_NAME_KEY_PREFIX='registro-pm-v1-nome-conta-';
const CONFIG=window.REGISTRO_PM_SUPABASE||{};
const SUPABASE_URL=String(CONFIG.url||'').replace(/\/+$/,'');
const SUPABASE_ANON_KEY=String(CONFIG.anonKey||'');
const CONFIGURED=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL)
  && SUPABASE_ANON_KEY.length>30
  && SUPABASE_URL!=='SUPABASE_URL'
  && SUPABASE_ANON_KEY!=='SUPABASE_ANON_KEY';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0,v=c==='x'?r:(r&0x3|0x8);return v.toString(16)});
const isUuid=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(s||''));

// Nome correto do serviço: DEJEM. Registros antigos são exibidos já
// corrigidos, sem apagar nem descartar nenhum dado salvo.
const LEGACY_SERVICE_NAME='DGE'+'M';
function normalizeServiceName(value){
  if(typeof value==='string')return value.split(LEGACY_SERVICE_NAME).join('DEJEM');
  if(Array.isArray(value))return value.map(normalizeServiceName);
  if(value&&typeof value==='object'){
    const out={};
    for(const [k,v] of Object.entries(value))out[k]=normalizeServiceName(v);
    return out;
  }
  return value;
}
function normalizeRecords(list){return Array.isArray(list)?list.map(normalizeServiceName):[]}

let session=loadJson(SESSION_KEY,null);
let localMode=!CONFIGURED&&localStorage.getItem(LOCAL_MODE_KEY)==='1';
let syncing=false;
let draftOccurrences=[];
let editingOccurrenceId='';
let occurrenceActivityId='';
let draftServiceBase={};
let draftActivityBase={};
let selectedServiceType='Serviço ordinário';
let selectedVehicleMode='Viatura';
let draftInspectionBase={};

function loadJson(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v??fallback}catch{return fallback}}
function saveJson(key,value){localStorage.setItem(key,JSON.stringify(value))}
function userId(){return session?.user?.id||''}
function accountKey(){return `registro-pm-v1-atividades-conta-${userId()}`}
function queueKey(){return `registro-pm-v1-fila-conta-${userId()}`}
function currentKey(){return session&&!localMode?accountKey():LOCAL_KEY}
function load(){return normalizeRecords(loadJson(currentKey(),[]))}
function loadLocal(){return normalizeRecords(loadJson(LOCAL_KEY,[]))}
function saveAll(a){saveJson(currentKey(),normalizeRecords(a));updateAccountUi()}
function loadQueue(){if(!session)return[];const q=loadJson(queueKey(),[]);return Array.isArray(q)?q.map(normalizeServiceName):[]}
function saveQueue(q){if(session)saveJson(queueKey(),Array.isArray(q)?q.map(normalizeServiceName):q);updateAccountUi()}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.add('hidden'),3200)}
function fmtDate(d){if(!d)return'';const p=String(d).split('-');return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:d}
function closingText(o){return o?.closing||[o?.closingTime,o?.closingNote].filter(Boolean).join(' — ')}
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function setSyncStatus(msg){$('sync-status').textContent=msg||'';$('account-status').textContent=msg||''}
function authMessage(msg,type=''){
  const box=$('auth-message');box.textContent=msg||'';box.className=`authmsg ${type}`.trim();box.classList.toggle('hidden',!msg);
}

// Saudação no topo: usa o nome do perfil da conta Supabase
// (user_metadata name/full_name/display_name) quando existir. Se não
// existir, a pessoa informa o nome uma única vez e ele fica salvo
// neste aparelho, vinculado ao uid/e-mail da conta — outra conta no
// mesmo aparelho não vê esse nome, e sem login nada é mostrado.
let profileNameCheckedFor='';
function cleanDisplayName(value){
  return String(value||'').replace(/\s+/g,' ').trim().slice(0,80);
}
function profileNameFromUser(user){
  const meta=user?.user_metadata||user?.raw_user_meta_data||{};
  return cleanDisplayName(meta.name||meta.full_name||meta.display_name||'');
}
function displayNameKeyFor(uid,email){
  const id=String(uid||'').trim()||String(email||'').trim().toLowerCase();
  return id?DISPLAY_NAME_KEY_PREFIX+id:'';
}
function localDisplayName(){
  if(!session||localMode)return '';
  const key=displayNameKeyFor(userId(),session.user?.email);
  if(!key)return '';
  const saved=loadJson(key,null);
  if(!saved||typeof saved!=='object')return '';
  // Só vale para a mesma conta: uid e e-mail precisam bater.
  if(String(saved.uid||'')!==String(userId()||''))return '';
  if(String(saved.email||'').toLowerCase()!==String(session.user?.email||'').toLowerCase())return '';
  return cleanDisplayName(saved.name);
}
function currentDisplayName(){
  if(!session||localMode)return '';
  return profileNameFromUser(session.user)||localDisplayName();
}
function updateWelcome(){
  const box=$('welcome-name'),form=$('welcome-name-form'),input=$('welcome-name-input');
  if(!box||!form)return;
  if(!session||localMode){
    box.textContent='';box.classList.add('hidden');
    form.classList.add('hidden');if(input)input.value='';
    return;
  }
  const name=currentDisplayName();
  if(name){
    box.textContent=`Bem-vindo, ${name}`;
    box.classList.remove('hidden');
    form.classList.add('hidden');if(input)input.value='';
  }else{
    box.textContent='';box.classList.add('hidden');
    form.classList.remove('hidden');
  }
}
// Sessões salvas antes da v1.40 não guardavam o user_metadata: busca o
// perfil uma vez ao abrir já logado, para usar o nome da conta se houver.
async function fetchProfileName(){
  if(!CONFIGURED||!session||localMode)return;
  const uid=userId();
  if(!uid||profileNameCheckedFor===uid)return;
  profileNameCheckedFor=uid;
  try{
    let user;
    try{
      user=await api('/auth/v1/user',{method:'GET'});
    }catch(err){
      if(err?.status!==401&&err?.status!==403)throw err;
      await refreshSessionIfNeeded(true);
      if(userId()!==uid)return;
      user=await api('/auth/v1/user',{method:'GET'});
    }
    if(!session||userId()!==uid||user?.id!==uid)return;
    const meta=user.user_metadata||{};
    session.user={...session.user,email:user.email||session.user.email||'',
      user_metadata:{name:meta.name||'',full_name:meta.full_name||'',display_name:meta.display_name||''}};
    saveJson(SESSION_KEY,session);
    updateWelcome();
  }catch{
    // Sem o perfil agora, vale o nome salvo neste aparelho (se houver)
    // ou o campo para informar o nome uma vez.
    profileNameCheckedFor='';
  }
}
function updateHeader(){
  updateWelcome();
  $('header-sub').textContent=localMode
    ?`Registro pessoal de serviço · v${VERSION} · modo local temporário, sem sincronização`
    :session
      ?`Registro pessoal de serviço · v${VERSION} · conta conectada`
      :`Registro pessoal de serviço · v${VERSION} · entre na sua conta`;
}
function updateAccountUi(){
  updateHeader();
  const pending=loadQueue().length;
  const localCount=loadLocal().length;
  if(localMode){
    $('home-notice').textContent='Modo local temporário: configuração do Supabase pendente e sem sincronização. Os registros ficam somente neste aparelho. Não é aplicativo oficial da Polícia Militar.';
    $('account-notice').textContent='Modo local temporário, sem login e sem sincronização. Quando o Supabase for configurado, você poderá entrar na conta e enviar estes registros para ela.';
    $('sync-now').classList.add('hidden');
    $('migrate-local').classList.add('hidden');
    $('logout').textContent='Sair do modo local temporário';
    if(!syncing)setSyncStatus('Sem sincronização neste modo.');
  }else if(session){
    $('home-notice').textContent='Aplicativo pessoal de registro. Os registros sincronizam somente com a sua conta. Não é aplicativo oficial da Polícia Militar. Os dados inseridos aqui são de responsabilidade dos usuários, não devendo ser disponibilizados.';
    $('account-notice').textContent=`Conta conectada: ${session.user?.email||'usuário'}. Registros de pessoas abordadas ficam somente nesta conta.`;
    $('sync-now').classList.remove('hidden');
    $('migrate-local').classList.toggle('hidden',localCount===0);
    $('migrate-local').textContent=`Enviar registros deste aparelho para minha conta (${localCount})`;
    $('logout').textContent='Sair da conta';
    const status=$('sync-status').textContent||'';
    if(!syncing&&pending&&!status.startsWith('Falha na sincronização'))setSyncStatus(`${pending} alteração(ões) aguardando sincronização.`);
  }else{
    $('account-notice').textContent='Conta não conectada.';
    $('sync-now').classList.add('hidden');
    $('migrate-local').classList.add('hidden');
    $('logout').textContent='Sair da conta';
  }
}

// Localização somente quando o usuário toca no botão. Nada é pedido nem
// guardado em segundo plano; o campo continua editável manualmente.
function formatReverseAddress(data){
  const a=data?.address||{};
  const street=[a.road||a.pedestrian||a.path||a.cycleway,a.house_number].filter(Boolean).join(', ');
  const district=a.suburb||a.neighbourhood||a.quarter||a.city_district||'';
  const city=a.city||a.town||a.village||a.municipality||a.county||'';
  const parts=[street,district,city,a.state].filter(Boolean);
  return {text:parts.length?parts.join(' - '):String(data?.display_name||'').trim(),city};
}
async function reverseGeocode(lat,lon){
  const url=`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1&accept-language=pt-BR`;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});
    if(!response.ok)throw new Error('reverse-failed');
    return formatReverseAddress(await response.json());
  }finally{clearTimeout(timer)}
}
function useMyLocation({inputId,buttonId,statusId,cityInputId=''}){
  const input=$(inputId),button=$(buttonId),status=$(statusId);
  if(!input||!button)return;
  const setStatus=msg=>{if(status)status.textContent=msg||''};
  if(!window.isSecureContext||!navigator.geolocation){
    const msg='Localização não disponível neste navegador. Preencha o endereço manualmente.';
    setStatus(msg);toast(msg);return;
  }
  const original=button.textContent;
  button.disabled=true;button.textContent='Buscando localização...';
  setStatus('Pedindo permissão e buscando sua localização...');
  navigator.geolocation.getCurrentPosition(async position=>{
    const lat=position.coords.latitude,lon=position.coords.longitude;
    const coords=`${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    setStatus('Localização encontrada. Buscando o endereço...');
    try{
      const result=await reverseGeocode(lat,lon);
      if(result.text){
        input.value=result.text;
        if(cityInputId&&result.city&&!$(cityInputId).value.trim())$(cityInputId).value=result.city;
        setStatus('Endereço preenchido pela localização. Confira e ajuste se precisar.');
        toast('Endereço preenchido pela localização.');
      }else{
        input.value=coords;
        setStatus('Não achei o nome da rua; preenchi com as coordenadas. Você pode editar.');
        toast('Preenchi com as coordenadas da localização.');
      }
    }catch{
      input.value=coords;
      setStatus('Não consegui buscar o nome da rua agora; preenchi com as coordenadas. Você pode editar.');
      toast('Preenchi com as coordenadas da localização.');
    }finally{
      button.disabled=false;button.textContent=original;input.focus();
    }
  },error=>{
    button.disabled=false;button.textContent=original;
    const msg=error?.code===1
      ?'Permissão de localização negada. Libere a localização para este site nos ajustes do iPhone ou preencha manualmente.'
      :error?.code===3
        ?'A localização demorou demais. Tente de novo ou preencha manualmente.'
        :'Não consegui pegar sua localização agora. Tente de novo ou preencha manualmente.';
    setStatus(msg);toast(msg);
  },{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
}

function show(view){
  const allowed=localMode||session;
  if(!allowed)view='auth';
  ['auth','home','service','inspection','history','form','occurrence','backup','delete-account'].forEach(v=>$('view-'+v).classList.toggle('hidden',v!==view));
  $('main-nav').classList.toggle('hidden',!allowed);$('btn-sair').classList.toggle('hidden',!allowed);
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  if(view==='home')renderRecent();
  if(view==='history')renderHistory();
  if(view==='service')renderServices();
  if(view==='inspection')renderInspections();
  updateAccountUi();
  window.scrollTo(0,0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.view));

async function api(path,options={},useSession=true){
  if(!CONFIGURED)throw new Error('Configuração do Supabase pendente.');
  // Chave publishable nova (sb_publishable_) não é JWT: vai só no header
  // apikey. Authorization Bearer somente com o access_token da sessão.
  const headers={
    apikey:SUPABASE_ANON_KEY,
    ...(options.headers||{})
  };
  if(useSession&&session?.access_token)headers.Authorization=`Bearer ${session.access_token}`;
  if(options.body!==undefined)headers['Content-Type']='application/json';
  let response;
  try{
    response=await fetch(`${SUPABASE_URL}${path}`,{...options,headers});
  }catch{
    throw new Error('Sem conexão com o Supabase. Verifique a internet e tente de novo.');
  }
  const text=await response.text();
  let data=null;
  if(text){try{data=JSON.parse(text)}catch{data=text}}
  if(!response.ok){
    const raw=typeof data==='object'?(data.msg||data.message||data.error_description||data.error||data.details):data;
    const err=new Error(translateAuthError(raw,response.status));
    err.status=response.status;err.raw=raw;
    throw err;
  }
  return data;
}
function translateAuthError(raw,status){
  const msg=String(raw||'').toLowerCase();
  if(msg.includes('invalid login credentials'))return 'E-mail ou senha incorretos. Se acabou de criar a conta, confirme o cadastro pelo e-mail antes de entrar.';
  if(msg.includes('email not confirmed'))return 'Sua conta ainda não foi confirmada. Abra o e-mail de confirmação e depois toque em Entrar na minha conta.';
  if(msg.includes('user already registered')||msg.includes('already registered')||msg.includes('already exists'))return 'Este e-mail já tem conta. Toque em Entrar na minha conta com sua senha.';
  if(msg.includes('password')&&(msg.includes('weak')||msg.includes('short')||msg.includes('least')))return 'Senha muito fraca ou curta. Use uma senha mais forte.';
  if(msg.includes('invalid email')||msg.includes('unable to validate email'))return 'E-mail inválido. Confira o endereço digitado.';
  if(status===429||msg.includes('rate limit')||msg.includes('too many'))return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  if(msg.includes('permission denied for table'))return `Permissão faltando na tabela do Supabase (${status}: ${String(raw).slice(0,120)}). Não é a senha: rode o SQL de permissão no projeto ds-fashion e toque em Sincronizar na nuvem.`;
  if(status===401||status===403)return `Sessão expirada ou sem permissão (${status}${raw?`: ${String(raw).slice(0,120)}`:''}). Tentando renovar a sessão; se continuar, saia e entre novamente.`;
  return raw?`Não foi possível concluir: ${raw}`:'Não foi possível concluir. Tente novamente.';
}
function storeSession(data){
  if(!data?.access_token||!data?.user?.id)return false;
  const meta=data.user.user_metadata||data.user.raw_user_meta_data||{};
  const previousMeta=(session?.user?.id===data.user.id)?(session.user.user_metadata||{}):{};
  session={
    access_token:data.access_token,
    refresh_token:data.refresh_token||'',
    expires_at:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600),
    user:{id:data.user.id,email:data.user.email||'',
      user_metadata:{
        name:meta.name||previousMeta.name||'',
        full_name:meta.full_name||previousMeta.full_name||'',
        display_name:meta.display_name||previousMeta.display_name||''
      }}
  };
  saveJson(SESSION_KEY,session);
  localMode=false;localStorage.removeItem(LOCAL_MODE_KEY);
  return true;
}
async function refreshSessionIfNeeded(force=false){
  if(!session)return false;
  const expiresAt=Number(session.expires_at||0);
  if(!force&&expiresAt>Date.now()/1000+60)return true;
  if(!session.refresh_token)throw new Error('Sessão expirada. Saia e entre novamente na sua conta.');
  const data=await api('/auth/v1/token?grant_type=refresh_token',{
    method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})
  },false);
  if(!storeSession(data))throw new Error('Sessão expirada. Saia e entre novamente na sua conta.');
  return true;
}
async function login(email,password){
  const data=await api('/auth/v1/token?grant_type=password',{
    method:'POST',body:JSON.stringify({email,password})
  },false);
  if(!storeSession(data))throw new Error('Não foi possível iniciar a sessão. Tente novamente.');
}
function authRedirectUrl(){
  const host=window.location.hostname;
  if(host==='localhost'||host==='127.0.0.1'||host==='[::1]'){
    return `${window.location.origin}${window.location.pathname}`;
  }
  if(host==='tj7htn257y-ui.github.io')return APP_URL;
  return new URL('./',window.location.href).href;
}
async function signup(email,password){
  // A API Auth REST usa redirect_to na query para o link de confirmação.
  // Sem isso, o Supabase usa a Site URL do projeto (raiz do GitHub Pages).
  const redirectTo=encodeURIComponent(authRedirectUrl());
  const data=await api(`/auth/v1/signup?redirect_to=${redirectTo}`,{
    method:'POST',body:JSON.stringify({email,password})
  },false);
  if(data?.access_token&&storeSession(data))return 'active';
  const identities=data?.user?.identities;
  if(Array.isArray(identities)&&identities.length===0)return 'exists';
  return 'pending';
}
function setAuthBusy(busy){
  $('btn-login').disabled=busy;$('btn-signup').disabled=busy;$('btn-local-mode').disabled=busy;
}
$('auth-form').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!CONFIGURED){authMessage('Configuração do Supabase pendente. Login e sincronização ainda não estão ativos; use o modo local temporário se precisar registrar agora.','error');return}
  const email=$('auth-email').value.trim(),password=$('auth-password').value;
  setAuthBusy(true);authMessage('Entrando na sua conta...');
  try{
    await login(email,password);
    $('auth-password').value='';authMessage('');
    show('home');toast('Conta conectada.');
    await syncNow();
  }catch(err){authMessage(err.message,'error')}
  finally{setAuthBusy(false)}
});
$('btn-signup').onclick=async()=>{
  if(!CONFIGURED){authMessage('Configuração do Supabase pendente. Ainda não dá para criar conta; use o modo local temporário se precisar registrar agora.','error');return}
  const email=$('auth-email').value.trim(),password=$('auth-password').value;
  if(!email||!password){authMessage('Preencha e-mail e senha para criar a conta.','error');return}
  setAuthBusy(true);authMessage('Criando sua conta...');
  try{
    const result=await signup(email,password);
    $('auth-password').value='';
    if(result==='active'){
      authMessage('');show('home');toast('Conta criada e conectada.');await syncNow();
    }else if(result==='exists'){
      authMessage('Este e-mail já tem conta. Toque em Entrar na minha conta com sua senha.','error');
    }else{
      authMessage('Cadastro iniciado, mas a conta ainda não está ativa. Abra o e-mail de confirmação, confirme o cadastro e depois toque em Entrar na minha conta. Se não chegar, olhe spam/lixo eletrônico.','ok');
    }
  }catch(err){authMessage(err.message,'error')}
  finally{setAuthBusy(false)}
};
$('btn-local-mode').onclick=()=>{
  localMode=true;localStorage.setItem(LOCAL_MODE_KEY,'1');authMessage('');show('home');
  toast('Modo local temporário, sem sincronização.');
};
async function sair(){
  if(localMode){
    localMode=false;localStorage.removeItem(LOCAL_MODE_KEY);
    show('auth');authMessage('Você saiu. Seus registros continuam salvos neste aparelho. Toque em Abrir Registro PM para voltar.','ok');
    return;
  }
  const oldSession=session;
  session=null;localStorage.removeItem(SESSION_KEY);
  show('auth');authMessage('Você saiu da conta. Seus registros continuam salvos e não aparecem sem entrar novamente.','ok');
  if(CONFIGURED&&oldSession?.access_token){
    try{
      await fetch(`${SUPABASE_URL}/auth/v1/logout`,{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${oldSession.access_token}`}});
    }catch{}
  }
}
$('logout').onclick=sair;
$('btn-sair').onclick=sair;
$('welcome-name-form').addEventListener('submit',e=>{
  e.preventDefault();
  if(!session||localMode)return;
  const name=cleanDisplayName($('welcome-name-input').value);
  if(!name){toast('Digite seu nome para salvar.');$('welcome-name-input').focus();return}
  const key=displayNameKeyFor(userId(),session.user?.email);
  if(key)saveJson(key,{name,uid:userId(),email:session.user?.email||''});
  updateWelcome();
  toast(`Nome salvo. Bem-vindo, ${name}.`);
});

// Exclusão de conta: confirmação forte (senha conferida de novo no
// Supabase + digitar EXCLUIR + confirmação final). Apaga somente os
// registros do próprio usuário (RLS auth.uid() = user_id) e os dados
// locais deste aparelho. O login no Supabase só some se a função
// registro_pm_excluir_minha_conta estiver instalada no projeto (ver
// excluir-conta-supabase.sql); sem ela, o fluxo avisa o passo final
// sem prometer que o login foi apagado.
let deletingAccount=false;
function deleteAccountMessage(msg,type=''){
  const box=$('delete-account-message');box.textContent=msg||'';
  box.className=`authmsg ${type}`.trim();box.classList.toggle('hidden',!msg);
}
function updateDeleteAccountButton(){
  const ok=!deletingAccount&&$('delete-account-password').value.length>0
    &&$('delete-account-confirm').value.trim()==='EXCLUIR';
  $('btn-delete-account').disabled=!ok;
}
function openDeleteAccount(){
  if(localMode||!session||!CONFIGURED){
    show('auth');
    authMessage('Para excluir a conta, entre primeiro na sua conta e depois toque em Excluir conta no rodapé de qualquer tela.','error');
    return;
  }
  $('delete-account-email').textContent=session.user?.email||'';
  $('delete-account-password').value='';$('delete-account-confirm').value='';
  deleteAccountMessage('');updateDeleteAccountButton();
  show('delete-account');
}
async function deleteAccount(){
  if(deletingAccount)return;
  if(localMode||!session||!CONFIGURED){openDeleteAccount();return}
  const email=session.user?.email||'';
  const uid=userId();
  const password=$('delete-account-password').value;
  if(!password||$('delete-account-confirm').value.trim()!=='EXCLUIR'){
    deleteAccountMessage('Digite sua senha e a palavra EXCLUIR para confirmar.','error');return;
  }
  if(syncing){
    deleteAccountMessage('Aguarde a sincronização terminar e tente de novo. Nada foi apagado.','error');return;
  }
  if(!confirm(`Excluir a conta ${email} e todos os registros dela? Não dá para desfazer.`))return;
  deletingAccount=true;updateDeleteAccountButton();
  $('btn-delete-account').textContent='Excluindo...';
  $('cancel-delete-account').disabled=true;
  $('delete-account-password').disabled=true;$('delete-account-confirm').disabled=true;
  let phase='senha';
  try{
    // Confere a senha de novo: se estiver errada, nada é apagado.
    await login(email,password);
    if(userId()!==uid)throw new Error('A conta conferida não é a conta conectada. Nada foi apagado.');
    phase='registros';
    await api(`/rest/v1/registro_pm_atividades?user_id=eq.${encodeURIComponent(uid)}`,{
      method:'DELETE',headers:{Prefer:'return=minimal'}
    });
    phase='verificacao';
    const remaining=await api('/rest/v1/registro_pm_atividades?select=id&limit=1',{method:'GET'});
    if(Array.isArray(remaining)&&remaining.length){
      throw new Error('Ainda restam registros na nuvem. Os dados deste aparelho foram mantidos; tente excluir de novo.');
    }
    // Tenta apagar também o login, se a função estiver instalada.
    let loginDeleted=false;
    try{
      await api('/rest/v1/rpc/registro_pm_excluir_minha_conta',{method:'POST',body:'{}'});
      loginDeleted=true;
    }catch{loginDeleted=false}
    // Dados locais deste aparelho: conta, fila, sessão e registros locais.
    localStorage.removeItem(accountKey());
    localStorage.removeItem(queueKey());
    const nameKey=displayNameKeyFor(uid,email);
    if(nameKey)localStorage.removeItem(nameKey);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(LOCAL_KEY);
    localStorage.removeItem(LOCAL_MODE_KEY);
    session=null;localMode=false;
    $('delete-account-password').value='';$('delete-account-confirm').value='';
    $('auth-email').value='';$('auth-password').value='';
    if(window.location.hash==='#excluir-conta')window.history.replaceState({},document.title,window.location.pathname);
    show('auth');
    if(loginDeleted){
      authMessage('Conta excluída: registros da nuvem, dados deste aparelho e login foram apagados.','ok');
    }else{
      authMessage('Seus registros foram excluídos da nuvem e deste aparelho. O login (e-mail e senha) ainda pode existir no Supabase, sem nenhum registro: para apagar também o login, peça ao desenvolvedor pelo e-mail wandrevs3@gmail.com. Se entrar de novo, a conta estará vazia.','warn');
    }
    toast('Registros excluídos.');
  }catch(err){
    const prefix=phase==='senha'
      ?'Senha não conferida. Nenhum registro foi apagado. '
      :phase==='registros'
        ?'Não consegui apagar os registros na nuvem. Nenhum dado deste aparelho foi apagado. '
        :'';
    deleteAccountMessage(prefix+(err?.message||'Tente novamente.'),'error');
  }finally{
    deletingAccount=false;
    $('btn-delete-account').textContent='Excluir minha conta e meus registros';
    $('cancel-delete-account').disabled=false;
    $('delete-account-password').disabled=false;$('delete-account-confirm').disabled=false;
    updateDeleteAccountButton();
  }
}
document.querySelectorAll('.footer-delete-account').forEach(a=>a.onclick=e=>{e.preventDefault();openDeleteAccount()});
$('open-delete-account').onclick=openDeleteAccount;
$('cancel-delete-account').onclick=()=>show('home');
$('btn-delete-account').onclick=deleteAccount;
$('delete-account-password').addEventListener('input',updateDeleteAccountButton);
$('delete-account-confirm').addEventListener('input',updateDeleteAccountButton);

function enqueue(op){
  if(!session||localMode)return;
  let q=loadQueue();
  if(op.type==='upsert')q=q.filter(x=>!(x.type==='upsert'&&x.activity?.cloudId===op.activity.cloudId));
  if(op.type==='delete')q=q.filter(x=>!(x.type==='upsert'&&x.activity?.cloudId===op.cloudId));
  q.push(op);saveQueue(q);
}
async function upsertActivity(a){
  await api('/rest/v1/registro_pm_atividades?on_conflict=id',{
    method:'POST',
    headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify({id:a.cloudId,user_id:userId(),dados:normalizeServiceName(a),updated_at:a.updatedAt||new Date().toISOString()})
  });
}
async function flushQueue(){
  let q=loadQueue();
  while(q.length){
    const op=q[0];
    if(op.type==='upsert'){
      const a={...op.activity};
      if(!isUuid(a.cloudId))a.cloudId=uuid();
      a.updatedAt=a.updatedAt||new Date().toISOString();
      try{
        await upsertActivity(a);
      }catch(err){
        // Fila antiga pode apontar para linha de outra conta/sessão (RLS 403)
        // ou id inválido: gera novo id de nuvem e tenta uma vez, sem duplicar
        // o registro visível neste aparelho.
        if(err.status===401||err.status===403||err.status===409){
          const oldCloudId=a.cloudId;
          a.cloudId=uuid();
          const all=load().map(x=>(x.id===a.id||x.cloudId===oldCloudId)?{...x,cloudId:a.cloudId}:x);
          saveAll(all);
          await upsertActivity(a);
        }else throw err;
      }
      // Mantém o registro local com o cloudId que realmente subiu.
      const all=load();const i=all.findIndex(x=>x.id===a.id);
      if(i>=0&&all[i].cloudId!==a.cloudId){all[i]={...all[i],cloudId:a.cloudId};saveAll(all)}
    }else if(op.type==='delete'&&isUuid(op.cloudId)){
      await api(`/rest/v1/registro_pm_atividades?id=eq.${encodeURIComponent(op.cloudId)}`,{
        method:'DELETE',headers:{Prefer:'return=minimal'}
      });
    }
    q=q.slice(1);saveQueue(q);
  }
}
function mergeCloudRows(rows){
  const local=load();
  const byCloud=new Map(local.filter(a=>a.cloudId).map(a=>[a.cloudId,a]));
  const byId=new Map(local.map(a=>[a.id,a]));
  const merged=[];
  const seen=new Set();
  for(const row of rows||[]){
    const cloud=row.dados&&typeof row.dados==='object'?normalizeServiceName({...row.dados}):{};
    cloud.cloudId=row.id;
    if(!cloud.id)cloud.id=row.id;
    cloud.updatedAt=cloud.updatedAt||row.updated_at||'';
    const existing=byCloud.get(row.id)||byId.get(cloud.id);
    const chosen=existing&&String(existing.updatedAt||'')>String(cloud.updatedAt||'')?existing:cloud;
    merged.push(chosen);seen.add(chosen.id);if(chosen.cloudId)seen.add(chosen.cloudId);
  }
  // Mantém registros locais ainda não enviados; eles só sobem pelo botão de migração
  // ou quando forem salvos/editados já dentro da conta.
  for(const a of local){
    if(!seen.has(a.id)&&!(a.cloudId&&seen.has(a.cloudId)))merged.push(a);
  }
  saveAll(merged);
}
function setSyncButtons(busy){
  ['btn-sync-cloud','sync-now'].forEach(id=>{
    const b=$(id);if(!b)return;
    b.disabled=busy;
    b.textContent=busy?'Sincronizando...':'Sincronizar na nuvem';
  });
}
async function syncNow(){
  if(deletingAccount)return false;
  if(localMode){setSyncStatus('Sem sincronização neste modo. Entre na sua conta para sincronizar na nuvem.');toast('Entre na sua conta para sincronizar na nuvem.');return false}
  if(!CONFIGURED||!session){setSyncStatus('Entre na sua conta para sincronizar na nuvem.');toast('Entre na sua conta para sincronizar na nuvem.');return false}
  if(syncing)return false;
  syncing=true;setSyncButtons(true);setSyncStatus('Sincronizando...');
  try{
    await refreshSessionIfNeeded();
    let rows;
    try{
      await flushQueue();
      rows=await api('/rest/v1/registro_pm_atividades?select=id,dados,updated_at&order=updated_at.desc',{method:'GET'});
    }catch(err){
      if(err.status!==401&&err.status!==403)throw err;
      // Token pode ter sido revogado/expirado mesmo com expires_at futuro
      // (ex.: logout em outro aparelho): renova de verdade e tenta uma vez.
      await refreshSessionIfNeeded(true);
      await flushQueue();
      rows=await api('/rest/v1/registro_pm_atividades?select=id,dados,updated_at&order=updated_at.desc',{method:'GET'});
    }
    mergeCloudRows(rows);
    setSyncStatus('Sincronização concluída');
    renderRecent();renderHistory();updateAccountUi();
    return true;
  }catch(err){
    const pending=loadQueue().length;
    setSyncStatus(`Falha na sincronização: ${err.message}${pending?` ${pending} alteração(ões) continuam aguardando neste aparelho.`:''}`);
    return false;
  }finally{syncing=false;setSyncButtons(false);updateAccountUi()}
}
$('sync-now').onclick=()=>syncNow();
$('btn-sync-cloud').onclick=()=>syncNow();
$('day-date').addEventListener('change',renderDaySummary);
$('btn-day-pdf').onclick=()=>generateDayPdf($('day-date').value||today());
$('btn-service-pdf').onclick=()=>generateDayPdf($('s-date').value||today());
window.addEventListener('online',()=>{if(session&&!localMode)syncNow()});
$('migrate-local').onclick=async()=>{
  if(!session||localMode)return;
  const locals=loadLocal();
  if(!locals.length){toast('Não há registros locais para enviar.');return}
  if(!confirm(`Enviar ${locals.length} registro(s) deste aparelho para sua conta? Registros já enviados não serão duplicados.`))return;
  const account=load();
  const byId=new Map(account.map(a=>[a.id,a]));
  const byCloud=new Map(account.filter(a=>a.cloudId).map(a=>[a.cloudId,a]));
  const updatedLocals=[];
  for(const original of locals){
    const a={...original};
    const existing=byId.get(a.id)||(a.cloudId?byCloud.get(a.cloudId):null);
    if(existing?.cloudId)a.cloudId=existing.cloudId;
    if(!isUuid(a.cloudId))a.cloudId=uuid();
    a.updatedAt=a.updatedAt||new Date().toISOString();
    updatedLocals.push(a);
    const i=account.findIndex(x=>x.id===a.id||x.cloudId===a.cloudId);
    if(i>=0)account[i]=a;else account.push(a);
    enqueue({type:'upsert',activity:a});
  }
  saveJson(LOCAL_KEY,updatedLocals);
  saveAll(account);
  const ok=await syncNow();
  toast(ok?'Registros enviados para sua conta.':'Registros preparados; sincronização pendente.');
  show('home');
};

function summary(a){
  const L=[];
  L.push(`${a.type} — ${fmtDate(a.date)}${a.start?` ${a.start}`:''}${a.end?` às ${a.end}`:''}`);
  if(a.city)L.push(`Município: ${a.city}`);
  if(a.place)L.push(`Local: ${a.place}`);
  if(a.neighborhoods)L.push(`Bairros patrulhados: ${a.neighborhoods.replace(/\n+/g,', ')}`);
  if(a.pe)L.push(`PE: ${a.pe}`);
  if(a.vehicleMode==='POP')L.push('POP');
  else if(a.vehicleMode==='Viatura'||a.vehiclePrefix)L.push(`Viatura: ${a.vehiclePrefix||'sem prefixo informado'}`);
  const entries=unifiedEntries((a.people||[]).map(person=>({person,source:a})),(a.vehicles||[]).map(vehicle=>({vehicle,source:a})));
  if(entries.length){L.push('Abordados/Veículos:');entries.forEach((e,i)=>L.push(`${i+1}. ${entryLine(e)}${e.time?` — ${e.time}`:''}${e.place?` — ${e.place}`:''}${e.note?` — ${e.note}`:''}`))}
  if(a.occurrences?.length){L.push('Ocorrências:');a.occurrences.forEach((o,i)=>{L.push(`${i+1}. ${o.number?`Número ocorrência: ${o.number}`:'Número ocorrência: sem número'}${o.coded?` — Codificada: ${o.coded}`:''}`);if(o.address)L.push(`   Endereço: ${o.address}`);if(o.contacts)L.push(`   Contatos: ${o.contacts.replace(/\n+/g,'; ')}`);if(closingText(o))L.push(`   Encerramento: ${closingText(o)}`);if(o.history)L.push(`   Histórico: ${o.history}`)})}
  if(a.notes)L.push(`Observações/ocorrências: ${a.notes}`);
  return L.join('\n');
}
async function copyText(text){
  try{await navigator.clipboard.writeText(text);toast('Resumo copiado.')}
  catch{const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast('Resumo copiado.')}
}

// Resumo do dia: o serviço do dia fica vinculado a tudo que foi
// preenchido na mesma data (abordados, veículos, fiscalização e
// ocorrências), com contadores automáticos e PDF organizado pela
// impressão do navegador. Nada é apagado nem alterado ao gerar.

function serviceEndMoment(a){
  if(!a?.date||!a?.end)return null;
  const end=new Date(`${a.date}T${a.end}:00`);
  if(isNaN(end))return null;
  if(a.start&&a.end<a.start)end.setDate(end.getDate()+1);
  return end;
}
function isServiceFinished(a,now=new Date()){
  const end=serviceEndMoment(a);
  return !!end&&now>=end;
}
function isServiceType(a){return ['Serviço ordinário','DEJEM','Atividade delegada','Outro','Serviço'].includes(normalizeServiceName(a?.type))}
function finishedDates(now=new Date()){
  const all=load();const dates=new Set();
  all.filter(a=>isServiceType(a)&&isServiceFinished(a,now)).forEach(a=>{
    const ongoing=all.some(x=>x.date===a.date&&isServiceType(x)&&!isServiceFinished(x,now)&&serviceEndMoment(x));
    if(!ongoing)dates.add(a.date);
  });
  return dates;
}
function personLine(p){return [p.name||'',p.rg?`RG ${p.rg}`:'',p.plate?`Placa ${p.plate}`:''].filter(Boolean).join(' — ')}
// Lista única Abordados/Veículos: pessoa e veículo da mesma placa
// aparecem uma vez só, com nome/RG/placa/modelo juntos. Veículo
// fiscalizado sem pessoa fica com nome e RG em branco. Só a exibição
// é unificada; os dados salvos não são apagados nem alterados.
function normPlate(v){return String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'')}
function mergeNotes(...notes){
  const out=[];
  notes.forEach(n=>{const t=String(n||'').trim();if(t&&!out.some(x=>x.toLowerCase()===t.toLowerCase()))out.push(t)});
  return out.join(' · ');
}
function unifiedEntries(people,vehicles){
  const seenPeople=new Set(),seenVehicles=new Set();
  const ps=(people||[]).filter(({person:p})=>{
    const key=[p.name||'',p.rg||'',normPlate(p.plate),p.time||''].join('|').toLowerCase();
    if(seenPeople.has(key))return false;seenPeople.add(key);return true;
  });
  const vs=(vehicles||[]).filter(({vehicle:v})=>{
    const key=[normPlate(v.plate),v.model||'',v.time||''].join('|').toLowerCase();
    if(seenVehicles.has(key))return false;seenVehicles.add(key);return true;
  }).map(x=>({...x,used:false}));
  const entries=[];
  ps.forEach(({person:p,source:a},idx)=>{
    const plate=normPlate(p.plate);
    let match=null;
    if(plate){
      const candidates=vs.filter(x=>!x.used&&normPlate(x.vehicle.plate)===plate);
      match=candidates.find(x=>x.source?.id===a?.id&&x.vehicle.time&&x.vehicle.time===p.time)
        ||candidates.find(x=>x.source?.id===a?.id)
        ||candidates.find(x=>x.vehicle.time&&x.vehicle.time===p.time)
        ||candidates[0]||null;
      if(match)match.used=true;
    }
    const v=match?.vehicle||{};
    const model=v.model||'';
    const note=mergeNotes(
      p.note&&p.note!==model?p.note:'',
      v.note&&v.note!==model&&v.note!==(p.name||'')?v.note:''
    );
    entries.push({name:p.name||'',rg:p.rg||'',plate:p.plate||v.plate||'',model,time:p.time||v.time||'',place:p.place||v.place||a?.place||match?.source?.place||'',note,order:idx});
  });
  vs.filter(x=>!x.used).forEach(({vehicle:v,source:a},idx)=>{
    entries.push({name:'',rg:'',plate:v.plate||'',model:v.model||'',time:v.time||'',place:v.place||a?.place||'',note:v.note||'',order:1000+idx});
  });
  const seen=new Set();
  return entries.filter(e=>{
    const key=[e.name,e.rg,normPlate(e.plate),e.time].join('|').toLowerCase();
    if(seen.has(key))return false;seen.add(key);return true;
  }).sort((x,y)=>(x.time||'99:99').localeCompare(y.time||'99:99')||x.order-y.order);
}
function unifiedCounts(entries){
  return {
    people:entries.filter(e=>e.name||e.rg).length,
    vehicles:entries.filter(e=>e.plate||e.model).length,
    total:entries.length
  };
}
function entryLine(e){
  return [e.name,e.rg?`RG ${e.rg}`:'',e.plate?`Placa ${e.plate}`:'',e.model].filter(Boolean).join(' — ')||'Sem dados';
}

function dayData(date){
  const records=sorted(load()).filter(a=>(a.date||'')===date);
  const services=records.filter(a=>a.type!=='Fiscalização'&&a.type!=='Ocorrência');
  const inspections=records.filter(a=>a.type==='Fiscalização');
  const people=[],vehicles=[],occurrences=[];
  records.forEach(a=>{
    (a.people||[]).forEach(person=>people.push({person,source:a}));
    (a.vehicles||[]).forEach(vehicle=>vehicles.push({vehicle,source:a}));
    (a.occurrences||[]).forEach(occurrence=>occurrences.push({occurrence,source:a}));
  });
  const neighborhoods=[...new Set(records.map(a=>(a.neighborhoods||'').trim()).filter(Boolean))];
  const pes=[...new Set(records.map(a=>(a.pe||'').trim()).filter(Boolean))];
  const entries=unifiedEntries(people,vehicles);return {date,records,services,inspections,people,vehicles,entries,counts:unifiedCounts(entries),occurrences,neighborhoods,pes};
}
function renderDaySummary(){
  const input=$('day-date');if(!input)return;
  if(!input.value)input.value=today();
  const d=dayData(input.value);
  $('count-people').textContent=d.counts.people;
  $('count-vehicles').textContent=d.counts.vehicles;
  $('count-inspections').textContent=d.inspections.length;
  $('count-occurrences').textContent=d.occurrences.length;
  const svc=d.services.map(a=>`${a.type}${a.start?` ${a.start}`:''}${a.end?` às ${a.end}`:''}`).join(' · ');
  const finished=finishedDates().has(d.date);
  const counters=document.querySelector('#day-summary-card .counters');
  if(counters)counters.classList.toggle('hidden',finished);
  $('btn-day-pdf').classList.toggle('hidden',finished);
  const peopleBox=$('day-people-list');
  if(peopleBox)peopleBox.innerHTML=(!finished&&d.entries.length)?`<h3>Abordados/Veículos do dia</h3>${d.entries.map((e,i)=>`<div class="item"><b>${i+1}. ${esc(entryLine(e))}</b>${e.time||e.place||e.note?`<div class="meta">${esc([e.time,e.place,e.note].filter(Boolean).join(' · '))}</div>`:''}</div>`).join('')}`:'';
  $('day-summary-status').textContent=finished
    ?`Serviço de ${fmtDate(d.date)} encerrado. Os dados saíram da tela inicial e estão na aba Histórico: toque no serviço para ver tudo e gerar o PDF.`
    :d.records.length
    ?`${fmtDate(d.date)}${svc?` — ${svc}`:''}. Contadores atualizados automaticamente com tudo que foi preenchido neste dia.`
    :`Nenhum registro em ${fmtDate(d.date)} ainda. Preencha o serviço, abordagens, fiscalização ou ocorrência deste dia e o resumo se monta sozinho.`;
}
function pdfTable(headers,rows,emptyText){
  if(!rows.length)return `<div class="empty">${esc(emptyText)}</div>`;
  return `<table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c===''?'':esc(c||'—')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function generateDayPdf(date){
  const d=dayData(date||today());
  const serviceRows=d.services.map(a=>[
    a.type||'Serviço',
    [a.start,a.end].filter(Boolean).join(' às ')||'—',
    a.city||'—',
    a.place||'—',
    a.vehicleMode==='POP'?'POP':(a.vehiclePrefix?`Viatura ${a.vehiclePrefix}`:(a.vehicleMode||'—'))
  ]);
  const placeLines=[
    ...d.services.filter(a=>a.place).map(a=>`Local do serviço (${a.type}): ${a.place}`),
    ...d.pes.map(pe=>`Ponto de estacionamento (PE): ${pe}`),
    ...d.neighborhoods.map(n=>`Bairros patrulhados: ${n.replace(/\n+/g,', ')}`),
    ...d.inspections.filter(a=>a.place).map(a=>`Local de fiscalização: ${a.place}`)
  ];
  const entryRows=d.entries.map((e,i)=>[String(i+1),e.name||'',e.rg||'',e.plate||'—',e.model||'—',e.time||'—',e.place||'—',e.note||'—']);
  const inspectionRows=d.inspections.map((a,i)=>[String(i+1),a.place||'—',String(unifiedEntries((a.people||[]).map(person=>({person,source:a})),(a.vehicles||[]).map(vehicle=>({vehicle,source:a}))).length),a.notes||'—']);
  const occurrenceRows=d.occurrences.map(({occurrence:o},i)=>[String(i+1),o.number||'Sem número',o.coded||'—',o.address||'—',(o.contacts||'').replace(/\n+/g,'; ')||'—',closingText(o)||'—',o.history||'—']);
  const notes=d.records.filter(a=>(a.notes||'').trim()).map(a=>`${a.type}: ${a.notes.trim()}`);
  $('print-report').innerHTML=`
    <h1>Registro PM — Resumo do dia</h1>
    <div class="meta">${esc(fmtDate(d.date))} · Abordados: ${d.counts.people} · Veículos: ${d.counts.vehicles} · Fiscalizações: ${d.inspections.length} · Ocorrências: ${d.occurrences.length}</div>
    <div class="meta">Registro pessoal de serviço. Não é documento oficial da Polícia Militar.</div>
    <h2>Serviço</h2>${pdfTable(['Tipo','Horário','Município','Local','Viatura / POP'],serviceRows,'Nenhum serviço registrado neste dia.')}
    <h2>Locais, PE e bairros patrulhados</h2>${placeLines.length?`<table><tbody>${placeLines.map(l=>`<tr><td>${esc(l)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nenhum local, PE ou bairro registrado neste dia.</div>'}
    <h2>Abordados/Veículos (${d.entries.length})</h2>${pdfTable(['#','Nome','Documento / RG','Placa','Modelo / cor','Horário','Local','Observação'],entryRows,'Nenhum abordado ou veículo registrado neste dia.')}
    <h2>Fiscalizações (${d.inspections.length})</h2>${pdfTable(['#','Local da fiscalização','Abordados/Veículos','Observações'],inspectionRows,'Nenhuma fiscalização registrada neste dia.')}
    <h2>Ocorrências (${d.occurrences.length})</h2>${pdfTable(['#','Número ocorrência','Codificada','Endereço','Contatos','Encerramento','Histórico'],occurrenceRows,'Nenhuma ocorrência registrada neste dia.')}
    ${notes.length?`<h2>Observações</h2><table><tbody>${notes.map(n=>`<tr><td>${esc(n)}</td></tr>`).join('')}</tbody></table>`:''}
    <div class="print-footer">Desenvolvido e mantido por Wandré Verdelho dos Santos</div>
  `;
  const oldTitle=document.title;
  document.title=`Registro PM - Resumo ${fmtDate(d.date).replace(/\//g,'-')}`;
  toast('Abrindo a impressão: toque em Compartilhar e Salvar em Arquivos para guardar o PDF.');
  setTimeout(()=>{window.print();setTimeout(()=>{document.title=oldTitle},500)},60);
}

function card(a){
  const finished=isServiceType(a)&&isServiceFinished(a);
  return `<div class="item"><b>${esc(a.type)} — ${esc(fmtDate(a.date))}</b><div class="meta">${esc([a.start&&a.end?`${a.start} às ${a.end}`:a.start||'',finished?'Serviço encerrado':'',a.city,a.place,a.vehicleMode==='POP'?'POP':(a.vehiclePrefix?`Viatura ${a.vehiclePrefix}`:'')].filter(Boolean).join(' · '))}</div>${isServiceType(a)?`<button class="ok small" data-detail="${esc(a.id)}" style="width:100%">Ver dados deste serviço</button>`:''}<div class="actions3"><button class="secondary small" data-open="${esc(a.id)}">Abrir / editar</button><button class="secondary small" data-copy="${esc(a.id)}">Copiar resumo</button><button class="danger small" data-del="${esc(a.id)}">Excluir</button></div></div>`;
}
function renderHistoryDetail(id){
  const a=load().find(x=>x.id===id);const box=$('history-detail');if(!a||!box)return;
  const d=dayData(a.date);
  const entries=d.entries.length?d.entries.map((e,i)=>`<div class="item"><b>${i+1}. ${esc(entryLine(e))}</b>${e.time||e.place||e.note?`<div class="meta">${esc([e.time,e.place,e.note].filter(Boolean).join(' · '))}</div>`:''}</div>`).join(''):'<div class="empty">Nenhum abordado ou veículo neste dia.</div>';
  const inspections=d.inspections.length?d.inspections.map((x,i)=>`<div class="item"><b>${i+1}. ${esc(x.place||'Fiscalização')}</b><div class="meta">Abordados/Veículos: ${unifiedEntries((x.people||[]).map(person=>({person,source:x})),(x.vehicles||[]).map(vehicle=>({vehicle,source:x}))).length}${x.notes?`\n${esc(x.notes)}`:''}</div></div>`).join(''):'<div class="empty">Nenhuma fiscalização neste dia.</div>';
  const occurrences=d.occurrences.length?d.occurrences.map(({occurrence:o},i)=>`<div class="item"><b>${i+1}. ${esc(o.number?`Número ocorrência: ${o.number}`:'Número ocorrência: sem número')}</b><div class="meta">${esc([o.coded?`Codificada: ${o.coded}`:'',o.address?`Endereço: ${o.address}`:'',o.contacts?`Contatos: ${o.contacts.replace(/\n+/g,'; ')}`:'',closingText(o)?`Encerramento: ${closingText(o)}`:'',o.history?`Histórico: ${o.history}`:''].filter(Boolean).join('\n'))}</div></div>`).join(''):'<div class="empty">Nenhuma ocorrência neste dia.</div>';
  box.innerHTML=`<div class="card"><button class="secondary" id="history-detail-back-top" type="button" style="width:100%;margin-bottom:12px">← Voltar ao Histórico</button><h2 style="margin-top:0">${esc(a.type)} — ${esc(fmtDate(a.date))}</h2><div class="meta">${esc([a.start&&a.end?`${a.start} às ${a.end}`:a.start||'',isServiceFinished(a)?'Serviço encerrado':'',a.city,a.place,a.vehicleMode==='POP'?'POP':(a.vehiclePrefix?`Viatura ${a.vehiclePrefix}`:'')].filter(Boolean).join(' · '))}\nAbordados: ${d.counts.people} · Veículos: ${d.counts.vehicles} · Fiscalizações: ${d.inspections.length} · Ocorrências: ${d.occurrences.length}</div>${d.pes.length?`<div class="meta">PE: ${esc(d.pes.join(' · '))}</div>`:''}${d.neighborhoods.length?`<div class="meta">Bairros patrulhados: ${esc(d.neighborhoods.join(' · '))}</div>`:''}<button class="ok" id="history-detail-pdf" type="button">Gerar PDF deste serviço</button><h3>Abordados/Veículos</h3>${entries}<h3>Fiscalizações</h3>${inspections}<h3>Ocorrências</h3>${occurrences}<button class="secondary" id="history-detail-close" type="button" style="width:100%">← Voltar ao Histórico</button></div>`;
  $('history-detail-pdf').onclick=()=>generateDayPdf(a.date);
  const backToHistory=()=>{box.innerHTML='';show('history');renderHistory();document.querySelector('#view-history h2')?.scrollIntoView({behavior:'smooth',block:'start'});window.scrollTo({top:0,behavior:'smooth'})};
  $('history-detail-back-top').onclick=backToHistory;
  $('history-detail-close').onclick=backToHistory;
  box.scrollIntoView({behavior:'smooth',block:'start'});
}
function bindCards(root){
  root.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>{show('history');renderHistoryDetail(b.dataset.detail)});
  root.querySelectorAll('[data-pdf-date]').forEach(b=>b.onclick=()=>generateDayPdf(b.dataset.pdfDate));
  root.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openForm(load().find(a=>a.id===b.dataset.open)));
  root.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{const a=load().find(x=>x.id===b.dataset.copy);if(a)copyText(summary(a))});
  root.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>deleteActivity(b.dataset.del));
}
function sorted(a){return [...a].sort((x,y)=>`${y.date||''}${y.start||''}`.localeCompare(`${x.date||''}${x.start||''}`))}
function renderRecent(){
  renderDaySummary();
  const finished=finishedDates();
  const a=sorted(load()).filter(x=>!finished.has(x.date)).slice(0,10);
  $('recent').innerHTML=a.length?a.map(card).join(''):'<div class="empty">Nenhuma atividade em andamento na tela inicial.<br>Serviços encerrados ficam na aba Histórico.</div>';
  bindCards($('recent'));
  renderOccurrences();
}
function historyChip(title,meta,actions=''){
  return `<div class="history-chip"><b>${esc(title)}</b>${meta?`<div class="meta">${esc(meta)}</div>`:''}${actions}</div>`;
}
function historyRow(date){
  const d=dayData(date);
  const first=d.services[0]||d.records[0];
  const chips=[];
  chips.push(`<div class="history-chip date"><b>${esc(fmtDate(date))}</b>${first?`<button class="ok" data-detail="${esc(first.id)}">Ver dados</button>`:''}<button class="secondary" data-pdf-date="${esc(date)}">PDF</button></div>`);
  d.services.forEach(a=>chips.push(historyChip(a.type||'Serviço',[a.start&&a.end?`${a.start} às ${a.end}`:a.start||'',isServiceFinished(a)?'Encerrado':'',a.city,a.place,a.vehicleMode==='POP'?'POP':(a.vehiclePrefix?`Viatura ${a.vehiclePrefix}`:'')].filter(Boolean).join(' · '),`<button class="secondary" data-open="${esc(a.id)}">Editar</button><button class="secondary" data-copy="${esc(a.id)}">Copiar</button><button class="danger" data-del="${esc(a.id)}">Excluir</button>`)));
  return `<div class="history-row" aria-label="Histórico de ${esc(fmtDate(date))}">${chips.join('')}</div>`;
}
function normalizeOccurrenceNumber(value){return String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'')}
function normalizeSearchText(value){return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function searchMatches(haystack,query){
  const q=normalizeSearchText(query).trim();if(!q)return true;
  const text=normalizeSearchText(haystack);
  if(text.includes(q))return true;
  const qDigits=normalizeOccurrenceNumber(q);
  return !!qDigits&&normalizeOccurrenceNumber(text).includes(qDigits);
}
// Busca única do Histórico: o mesmo campo pesquisa data, número da
// ocorrência, endereço, texto, tipo e município. Quando a busca encontra
// ocorrências, elas aparecem com o histórico e o botão Ver dados.
function renderOccurrenceSearch(){
  const input=$('search'),box=$('search-occurrence-results');
  if(!input||!box)return;
  const query=input.value.trim();
  if(!query){box.innerHTML='';return}
  const queryNumber=normalizeOccurrenceNumber(query);
  const matches=allOccurrences()
    .filter(({activity:a,occurrence:o})=>searchMatches([o.number,o.coded,o.address,o.contacts,closingText(o),o.history,a.type,a.city,a.place,a.date,fmtDate(a.date)].filter(Boolean).join(' '),query))
    .sort((x,y)=>{
      const exactX=queryNumber&&normalizeOccurrenceNumber(x.occurrence.number)===queryNumber?0:1;
      const exactY=queryNumber&&normalizeOccurrenceNumber(y.occurrence.number)===queryNumber?0:1;
      return exactX-exactY;
    });
  box.innerHTML=matches.length?`<h3>Ocorrências encontradas (${matches.length})</h3>${matches.map(({activity:a,occurrence:o})=>`<div class="item"><b>Ocorrência Nº ${esc(o.number||'sem número')} — ${esc(fmtDate(a.date))}</b><div class="meta">${esc([a.type,a.city,o.coded?`Codificada: ${o.coded}`:'',o.address?`Endereço: ${o.address}`:'',o.contacts?`Contatos: ${o.contacts.replace(/\n+/g,'; ')}`:'',closingText(o)?`Encerramento: ${closingText(o)}`:'',o.history?`Histórico: ${o.history}`:'Histórico: não preenchido'].filter(Boolean).join('\n'))}</div><div class="actions"><button type="button" class="ok small" data-occ-result-detail="${esc(a.id)}">Ver dados</button><button type="button" class="secondary small" data-occ-result-open="${esc(a.id)}|${esc(o.id)}">Editar ocorrência</button><button type="button" class="secondary small" data-occ-result-pdf="${esc(a.date)}">PDF do dia</button></div></div>`).join('')}`:'';
  box.querySelectorAll('[data-occ-result-detail]').forEach(b=>b.onclick=()=>renderHistoryDetail(b.dataset.occResultDetail));
  box.querySelectorAll('[data-occ-result-open]').forEach(b=>b.onclick=()=>{const [aid,oid]=b.dataset.occResultOpen.split('|');const a=load().find(x=>x.id===aid);openOccurrence(a?.occurrences?.find(o=>o.id===oid),aid)});
  box.querySelectorAll('[data-occ-result-pdf]').forEach(b=>b.onclick=()=>generateDayPdf(b.dataset.occResultPdf));
}
function renderHistory(){
  const q=($('search').value||'').trim();
  let a=sorted(load());
  if(q)a=a.filter(x=>searchMatches(`${JSON.stringify(x)} ${fmtDate(x.date)}`,q));
  const dates=[...new Set(a.map(x=>x.date||''))].filter(Boolean);
  $('history').innerHTML=dates.length?dates.map(historyRow).join(''):'<div class="empty">Nenhuma atividade encontrada.</div>';
  bindCards($('history'));
  renderOccurrenceSearch();
}
$('search').addEventListener('input',renderHistory);
function personBlock(p={}){
  const d=document.createElement('div');d.className='item person';
  d.innerHTML=`<label>Nome</label><input class="p-name" value="${esc(p.name||'')}" placeholder="Nome da pessoa abordada">
  <label>RG / documento</label><input class="p-rg" value="${esc(p.rg||'')}" placeholder="RG ou documento">
  <label>Placa do carro desta pessoa</label><input class="p-plate" value="${esc(p.plate||'')}" placeholder="Placa do carro do abordado">
  <div class="row"><div><label>Horário</label><input type="time" class="p-time" value="${esc(p.time||'')}"></div><div><label>Local</label><input class="p-place" value="${esc(p.place||'')}" placeholder="Local"></div></div>
  <label>Observação</label><input class="p-note" value="${esc(p.note||'')}">
  <button type="button" class="danger small remove">Remover pessoa</button>`;
  d.querySelector('.remove').onclick=()=>d.remove();return d;
}
function vehicleBlock(v={}){
  const d=document.createElement('div');d.className='item vehicle';
  d.innerHTML=`<label>Placa</label><input class="v-plate" value="${esc(v.plate||'')}" placeholder="Placa">
  <label>Modelo / cor</label><input class="v-model" value="${esc(v.model||'')}" placeholder="Modelo e cor">
  <div class="row"><div><label>Horário</label><input type="time" class="v-time" value="${esc(v.time||'')}"></div><div><label>Local</label><input class="v-place" value="${esc(v.place||'')}" placeholder="Local"></div></div>
  <label>Observação</label><input class="v-note" value="${esc(v.note||'')}">
  <button type="button" class="danger small remove">Remover veículo</button>`;
  d.querySelector('.remove').onclick=()=>d.remove();return d;
}
$('add-person').onclick=()=>$('people').appendChild(personBlock());
$('add-vehicle').onclick=()=>$('vehicles').appendChild(vehicleBlock());
function allOccurrences(){
  const out=[];
  sorted(load()).forEach(a=>(a.occurrences||[]).forEach(o=>out.push({activity:a,occurrence:o})));
  return out;
}
function renderOccurrences(){
  const box=$('recent-occurrences');if(!box)return;
  const finished=finishedDates();const list=allOccurrences().filter(({activity:a})=>!finished.has(a.date)).slice(0,10);
  box.innerHTML=list.length?list.map(({activity:a,occurrence:o},i)=>`<div class="item"><b>${esc(o.number?`Ocorrência Nº ${o.number}`:`Ocorrência ${i+1}`)}</b><div class="meta">${esc([fmtDate(a.date),a.type,o.coded?`Codificada: ${o.coded}`:'',o.address?`Endereço: ${o.address}`:'',o.contacts?`Contatos: ${o.contacts.replace(/\n+/g,'; ')}`:'',closingText(o)?`Encerramento: ${closingText(o)}`:'',o.history?`Histórico: ${o.history}`:''].filter(Boolean).join(' · '))}</div><div class="actions"><button type="button" class="secondary small" data-occ-open="${esc(a.id)}|${esc(o.id)}">Edt</button><button type="button" class="danger small trash" data-occ-del="${esc(a.id)}|${esc(o.id)}" aria-label="Excluir ocorrência" title="Excluir ocorrência">🗑️</button></div></div>`).join(''):'<div class="empty">Nenhuma ocorrência registrada ainda.</div>';
  box.querySelectorAll('[data-occ-open]').forEach(b=>b.onclick=()=>{const [aid,oid]=b.dataset.occOpen.split('|');const a=load().find(x=>x.id===aid);openOccurrence(a?.occurrences?.find(o=>o.id===oid),aid)});
  box.querySelectorAll('[data-occ-del]').forEach(b=>b.onclick=()=>{const [aid,oid]=b.dataset.occDel.split('|');deleteOccurrence(oid,aid)});
}
async function persistActivity(a){
  a.updatedAt=new Date().toISOString();
  const all=load();const i=all.findIndex(x=>x.id===a.id||(a.cloudId&&x.cloudId===a.cloudId));
  if(session&&!localMode&&!isUuid(a.cloudId))a.cloudId=uuid();
  if(i>=0)all[i]=a;else all.push(a);
  saveAll(all);
  if(session&&!localMode){enqueue({type:'upsert',activity:a});return syncNow()}
  return true;
}
function openOccurrence(o,activityId=''){
  o=o||{id:'',number:'',address:'',contacts:'',coded:'',closingTime:'',closingNote:'',history:''};
  editingOccurrenceId=o.id||'';occurrenceActivityId=activityId||'';
  $('occurrence-title').textContent=o.id?'Editar ocorrência':'Nova ocorrência';
  $('o-id').value=o.id||'';$('o-number').value=o.number||'';$('o-address').value=o.address||'';
  $('o-contacts').value=o.contacts||'';$('o-coded').value=o.coded||'';
  $('o-closing').value=closingText(o);$('o-history').value=o.history||'';
  $('delete-occurrence').classList.toggle('hidden',!o.id);$('location-occurrence-status').textContent='';
  show('occurrence');
}
function collectOccurrence(){
  return {
    id:$('o-id').value||uid(),
    number:$('o-number').value.trim(),address:$('o-address').value.trim(),
    contacts:$('o-contacts').value.trim(),coded:$('o-coded').value.trim(),
    closing:$('o-closing').value.trim(),closingTime:'',closingNote:'',history:$('o-history').value.trim()
  };
}
async function deleteOccurrence(id,activityId){
  const all=load();const a=all.find(x=>x.id===(activityId||occurrenceActivityId));
  const o=a?.occurrences?.find(x=>x.id===id);
  if(!a||!o)return;
  if(!confirm(`Excluir a ocorrência${o.number?` Nº ${o.number}`:''}? Não dá para desfazer.`))return;
  a.occurrences=(a.occurrences||[]).filter(x=>x.id!==id);
  if(a.type==='Ocorrência'&&!a.occurrences.length){
    saveAll(all.filter(x=>x.id!==a.id));
    if(session&&!localMode&&isUuid(a.cloudId)){enqueue({type:'delete',cloudId:a.cloudId});await syncNow()}
  }else{
    await persistActivity(a);
  }
  show('home');toast('Ocorrência excluída.');
}
$('btn-new-occurrence').onclick=()=>{const target=sorted(load()).find(a=>a.date===today()&&a.type!=='Ocorrência');openOccurrence(null,target?.id||'')};
$('cancel-occurrence').onclick=()=>show('home');
$('save-occurrence').onclick=async()=>{
  const o=collectOccurrence();
  if(![o.number,o.address,o.contacts,o.coded,o.closing,o.history].some(Boolean)){toast('Preencha pelo menos um campo da ocorrência.');return}
  const all=load();
  let a=all.find(x=>x.id===occurrenceActivityId);
  if(!a){
    a={id:uid(),cloudId:'',type:'Ocorrência',date:today(),start:'',end:'',city:'',place:'',neighborhoods:'',pe:'',people:[],vehicles:[],occurrences:[],notes:''};
  }
  a.occurrences=a.occurrences||[];
  const i=a.occurrences.findIndex(x=>x.id===o.id);
  if(i>=0)a.occurrences[i]=o;else a.occurrences.push(o);
  const ok=await persistActivity(a);
  show('home');
  toast(session&&!localMode?(ok?'Ocorrência salva e sincronizada.':'Ocorrência salva neste aparelho e aguardando sincronização.'):'Ocorrência salva neste aparelho, sem sincronização.');
};
$('delete-occurrence').onclick=()=>deleteOccurrence(editingOccurrenceId,occurrenceActivityId);

const SERVICE_TYPES=['Serviço ordinário','DEJEM','Atividade delegada','Outro'];
function paintServiceChoices(){
  document.querySelectorAll('[data-service-type]').forEach(b=>b.classList.toggle('selected',b.dataset.serviceType===selectedServiceType));
  document.querySelectorAll('[data-vehicle-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.vehicleMode===selectedVehicleMode));
  $('s-prefix-wrap').classList.toggle('hidden',selectedVehicleMode!=='Viatura');
}
document.querySelectorAll('[data-service-type]').forEach(b=>b.onclick=()=>{selectedServiceType=b.dataset.serviceType;paintServiceChoices()});
document.querySelectorAll('[data-vehicle-mode]').forEach(b=>b.onclick=()=>{selectedVehicleMode=b.dataset.vehicleMode;paintServiceChoices()});
function openService(a){
  a=a||{};
  draftActivityBase={neighborhoods:a.neighborhoods||'',pe:a.pe||'',people:a.people||[],vehicles:a.vehicles||[],occurrences:a.occurrences||[],notes:a.notes||''};
  $('s-id').value=a.id||'';$('s-cloud-id').value=a.cloudId||'';
  selectedServiceType=SERVICE_TYPES.includes(a.type)?a.type:(a.type==='Serviço'?'Serviço ordinário':'Serviço ordinário');
  selectedVehicleMode=a.vehicleMode==='POP'?'POP':'Viatura';
  $('s-date').value=a.date||today();$('s-city').value=a.city||'';$('s-place').value=a.place||'';
  $('s-start').value=a.start||'';$('s-end').value=a.end||'';$('s-prefix').value=a.vehiclePrefix||'';
  $('location-service-status').textContent='';
  $('service-open-activity').classList.toggle('hidden',!a.id);
  paintServiceChoices();show('service');
}
function collectService(){
  return {
    ...draftActivityBase,
    id:$('s-id').value||uid(),cloudId:$('s-cloud-id').value||'',
    type:selectedServiceType,date:$('s-date').value||today(),
    city:$('s-city').value.trim(),place:$('s-place').value.trim(),
    start:$('s-start').value,end:$('s-end').value,
    vehicleMode:selectedVehicleMode,
    vehiclePrefix:selectedVehicleMode==='Viatura'?$('s-prefix').value.trim():'',
    updatedAt:new Date().toISOString()
  };
}
function renderServices(){
  const box=$('recent-services');if(!box)return;
  const list=sorted(load()).filter(a=>SERVICE_TYPES.includes(a.type)||a.type==='Serviço'||a.vehicleMode).slice(0,10);
  box.innerHTML=list.length?list.map(a=>`<div class="item"><b>${esc(a.type)} — ${esc(fmtDate(a.date))}</b><div class="meta">${esc([a.start&&a.end?`${a.start} às ${a.end}`:a.start||'',a.city,a.place,a.vehicleMode==='POP'?'POP':(a.vehiclePrefix?`Viatura ${a.vehiclePrefix}`:'')].filter(Boolean).join(' · '))}</div><div class="actions"><button type="button" class="secondary small" data-service-open="${esc(a.id)}">Edt</button><button type="button" class="danger small trash" data-service-del="${esc(a.id)}" aria-label="Excluir serviço" title="Excluir serviço">🗑️</button></div></div>`).join(''):'<div class="empty">Nenhum serviço registrado ainda.</div>';
  box.querySelectorAll('[data-service-open]').forEach(b=>b.onclick=()=>openService(load().find(a=>a.id===b.dataset.serviceOpen)));
  box.querySelectorAll('[data-service-del]').forEach(b=>b.onclick=()=>deleteActivity(b.dataset.serviceDel));
}
$('new-service').onclick=()=>openService();
$('service-open-activity').onclick=()=>{const a=load().find(x=>x.id===$('s-id').value);if(a)openForm(a)};
$('save-service').onclick=async()=>{
  const a=collectService();
  const ok=await persistActivity(a);
  $('s-id').value=a.id;$('s-cloud-id').value=a.cloudId||'';
  $('service-open-activity').classList.remove('hidden');
  renderServices();
  toast(session&&!localMode?(ok?'Serviço salvo e sincronizado.':'Serviço salvo neste aparelho e aguardando sincronização.'):'Serviço salvo neste aparelho, sem sincronização.');
};

function openInspection(a){
  a=a||{};
  draftInspectionBase={start:a.start||'',end:a.end||'',city:a.city||'',neighborhoods:a.neighborhoods||'',pe:a.pe||'',occurrences:a.occurrences||[],vehicleMode:a.vehicleMode||'',vehiclePrefix:a.vehiclePrefix||''};
  $('i-id').value=a.id||'';$('i-cloud-id').value=a.cloudId||'';
  $('i-date').value=a.date||today();$('i-place').value=a.place||'';$('i-notes').value=a.notes||'';
  $('i-plate-search').value='';$('i-person-search').value='';$('location-inspection-status').textContent='';
  $('inspection-vehicles').innerHTML='';(a.vehicles||[]).forEach(v=>$('inspection-vehicles').appendChild(vehicleBlock(v)));
  $('inspection-people').innerHTML='';(a.people||[]).forEach(p=>$('inspection-people').appendChild(personBlock(p)));
  show('inspection');
}
function collectInspection(){
  return {
    ...draftInspectionBase,
    id:$('i-id').value||uid(),cloudId:$('i-cloud-id').value||'',
    type:'Fiscalização',date:$('i-date').value||today(),place:$('i-place').value.trim(),
    vehicles:[...document.querySelectorAll('#inspection-vehicles .vehicle')].map(d=>({plate:d.querySelector('.v-plate').value.trim().toUpperCase(),model:d.querySelector('.v-model').value.trim(),time:d.querySelector('.v-time').value,place:d.querySelector('.v-place').value.trim(),note:d.querySelector('.v-note').value.trim()})).filter(v=>Object.values(v).some(Boolean)),
    people:[...document.querySelectorAll('#inspection-people .person')].map(d=>({name:d.querySelector('.p-name').value.trim(),rg:d.querySelector('.p-rg').value.trim(),plate:d.querySelector('.p-plate')?.value.trim().toUpperCase()||'',time:d.querySelector('.p-time').value,place:d.querySelector('.p-place').value.trim(),note:d.querySelector('.p-note').value.trim()})).filter(p=>Object.values(p).some(Boolean)),
    notes:$('i-notes').value.trim(),updatedAt:new Date().toISOString()
  };
}
function renderInspections(){
  const box=$('recent-inspections');if(!box)return;
  const list=sorted(load()).filter(a=>a.type==='Fiscalização').slice(0,10);
  box.innerHTML=list.length?list.map(a=>`<div class="item"><b>Fiscalização — ${esc(fmtDate(a.date))}</b><div class="meta">${esc(a.place||'')}\nAbordados/Veículos: ${unifiedEntries((a.people||[]).map(person=>({person,source:a})),(a.vehicles||[]).map(vehicle=>({vehicle,source:a}))).length}</div><div class="actions"><button type="button" class="secondary small" data-insp-open="${esc(a.id)}">Edt</button><button type="button" class="danger small trash" data-insp-del="${esc(a.id)}" aria-label="Excluir fiscalização" title="Excluir fiscalização">🗑️</button></div></div>`).join(''):'<div class="empty">Nenhuma fiscalização registrada ainda.</div>';
  box.querySelectorAll('[data-insp-open]').forEach(b=>b.onclick=()=>openInspection(load().find(a=>a.id===b.dataset.inspOpen)));
  box.querySelectorAll('[data-insp-del]').forEach(b=>b.onclick=()=>deleteActivity(b.dataset.inspDel));
}
$('new-inspection').onclick=()=>openInspection();
$('add-inspection-vehicle').onclick=()=>$('inspection-vehicles').appendChild(vehicleBlock());
$('add-inspection-person').onclick=()=>$('inspection-people').appendChild(personBlock());
$('btn-location-inspection').onclick=()=>useMyLocation({inputId:'i-place',buttonId:'btn-location-inspection',statusId:'location-inspection-status'});
$('save-inspection').onclick=async()=>{
  const a=collectInspection();
  const ok=await persistActivity(a);
  $('i-id').value=a.id;$('i-cloud-id').value=a.cloudId||'';
  renderInspections();
  toast(session&&!localMode?(ok?'Fiscalização salva e sincronizada.':'Fiscalização salva neste aparelho e aguardando sincronização.'):'Fiscalização salva neste aparelho, sem sincronização.');
};
function openForm(a){
  a=a||{id:'',cloudId:'',type:'Atividade delegada',date:today(),start:'',end:'',city:'',place:'',neighborhoods:'',pe:'',people:[],vehicles:[],occurrences:[],notes:''};
  $('form-title').textContent=a.id?'Editar atividade':'Nova atividade';
  $('f-id').value=a.id||'';$('f-cloud-id').value=a.cloudId||'';
  // Tipo, município, local, horários e viatura/POP ficam na aba Serviço;
  // aqui eles são apenas preservados ao editar, sem duplicar os campos.
  draftServiceBase={type:a.type||'Atividade',start:a.start||'',end:a.end||'',city:a.city||'',place:a.place||'',vehicleMode:a.vehicleMode||'',vehiclePrefix:a.vehiclePrefix||''};
  $('form-service-info').textContent=a.id&&draftServiceBase.type?`Serviço: ${draftServiceBase.type}${draftServiceBase.city?` · ${draftServiceBase.city}`:''}${draftServiceBase.place?` · ${draftServiceBase.place}`:''}. Para alterar tipo, município, local, horários ou viatura/POP, use a aba Serviço.`:'Tipo de serviço, município, local, horários e viatura/POP ficam na aba Serviço.';
  $('f-date').value=a.date||today();
  $('f-neighborhoods').value=a.neighborhoods||'';$('f-pe').value=a.pe||'';$('f-notes').value=a.notes||'';$('location-pe-status').textContent='';
  $('people').innerHTML='';(a.people||[]).forEach(p=>$('people').appendChild(personBlock(p)));
  $('vehicles').innerHTML='';(a.vehicles||[]).forEach(v=>$('vehicles').appendChild(vehicleBlock(v)));
  draftOccurrences=(a.occurrences||[]).map(o=>({id:o.id||uid(),number:o.number||'',address:o.address||'',contacts:o.contacts||'',coded:o.coded||'',closing:closingText(o),closingTime:'',closingNote:'',history:o.history||''}));
  $('delete-current').classList.toggle('hidden',!a.id);
  show('form');
}
function collect(){
  return {
    id:$('f-id').value||uid(),
    cloudId:$('f-cloud-id').value||'',
    ...draftServiceBase,
    date:$('f-date').value||today(),neighborhoods:$('f-neighborhoods').value.trim(),pe:$('f-pe').value.trim(),
    people:[...document.querySelectorAll('#people .person')].map(d=>({name:d.querySelector('.p-name').value.trim(),rg:d.querySelector('.p-rg').value.trim(),plate:d.querySelector('.p-plate')?.value.trim().toUpperCase()||'',time:d.querySelector('.p-time').value,place:d.querySelector('.p-place').value.trim(),note:d.querySelector('.p-note').value.trim()})).filter(p=>Object.values(p).some(Boolean)),
    vehicles:[...document.querySelectorAll('#vehicles .vehicle')].map(d=>({plate:d.querySelector('.v-plate').value.trim().toUpperCase(),model:d.querySelector('.v-model').value.trim(),time:d.querySelector('.v-time').value,place:d.querySelector('.v-place').value.trim(),note:d.querySelector('.v-note').value.trim()})).filter(v=>Object.values(v).some(Boolean)),
    occurrences:draftOccurrences.map(o=>({...o})),
    notes:$('f-notes').value.trim(),updatedAt:new Date().toISOString()
  };
}
$('btn-new').onclick=()=>openForm();
$('btn-location-service').onclick=()=>useMyLocation({inputId:'s-place',buttonId:'btn-location-service',statusId:'location-service-status',cityInputId:'s-city'});
$('btn-location-occurrence').onclick=()=>useMyLocation({inputId:'o-address',buttonId:'btn-location-occurrence',statusId:'location-occurrence-status'});
$('btn-location-pe').onclick=()=>useMyLocation({inputId:'f-pe',buttonId:'btn-location-pe',statusId:'location-pe-status'});
$('cancel').onclick=()=>show('home');
$('save').onclick=async()=>{
  const a=collect();
  if(session&&!localMode&&!isUuid(a.cloudId))a.cloudId=uuid();
  const all=load();const i=all.findIndex(x=>x.id===a.id||(a.cloudId&&x.cloudId===a.cloudId));
  if(i>=0)all[i]=a;else all.push(a);
  saveAll(all);
  if(session&&!localMode){
    enqueue({type:'upsert',activity:a});
    toast('Atividade salva. Sincronizando com sua conta...');
    show('home');
    const ok=await syncNow();
    if(!ok)toast('Atividade salva neste aparelho e aguardando sincronização.');
  }else{
    toast('Atividade salva neste aparelho, sem sincronização.');
    show('home');
  }
};
$('copy-current').onclick=()=>copyText(summary(collect()));
async function deleteActivity(id){
  const all=load();const target=all.find(a=>a.id===id);
  if(!target)return;
  if(!confirm('Excluir esta atividade? Não dá para desfazer.'))return;
  saveAll(all.filter(a=>a.id!==id));
  if(session&&!localMode&&isUuid(target.cloudId)){
    enqueue({type:'delete',cloudId:target.cloudId});
    show('history');
    const ok=await syncNow();
    toast(ok?'Atividade excluída.':'Atividade excluída neste aparelho e aguardando sincronização.');
  }else{
    toast('Atividade excluída.');
    show('history');
  }
}
$('delete-current').onclick=()=>deleteActivity($('f-id').value);
$('export').onclick=()=>{
  const blob=new Blob([JSON.stringify({app:'Registro PM',version:VERSION,exportedAt:new Date().toISOString(),activities:load()},null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='registro-pm-backup.json';a.click();URL.revokeObjectURL(a.href);
};
$('import').onclick=async()=>{
  const f=$('import-file').files[0];if(!f){alert('Selecione o arquivo de backup primeiro.');return}
  try{
    const data=JSON.parse(await f.text());const acts=Array.isArray(data)?data:data.activities;
    if(!Array.isArray(acts))throw new Error('formato');
    if(!confirm(`Importar ${acts.length} atividade(s)? Elas serão juntadas às atuais.`))return;
    const all=load();const ids=new Set(all.map(a=>a.id));const cloudIds=new Set(all.map(a=>a.cloudId).filter(Boolean));
    let imported=0;
    for(const raw of acts){
      if(!raw||typeof raw!=='object')continue;
      const a={...normalizeServiceName(raw),id:raw.id||uid()};
      if(ids.has(a.id)||(a.cloudId&&cloudIds.has(a.cloudId)))continue;
      if(session&&!localMode&&!isUuid(a.cloudId))a.cloudId=uuid();
      a.updatedAt=a.updatedAt||new Date().toISOString();
      all.push(a);ids.add(a.id);if(a.cloudId)cloudIds.add(a.cloudId);imported++;
      if(session&&!localMode)enqueue({type:'upsert',activity:a});
    }
    saveAll(all);toast(`Backup importado: ${imported} atividade(s) nova(s).`);show('history');
    if(session&&!localMode)await syncNow();
  }catch{alert('Arquivo de backup inválido.')}
};

async function handleAuthReturn(){
  const query=new URLSearchParams(window.location.search);
  const hash=new URLSearchParams(window.location.hash.replace(/^#/,''));
  const get=name=>hash.get(name)||query.get(name)||'';
  const type=get('type');
  const accessToken=get('access_token');
  const error=get('error')||get('error_code');
  const errorDescription=get('error_description');
  if(!type&&!accessToken&&!error&&!errorDescription)return null;

  // Remove tokens/erros da barra de endereço e do histórico imediatamente.
  window.history.replaceState({},document.title,window.location.pathname);

  if(error||errorDescription){
    const detail=String(errorDescription||error).replace(/\+/g,' ');
    const expired=/expired|invalid|otp/i.test(detail);
    return {
      ok:false,
      message:expired
        ?'Este link de confirmação expirou ou já foi usado. Se você já confirmou o e-mail, toque em Entrar na minha conta. Se ainda não confirmou, crie a conta novamente com o mesmo e-mail para receber outro link.'
        :'Não foi possível concluir a confirmação pelo link. Se você já confirmou o e-mail, toque em Entrar na minha conta; se não, tente criar a conta novamente com o mesmo e-mail.'
    };
  }

  if(accessToken&&CONFIGURED){
    try{
      const user=await api('/auth/v1/user',{
        method:'GET',headers:{Authorization:`Bearer ${accessToken}`}
      },false);
      const stored=storeSession({
        access_token:accessToken,
        refresh_token:get('refresh_token'),
        expires_at:Number(get('expires_at'))||undefined,
        expires_in:Number(get('expires_in'))||undefined,
        user
      });
      if(stored){
        return {
          ok:true,
          message:type==='recovery'
            ?'Link de recuperação reconhecido e conta conectada. Por segurança, continue usando sua senha atual ou peça uma nova recuperação se precisar trocá-la.'
            :'E-mail confirmado e conta conectada.'
        };
      }
    }catch{
      // A confirmação pode ter funcionado mesmo se a sessão do link não abrir.
    }
  }

  return {
    ok:true,
    message:type==='recovery'
      ?'Link de recuperação reconhecido. Toque em Entrar na minha conta para continuar.'
      :'E-mail confirmado. Agora toque em Entrar na minha conta com seu e-mail e senha.'
  };
}
async function init(){
  $('s-date').value=today();$('i-date').value=today();$('day-date').value=today();paintServiceChoices();
  const authReturn=await handleAuthReturn();
  $('config-pending').classList.toggle('hidden',CONFIGURED);
  $('btn-local-mode').classList.toggle('hidden',CONFIGURED);
  if(!CONFIGURED){
    session=null;localStorage.removeItem(SESSION_KEY);
    if(localMode)show('home');else show('auth');
    return;
  }
  localMode=false;localStorage.removeItem(LOCAL_MODE_KEY);
  if(session?.access_token&&session?.user?.id){
    show('home');
    fetchProfileName();
    if(authReturn?.message)toast(authReturn.message);
    if(window.location.hash==='#excluir-conta'){openDeleteAccount();return}
    syncNow();
  }else{
    session=null;localStorage.removeItem(SESSION_KEY);show('auth');
    if(window.location.hash==='#excluir-conta')authMessage('Para excluir a conta, entre primeiro na sua conta e depois toque em Excluir conta no rodapé de qualquer tela.','error');
    else if(authReturn?.message)authMessage(authReturn.message,authReturn.ok?'ok':'error');
  }
}
if('serviceWorker' in navigator){
  // Força checagem de versão nova a cada abertura e recarrega uma vez
  // quando o service worker novo assume, para o iPhone não prender
  // versão antiga em cache. Dados locais não são apagados nisso.
  let swReloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(swReloaded)return;swReloaded=true;window.location.reload();
  });
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'})
    .then(reg=>{reg.update().catch(()=>{})})
    .catch(()=>{});
}

// Assinatura Play Store: produtos criados no Play Console.
// No pacote Android (TWA), a Digital Goods API + Payment Request abre
// o Google Play Billing. Fora da Play Store, os botões ficam prontos e
// nenhum usuário atual é bloqueado.
const PLANOS_ASSINATURA={mensal:'registro_pm_mensal',trimestral:'registro_pm_trimestral',anual:'registro_pm_anual'};
const ASSINATURA_KEY='registro-pm-assinatura-v1';
async function servicoPlayBilling(){try{if(!window.getDigitalGoodsService)return null;return await window.getDigitalGoodsService('https://play.google.com/billing')}catch(e){return null}}
function salvarEstadoAssinatura(estado){localStorage.setItem(ASSINATURA_KEY,JSON.stringify({...estado,verificadoEm:Date.now()}));atualizarUiAssinatura()}
function estadoAssinatura(){try{return JSON.parse(localStorage.getItem(ASSINATURA_KEY)||'null')}catch(e){return null}}
function atualizarUiAssinatura(){const el=document.getElementById('assinatura-status');if(!el)return;const e=estadoAssinatura();if(e?.ativa)el.textContent='✅ Assinatura ativa'+(e.plano?' ('+e.plano+')':'')+'. Liberação automática confirmada.';else if(e?.testeAte&&e.testeAte>Date.now())el.textContent='🎁 Teste grátis ativo até '+new Date(e.testeAte).toLocaleDateString('pt-BR')+'. Depois escolha um plano para continuar.';else if(e?.bloqueada)el.textContent='🔒 Teste/assinatura vencidos. Escolha um plano para liberar automaticamente. Seus registros continuam guardados.'}
async function verificarAssinatura(){const servico=await servicoPlayBilling();if(!servico){atualizarUiAssinatura();return{ativa:false,playStore:false}}try{const compras=await servico.listPurchases();const ativa=compras.find(c=>Object.values(PLANOS_ASSINATURA).includes(c.itemId));if(ativa){salvarEstadoAssinatura({ativa:true,plano:ativa.itemId,bloqueada:false});return{ativa:true,playStore:true}}const atual=estadoAssinatura();const testeAte=atual?.testeAte||(Date.now()+7*24*60*60*1000);const emTeste=testeAte>Date.now();salvarEstadoAssinatura({ativa:false,testeAte,bloqueada:!emTeste});if(!emTeste)show('backup');return{ativa:emTeste,playStore:true}}catch(e){atualizarUiAssinatura();return{ativa:false,playStore:true}}}
async function assinarPlano(plano){const servico=await servicoPlayBilling();if(!servico){toast('Planos prontos. O pagamento abre dentro do aplicativo baixado na Google Play.');return}try{const detalhes=await servico.getDetails([PLANOS_ASSINATURA[plano]]);const oferta=detalhes[0]?.offers?.[0];const pedido=new PaymentRequest([{supportedMethods:'https://play.google.com/billing',data:{sku:PLANOS_ASSINATURA[plano],offerToken:oferta?.offerToken}}],{total:{label:'Registro PM Premium',amount:{currency:'BRL',value:'0'}}});const resposta=await pedido.show();await resposta.complete('success');await verificarAssinatura();toast('Assinatura confirmada. Aplicativo liberado.')}catch(e){toast('Pagamento não concluído. Nada foi cobrado por aqui.')}}
async function restaurarAssinatura(){const r=await verificarAssinatura();toast(r.ativa?'Compra encontrada. Aplicativo liberado.':'Nenhuma assinatura ativa encontrada nesta conta Google.')}

init();verificarAssinatura();

// SINESP Cidadão: a consulta oficial de placa é pelo aplicativo móvel
// (página do serviço no gov.br). Não há site oficial de consulta nem
// parâmetro de placa; o botão abre a loja oficial do aparelho e, na
// atividade, copia a última placa digitada para colar na consulta.
function openSinesp(plate){
  const ua=navigator.userAgent||'';
  const url=/iPhone|iPad|iPod/i.test(ua)
    ?'https://apps.apple.com/br/app/sinesp-cidad%C3%A3o/id768157962'
    :/Android/i.test(ua)
      ?'https://play.google.com/store/apps/details?id=br.gov.sinesp.cidadao.android'
      :'https://www.gov.br/pt-br/servicos/consultar-veiculo?id=7632&origem=servico';
  const clean=(plate||'').trim().toUpperCase();
  if(clean&&navigator.clipboard?.writeText){
    navigator.clipboard.writeText(clean).catch(()=>{});
    toast(`Placa ${clean} copiada. Cole em Veículos no SINESP Cidadão.`);
  }else{
    toast('Abrindo o SINESP Cidadão. Toque em Veículos e digite a placa.');
  }
  window.open(url,'_blank','noopener');
}
const btnSinespActivity=document.getElementById('btn-sinesp-activity');
if(btnSinespActivity)btnSinespActivity.onclick=()=>{
  const plates=[...document.querySelectorAll('.v-plate')].map(i=>i.value.trim()).filter(Boolean);
  openSinesp(plates[plates.length-1]||'');
};
const btnSinespInspVehicle=document.getElementById('btn-sinesp-inspection-vehicle');
if(btnSinespInspVehicle)btnSinespInspVehicle.onclick=()=>openSinesp(document.getElementById('i-plate-search').value);
const btnSinespInspPerson=document.getElementById('btn-sinesp-inspection-person');
if(btnSinespInspPerson)btnSinespInspPerson.onclick=()=>openSinesp(document.getElementById('i-person-search').value);
const btnSinespOccurrence=document.getElementById('btn-sinesp-occurrence');
if(btnSinespOccurrence)btnSinespOccurrence.onclick=()=>openSinesp('');
