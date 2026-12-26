import { createClient } from '@supabase/supabase-js';
import { seed } from './model.js';
export const client=import.meta.env.VITE_SUPABASE_URL&&import.meta.env.VITE_SUPABASE_ANON_KEY?createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY):null;
const KEY='urusov-demo-v1';
export let records=[],user=null,profile=null;
export let discordRoster=null,discordRosterAt=null,discordRosterError='';
export const isDemo=!client;
export async function refresh(){
 discordRoster=null;discordRosterAt=null;discordRosterError='';
 if(!client){user={id:'demo'};profile={display_name:'Arseniy_Urusov',role:'owner'};const saved=localStorage.getItem(KEY);records=saved?JSON.parse(saved):seed();return;}
 const {data:{session},error}=await client.auth.getSession();if(error)throw error;user=session?.user;if(!user){records=[];profile=null;return;}
 const p=await client.from('profiles').select('*').eq('id',user.id).single();if(p.error)throw p.error;profile=p.data;
 const r=await client.from('records').select('*').order('created_at',{ascending:false});if(r.error)throw r.error;records=r.data;
 await refreshDiscordRoster();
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
export async function put(record){
 if(client&&record.creator===null&&record.kind==='application'&&record.data?.source==='discord'){
  const {data,error}=await client.from('records').update({data:record.data,status:record.status}).eq('id',record.id).select('id').single();if(error||!data)throw error||Error('Не удалось обновить заявку.');await refresh();return record;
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
