import { createClient } from '@supabase/supabase-js';
import { seed } from './model.js';
export const client=import.meta.env.VITE_SUPABASE_URL&&import.meta.env.VITE_SUPABASE_ANON_KEY?createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY):null;
const KEY='urusov-demo-v1';
export let records=[],user=null,profile=null;
export let discordRoster=null,discordRosterAt=null,discordRosterError='';
export const isDemo=!client;
export let treasuryRequests=[],treasuryRequestsError='';
export let discordReports=[],discordReportsError='';

export let discordContracts=[],discordContractsError='';
export async function refreshDiscordContracts(){
 if(!client||!user||!['owner','deputy','member'].includes(profile?.role)){const changed=discordContracts.length>0||!!discordContractsError;discordContracts=[];discordContractsError='';return changed;}
 const old=JSON.stringify(discordContracts),oldError=discordContractsError;
 try{const {data,error}=await client.from('discord_contract_runs').select('id,player,game_id,contract_name,files,status,finished_at,created_at,finished_by_name,thread_id').order('created_at',{ascending:false}).limit(150);if(error)throw error;discordContracts=data??[];discordContractsError='';}
 catch{discordContractsError='Не удалось загрузить контракты Discord. Обновите страницу.';}
 return old!==JSON.stringify(discordContracts)||oldError!==discordContractsError;
}
export async function discordContractFileUrl(file){if(!client)throw Error('Нет подключения');const {data,error}=await client.storage.from('discord-contract-evidence').createSignedUrl(file.path,300);if(error)throw error;return data.signedUrl;}

export async function refreshDiscordReports(){
 if(!client||!user||!['owner','deputy','member'].includes(profile?.role)){const changed=discordReports.length>0||!!discordReportsError;discordReports=[];discordReportsError='';return changed;}
 const old=JSON.stringify(discordReports),oldError=discordReportsError;
 try{const {data,error}=await client.from('discord_work_reports').select('id,player,game_id,description,files,status,reviewed_at,created_at').order('created_at',{ascending:false}).limit(150);if(error)throw error;discordReports=data??[];discordReportsError='';}
 catch{discordReportsError='Не удалось загрузить отчёты Discord. Обновите страницу.';}
 return old!==JSON.stringify(discordReports)||oldError!==discordReportsError;
}
export async function discordReportFileUrl(file){if(!client)throw Error('Нет подключения');const {data,error}=await client.storage.from('discord-report-evidence').createSignedUrl(file.path,300);if(error)throw error;return data.signedUrl;}

export async function refreshTreasury(includeLedger=true){
 if(!client||!user||!['owner','deputy','member'].includes(profile?.role)){const changed=treasuryRequests.length>0||!!treasuryRequestsError;treasuryRequests=[];treasuryRequestsError='';return changed;}
 const old=JSON.stringify(treasuryRequests),oldError=treasuryRequestsError,oldLedger=JSON.stringify(records.filter(r=>r.kind==='treasury'));
 try{
 const {data,error}=await client.from('discord_treasury_requests').select('id,player,game_id,amount,purpose,status,reviewed_at,issued_at,ledger_id,created_at').order('created_at',{ascending:false}).limit(150);
 if(error)throw error;treasuryRequests=data??[];treasuryRequestsError='';
 }catch{treasuryRequestsError='Не удалось загрузить заявки из Discord. Обновите страницу.';}
 if(includeLedger){const {data,error}=await client.from('records').select('*').eq('kind','treasury').order('created_at',{ascending:false});if(!error)records=[...records.filter(r=>r.kind!=='treasury'),...data];}
 return old!==JSON.stringify(treasuryRequests)||oldError!==treasuryRequestsError||oldLedger!==JSON.stringify(records.filter(r=>r.kind==='treasury'));
}

export async function refresh(){
 discordRoster=null;discordRosterAt=null;discordRosterError='';treasuryRequests=[];treasuryRequestsError='';discordReports=[];discordReportsError='';discordContracts=[];discordContractsError='';
 if(!client){user={id:'demo'};profile={display_name:'Arseniy_Urusov',role:'owner'};const saved=localStorage.getItem(KEY);records=saved?JSON.parse(saved):seed();return;}
 const {data:{session},error}=await client.auth.getSession();if(error)throw error;user=session?.user;if(!user){records=[];profile=null;return;}
 const p=await client.from('profiles').select('*').eq('id',user.id).single();if(p.error)throw p.error;profile=p.data;
 const r=await client.from('records').select('*').order('created_at',{ascending:false});if(r.error)throw r.error;records=r.data;
 await refreshDiscordRoster();
 await refreshTreasury(false);
 await refreshDiscordReports();
 await refreshDiscordContracts();
}
export async function refreshDiscordRoster(){
 if(!client||!user||!['owner','deputy','member'].includes(profile?.role)){discordRoster=null;discordRosterAt=null;discordRosterError='';return;}
 try {
  const {data,error}=await client.functions.invoke('urusov-roster',{body:{}});
  if(error){
    let message='Не удалось загрузить состав Discord. Попробуйте обновить данные.';
    try{const b=await error.context?.json();if(b?.error&&typeof b.error==='string'&&b.error.length<180)message=b.error;}catch{}
    throw Error(message);
  }
  if(!Array.isArray(data?.members))throw Error('Discord вернул неверный список участников.');
  discordRoster=data.members;discordRosterAt=data.refreshedAt;discordRosterError='';
 }catch(err){discordRoster=null;discordRosterAt=null;discordRosterError=err.message||'Список Discord недоступен.';}
}
export async function refreshApplications(){
 if(!client||!user)return false;
 const {data,error}=await client.from('records').select('*').eq('kind','application').order('created_at',{ascending:false});if(error)throw error;
 const old=records.filter(r=>r.kind==='application');
 if(JSON.stringify(old)===JSON.stringify(data))return false;
 records=[...records.filter(r=>r.kind!=='application'),...data];return true;
}
export async function put(record){
 const existing=record.id&&records.find(r=>r.id===record.id&&r.kind==='application');
 if(client&&record.kind==='application'&&existing){
  const deciding=record.status!==existing.status;
  const patch=deciding?{status:record.status}:{data:record.data};
  let request=client.from('records').update(patch).eq('id',record.id);
  if(deciding)request=request.eq('status','pending');
  const {data,error}=await request.select('id').maybeSingle();if(error)throw error;if(!data){await refresh();throw Error('Заявка уже рассмотрена или недоступна.');}await refresh();return record;
 }
 const next={...record,id:record.id||crypto.randomUUID(),creator:record.creator||user.id,created_at:record.created_at||new Date().toISOString()};
 if(client){const {error}=await client.from('records').upsert(next);if(error)throw error;await refresh();}
 else {const updated=[...records.filter(r=>r.id!==next.id),next];localStorage.setItem(KEY,JSON.stringify(updated));records=updated;}
 return next;
}
export async function remove(id){if(client){const {error}=await client.from('records').delete().eq('id',id);if(error)throw error;}else localStorage.setItem(KEY,JSON.stringify(records.filter(r=>r.id!==id)));await refresh();}
export async function upload(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('Разрешены PNG, JPG и WebP до 5 МБ.');
 if(!client){if(file.size>1024*1024)throw Error('В деморежиме скриншот должен быть до 1 МБ. В общей базе — до 5 МБ.');return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,path:reader.result});reader.onerror=()=>reject(Error('Не удалось прочитать файл'));reader.readAsDataURL(file);});}
 const path=`${user.id}/${crypto.randomUUID()}.${file.type.split('/')[1]}`;const {error}=await client.storage.from('evidence').upload(path,file);if(error)throw error;return {name:file.name,path};
}
export async function fileUrl(file){if(!client)return file.path;const {data,error}=await client.storage.from('evidence').createSignedUrl(file.path,300);if(error)throw error;return data.signedUrl;}
