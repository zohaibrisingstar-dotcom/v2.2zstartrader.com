// Load .env without external packages; hosting-panel environment variables take precedence.
try { const envPath=require('path').join(__dirname,'.env'); const envFs=require('fs'); if(envFs.existsSync(envPath)){ for(const line of envFs.readFileSync(envPath,'utf8').split(/\r?\n/)){ const m=line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/); if(m && process.env[m[1]]===undefined){ let value=m[2].trim(); if((value.startsWith('\"')&&value.endsWith('\"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1); process.env[m[1]]=value; } } } } catch(e) { console.error('Could not load .env:',e.message); }
// Z Star Trader - integrated local backend (Node.js built-ins only)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const webPush=require('./web-push');
const PORT=Number(process.env.PORT||3100), HOST='0.0.0.0';
if(!Number.isInteger(PORT)||PORT<1||PORT>65535)throw new Error('PORT must be a valid TCP port (1-65535).');
const DATA_DIR=path.resolve(__dirname,process.env.DATA_DIR||'.');try{fs.mkdirSync(DATA_DIR,{recursive:true})}catch{}
const DB_FILE=path.join(DATA_DIR,'data.json');
const IS_PRODUCTION=process.env.NODE_ENV==='production';
const ADMIN_PASSWORD=process.env.ADMIN_PASSWORD|| (IS_PRODUCTION ? '' : 'ZOH@IB112233SARWAR1');
if(IS_PRODUCTION && (!ADMIN_PASSWORD || ADMIN_PASSWORD.length<16)) throw new Error('Production startup blocked: set ADMIN_PASSWORD to a unique secret of at least 16 characters.');
function emptyDB(){return {users:[],deposits:[],withdrawals:[],referralWithdrawals:[],referralRewards:[],referralCommissions:[],vip:[],passkeyVault:[],sessions:{},pushSubscriptions:{},settings:{referralRewardPerVip:40,hourlyDemo:{enabled:false,lastRunAt:0,nextRunAt:0}}}}
function load(){
 if(!fs.existsSync(DB_FILE)){const fresh=emptyDB();fs.writeFileSync(DB_FILE,JSON.stringify(fresh,null,2));return fresh;}
 try{
  const x=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));
  if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Database root must be a JSON object.');
  for(const k of ['users','deposits','withdrawals','referralWithdrawals','referralRewards','referralCommissions','vip','passkeyVault'])if(!Array.isArray(x[k]))x[k]=[];
  if(!x.sessions||typeof x.sessions!=='object'||Array.isArray(x.sessions))x.sessions={};
  if(!x.pushSubscriptions||typeof x.pushSubscriptions!=='object'||Array.isArray(x.pushSubscriptions))x.pushSubscriptions={};
  if(!x.settings||typeof x.settings!=='object')x.settings={};
  if(!Number.isFinite(Number(x.settings.referralRewardPerVip)))x.settings.referralRewardPerVip=40;
  for(const u of x.users){if(!u.referralCode)u.referralCode=u.id;}
  return x;
 }catch(err){
  const backup=DB_FILE+'.bak';
  if(fs.existsSync(backup)){
   try{const x=JSON.parse(fs.readFileSync(backup,'utf8'));for(const k of ['users','deposits','withdrawals','referralWithdrawals','referralRewards','referralCommissions','vip','passkeyVault'])if(!Array.isArray(x[k]))x[k]=[];if(!x.sessions)x.sessions={};if(!x.pushSubscriptions||typeof x.pushSubscriptions!=='object'||Array.isArray(x.pushSubscriptions))x.pushSubscriptions={};console.error('WARNING: Main data.json was unreadable; loaded data.json.bak.');return x;}catch{}
  }
  throw new Error('Database file could not be read. It was NOT replaced to protect your saved users/deposits. Check data.json. Details: '+err.message);
 }
}
let db=load();if(!db.pushSubscriptions||typeof db.pushSubscriptions!=='object'||Array.isArray(db.pushSubscriptions))db.pushSubscriptions={};if(!Array.isArray(db.referralRewards))db.referralRewards=[];if(!Array.isArray(db.referralCommissions))db.referralCommissions=[];if(!db.settings)db.settings={referralRewardPerVip:40};if(!db.settings.hourlyDemo)db.settings.hourlyDemo={enabled:false,lastRunAt:0,nextRunAt:0};if(!Number.isFinite(Number(db.settings.referralRewardPerVip)))db.settings.referralRewardPerVip=40;for(const u of db.users)if(!u.referralCode)u.referralCode=u.id;
function save(){
 const tmp=DB_FILE+'.tmp',bak=DB_FILE+'.bak',content=JSON.stringify(db,null,2);
 fs.writeFileSync(tmp,content);
 if(fs.existsSync(DB_FILE))fs.copyFileSync(DB_FILE,bak);
 fs.renameSync(tmp,DB_FILE);
}

// Keep one stable VAPID key pair for this installation. The private key file is
// stored outside public assets and is explicitly blocked by the static server.
function loadVapidKeys(){
 const envPublic=String(process.env.VAPID_PUBLIC_KEY||'').trim();
 const envPrivate=String(process.env.VAPID_PRIVATE_KEY||'').trim();
 if(envPublic||envPrivate){
  if(!envPublic||!envPrivate)throw new Error('Set both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, or remove both to use the saved server key file.');
  const pub=webPush.fromB64url(envPublic);if(pub.length!==65||pub[0]!==4)throw new Error('VAPID_PUBLIC_KEY is invalid.');
  if(webPush.fromB64url(envPrivate).length!==32)throw new Error('VAPID_PRIVATE_KEY is invalid.');
  return {publicKey:envPublic,privateKey:envPrivate};
 }
 const keyFile=path.join(DATA_DIR,'push-vapid.json');
 if(fs.existsSync(keyFile)){
  const keys=JSON.parse(fs.readFileSync(keyFile,'utf8'));
  const pub=webPush.fromB64url(String(keys.publicKey||''));
  if(pub.length!==65||pub[0]!==4||webPush.fromB64url(String(keys.privateKey||'')).length!==32)throw new Error('Saved push-vapid.json is invalid. Restore the original file or configure VAPID keys in .env.');
  return {publicKey:keys.publicKey,privateKey:keys.privateKey};
 }
 const keys=webPush.generateVapidKeys();
 fs.writeFileSync(keyFile,JSON.stringify(keys,null,2),{mode:0o600,flag:'wx'});
 try{fs.chmodSync(keyFile,0o600)}catch{}
 console.log('Generated persistent Web Push VAPID keys at '+keyFile+' (keep this private file during backups).');
 return keys;
}
const VAPID_KEYS=loadVapidKeys();
const VAPID_SUBJECT=String(process.env.VAPID_SUBJECT||'https://v2zstartrader.com/').trim();
function validPushSubscription(subscription){
 if(!subscription||typeof subscription!=='object'||typeof subscription.endpoint!=='string'||subscription.endpoint.length>2048||!subscription.keys||typeof subscription.keys!=='object')return false;
 try{
  const u=new URL(subscription.endpoint);
  if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||!webPush.isTrustedPushHost(u.hostname))return false;
  const p=webPush.fromB64url(String(subscription.keys.p256dh||'')),a=webPush.fromB64url(String(subscription.keys.auth||''));
  return p.length===65&&p[0]===4&&a.length>=16&&a.length<=64;
 }catch{return false;}
}
async function sendPushToUser(userId,payload){
 const subs=Array.isArray(db.pushSubscriptions[userId])?db.pushSubscriptions[userId].slice():[];
 if(!subs.length)return {sent:0,failed:0};
 let sent=0,failed=0;const expired=new Set();
 await Promise.all(subs.map(async sub=>{
  try{
   const result=await webPush.sendNotification(sub,payload,VAPID_KEYS,VAPID_SUBJECT);
   if(result.ok)sent++;
   else if(result.status===404||result.status===410)expired.add(sub.endpoint);
   else {failed++;console.warn('Web Push service returned HTTP '+result.status+' for a saved device subscription.');}
  }catch(e){failed++;console.warn('Web Push delivery failed:',e.message);}
 }));
 if(expired.size){db.pushSubscriptions[userId]=(db.pushSubscriptions[userId]||[]).filter(x=>!expired.has(x.endpoint));if(!db.pushSubscriptions[userId].length)delete db.pushSubscriptions[userId];save();}
 return {sent,failed};
}

// Hourly demo credits: simulated USD only, not real earnings or cash.
// Every ACTIVE passkey earns its own tier rate. Passkey balances belong to that
// passkey's registered account; userSafe() displays the account total as the
// sum of all of that account's passkey balances (accumulatedBalance).
const HOURLY_DEMO_RATES={'100':0.11,'300':0.33,'500':0.55,'1000':1.10};
function runHourlyDemo(){
 const h=db.settings.hourlyDemo;if(!h||!h.enabled)return;
 const now=Date.now(),last=Number(h.lastRunAt||now),hours=Math.floor((now-last)/3600000);
 if(hours<1){h.nextRunAt=last+3600000;return;}
 let creditedPasskeys=0;const creditedAccounts=new Set();
 for(let n=0;n<hours;n++){
  for(const u of db.users){
   for(const p of (u.passkeys||[])){
    const tier=String(p.tier||'100'),amount=HOURLY_DEMO_RATES[tier];
    if(p.status!=='ACTIVE'||!amount)continue;
    const current=Number(p.balance||0);
    if(!Number.isFinite(current)||current<0)continue;
    p.balance=Number((current+amount).toFixed(2));
    creditedPasskeys++;creditedAccounts.add(u.id);
   }
  }
 }
 h.lastRunAt=last+hours*3600000;h.nextRunAt=h.lastRunAt+3600000;
 h.lastBatchAt=new Date(now).toISOString();h.lastBatchPasskeys=creditedPasskeys;
 h.lastBatchUsers=creditedAccounts.size;h.lastBatchHours=hours;save();
}
setInterval(()=>{try{runHourlyDemo()}catch(e){console.error('Hourly demo scheduler:',e)}},15000).unref();
function id(prefix){return prefix+'-'+Date.now().toString(36).toUpperCase()+'-'+crypto.randomBytes(3).toString('hex').toUpperCase()}
function hash(p,s){return crypto.scryptSync(String(p),s,64).toString('hex')}
function check(p,s,h){try{return crypto.timingSafeEqual(Buffer.from(hash(p,s),'hex'),Buffer.from(h,'hex'))}catch{return false}}
function send(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'});res.end(JSON.stringify(obj))}
function body(req){return new Promise((resolve,reject)=>{let d='';req.on('data',c=>{d+=c;if(d.length>8e6)reject(Error('Request too large'))});req.on('end',()=>{try{resolve(d?JSON.parse(d):{})}catch{reject(Error('Invalid JSON'))}})})}
function userSafe(u){const online=Object.values(db.sessions).some(s=>(s.userId||s)===u.id&&(!s.expiresAt||Date.now()<=s.expiresAt));const passkeys=(u.passkeys||[]).map(p=>({passkey:p.passkey,uid:p.uid,status:p.status,balance:Number(p.balance||0),tier:p.tier,withdrawalPasskeyUntil:p.withdrawalPasskeyUntil||null,vipUntil:p.vipUntil||null,vipStatus:p.vipStatus||'NONE'}));const deposits=db.deposits.filter(x=>x.userId===u.id),withdrawals=db.withdrawals.filter(x=>x.userId===u.id),referralWithdrawals=db.referralWithdrawals.filter(x=>x.userId===u.id),vip=db.vip.filter(x=>x.userId===u.id),rewards=db.referralRewards.filter(x=>x.userId===u.id||x.referrerUserId===u.id);return {id:u.id,name:u.name,email:u.email,profilePhoto:u.profilePhoto||'',status:u.status,createdAt:u.createdAt,referralCode:u.referralCode||u.id,referredBy:u.referredBy||'',referralBalance:Number(u.referralBalance||0),accumulatedBalance:Number(passkeys.reduce((n,p)=>n+Number(p.balance||0),0).toFixed(2)),simulatedBalance:Number(passkeys.reduce((n,p)=>n+Number(p.balance||0),0).toFixed(2)),sessionStatus:online?'ACTIVE':'INACTIVE',depositUsed:deposits.some(x=>x.status==='APPROVED')||passkeys.some(p=>p.status==='ACTIVE'),passkeys,withdrawalPasskeys:passkeys.filter(p=>p.status==='ACTIVE'&&Number(p.withdrawalPasskeyUntil)>Date.now()),serverNow:Date.now(),deposits,withdrawals,referralWithdrawals,vip,rewards,totalDeposits:deposits.reduce((n,x)=>n+Number(x.amount||0),0),totalWithdrawals:withdrawals.reduce((n,x)=>n+Number(x.amount||0),0),totalReferralWithdrawals:referralWithdrawals.filter(x=>x.status==='APPROVED').reduce((n,x)=>n+Number(x.amount||0),0),totalVipMembers:vip.length,activeVipMembers:vip.filter(x=>x.status==='ACTIVE').length,pendingVipMembers:vip.filter(x=>x.status==='PENDING').length}}
function auth(req){let t=(req.headers.authorization||'').replace(/^Bearer /,'');const s=db.sessions[t];if(!s)return null;if(s.expiresAt&&Date.now()>s.expiresAt){delete db.sessions[t];save();return null;}return s.userId||s;}
const VAULT_PASSWORD=process.env.VAULT_PASSWORD|| (IS_PRODUCTION?'':'ZOH@IB112233SARWAR2'),SAVE_PASSWORD=process.env.SAVE_PASSWORD|| (IS_PRODUCTION?'':'ZOH@IB112233SARWAR3'),VAULT_TIERS=['100','300','500','1000'],vaultTokens=new Map();let vaultFails=0,vaultLockUntil=0;
const TAB_PASSWORDS={users:process.env.TAB_PASSWORD_USERS,deposits:process.env.TAB_PASSWORD_DEPOSITS,withdrawals:process.env.TAB_PASSWORD_WITHDRAWALS,referralWithdrawals:process.env.TAB_PASSWORD_REFERRAL_WITHDRAWALS,vip:process.env.TAB_PASSWORD_VIP,accountDetails:process.env.TAB_PASSWORD_ACCOUNT_DETAILS,vault:process.env.TAB_PASSWORD_VAULT,vipSetup:process.env.TAB_PASSWORD_VIP_SETUP};let tabFails=0,tabLockUntil=0;
if(IS_PRODUCTION){for(const [key,value] of Object.entries({VAULT_PASSWORD,SAVE_PASSWORD,...Object.fromEntries(Object.entries(TAB_PASSWORDS).map(([k,v])=>['TAB_PASSWORD_'+k.toUpperCase(),v]))})){if(!value||String(value).length<16)throw new Error('Production startup blocked: set '+key+' to a unique secret of at least 16 characters.');}}
function findReferrerOf(u){return db.users.find(x=>x.id===(u.referredByUserId||'')||((u.referredBy||'')&&(x.referralCode===u.referredBy||x.id===u.referredBy)))}
function ensureCommission(u,r){const referrer=findReferrerOf(u);if(!referrer||referrer.id===u.id||db.referralCommissions.some(x=>x.depositId===r.id))return null;const c={id:id('RCM'),depositId:r.id,depositUserId:u.id,depositUserName:u.name,depositUserEmail:u.email,depositAmount:Number(r.amount||0),referrerUserId:referrer.id,referrerName:referrer.name,referrerEmail:referrer.email,referralCodeUsed:u.referredBy||'',status:'PENDING',createdAt:new Date().toISOString()};db.referralCommissions.push(c);return c}
function depStatusOf(c){const d=db.deposits.find(x=>x.id===c.depositId);return !d?'MISSING':d.status==='APPROVED'?'ACTIVE':d.status==='PENDING'?'PENDING':d.status==='REJECTED'?'REJECTED':String(d.status||'UNKNOWN')}
function referredMembersOf(ownerId){const seen=new Map();for(const c of db.referralCommissions){if(c.referrerUserId!==ownerId||c.status==='REJECTED')continue;const ds=depStatusOf(c);if(ds==='EXPIRED'&&c.status!=='APPROVED')continue;const active=c.status==='APPROVED'||ds==='ACTIVE';const dep=db.deposits.find(x=>x.id===c.depositId)||{};const du=db.users.find(x=>x.id===c.depositUserId);const pk=((du&&du.passkeys)||[]).find(p=>p.status==='ACTIVE');const uid=String((active?(dep.uid||(pk&&pk.uid)):'')||dep.binanceUid||'-').trim()||'-';const prev=seen.get(c.depositUserId);if(!prev||(active&&prev.status!=='ACTIVE'))seen.set(c.depositUserId,{uid,status:active?'ACTIVE':'INACTIVE',createdAt:c.createdAt||''})}return [...seen.values()]}
const VIP_THRESH=[5,30,50,135,200];
function vipLevelOf(userId){const n=referredMembersOf(userId).filter(m=>m.status==='ACTIVE').length;let l=0;VIP_THRESH.forEach((t,i)=>{if(n>=t)l=i+1});return l}
function safeEq(a,b){const x=crypto.createHash('sha256').update(String(a)).digest(),y=crypto.createHash('sha256').update(String(b)).digest();return crypto.timingSafeEqual(x,y)}
function vaultOk(req){const t=String(req.headers['x-vault-token']||''),e=t&&vaultTokens.get(t);if(!e)return false;if(Date.now()>e){vaultTokens.delete(t);return false}return true}
function admin(req){return req.headers['x-admin-key']===ADMIN_PASSWORD}
function refundPasskeyWithdrawal(r){if(!r.balanceDeducted||r.balanceRefunded)return;const h=findPassForUser(r.userId,r.balancePasskey||r.passkey);if(h){h.p.balance=Number((Number(h.p.balance||0)+Number(r.amount||0)).toFixed(2));r.balanceRefunded=true;r.refundedAt=new Date().toISOString()}}
function expireRecords(){
 // Financial requests (deposits, withdrawals, referral withdrawals and referral
 // commissions) never expire automatically. They remain pending until an admin
 // explicitly approves or rejects them. Only VIP review items keep their timer.
 const now=Date.now();let changed=false;
 for(const v of db.vip)if(v.status==='PENDING'&&v.expiresAt&&now>v.expiresAt){v.status='EXPIRED';changed=true;}
 for(const u of db.users)for(const p of u.passkeys){if(p.vipStatus==='ACTIVE'&&p.vipUntil&&now>p.vipUntil){p.vipStatus='EXPIRED';p.vipUntil=null;changed=true;}}
 if(changed)save();
}
function cleanChatImage(value){
 if(value===undefined||value===null||value==='')return '';
 const image=String(value),m=image.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!m||image.length>2200000)return null;
 const bytes=Buffer.from(m[2],'base64');
 if(!bytes.length||bytes.length>1600000||bytes.toString('base64')!==m[2])return null;
 return image;
}
function findPass(k){for(const u of db.users)for(const p of u.passkeys)if(p.passkey===k)return {u,p};return null}
function findPassForUser(userId,k){const u=db.users.find(x=>x.id===userId);if(!u)return null;const p=(u.passkeys||[]).find(x=>x.passkey===k);return p?{u,p}:null}
async function api(req,res,url){
 if(req.method==='OPTIONS')return send(res,204,{});
 let b={}; if(['POST','PUT','PATCH'].includes(req.method))try{b=await body(req)}catch(e){return send(res,400,{ok:false,message:e.message})}

 // Web Push notifications for private Admin Messenger replies.
 if(url==='/api/push/public-key'&&req.method==='GET')return send(res,200,{ok:true,publicKey:VAPID_KEYS.publicKey});
 if(url==='/api/push/subscribe'&&req.method==='POST'){
  const u=db.users.find(x=>x.id===auth(req));if(!u)return send(res,401,{ok:false,message:'Please login.'});
  const subscription=b.subscription;if(!validPushSubscription(subscription))return send(res,400,{ok:false,message:'This browser push subscription is invalid. Please enable notifications again.'});
  // A device endpoint is assigned to its currently logged-in account only.
  for(const [ownerId,list] of Object.entries(db.pushSubscriptions)){
   if(!Array.isArray(list))continue;
   db.pushSubscriptions[ownerId]=list.filter(x=>x.endpoint!==subscription.endpoint);
   if(!db.pushSubscriptions[ownerId].length)delete db.pushSubscriptions[ownerId];
  }
  const list=db.pushSubscriptions[u.id]||(db.pushSubscriptions[u.id]=[]);
  list.push({endpoint:subscription.endpoint,keys:{p256dh:subscription.keys.p256dh,auth:subscription.keys.auth},createdAt:new Date().toISOString()});
  while(list.length>5)list.shift();save();return send(res,200,{ok:true,message:'Notifications enabled for this device.'});
 }
 if(url==='/api/push/unsubscribe'&&req.method==='POST'){
  const u=db.users.find(x=>x.id===auth(req));if(!u)return send(res,401,{ok:false,message:'Please login.'});
  const endpoint=String(b.endpoint||'');const list=db.pushSubscriptions[u.id]||[];
  db.pushSubscriptions[u.id]=list.filter(x=>x.endpoint!==endpoint);if(!db.pushSubscriptions[u.id].length)delete db.pushSubscriptions[u.id];save();
  return send(res,200,{ok:true,message:'Notifications disabled for this device.'});
 }

 // Account-scoped profile photo and live support chat (merged from File 2).
 if(url==='/api/profile-photo'&&req.method==='POST'){
  const u=db.users.find(x=>x.id===auth(req));if(!u)return send(res,401,{ok:false,message:'Please login.'});
  const photo=String(b.photo||'');if(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)||photo.length>1500000)return send(res,400,{ok:false,message:'Choose a smaller PNG, JPEG or WebP image.'});
  u.profilePhoto=photo;save();return send(res,200,{ok:true,photo});
 }
 if(url==='/api/support-chat'&&(req.method==='GET'||req.method==='POST')){
  const u=db.users.find(x=>x.id===auth(req));if(!u)return send(res,401,{ok:false,message:'Please login.'});
  db.supportChat=db.supportChat||{};const msgs=db.supportChat[u.id]||(db.supportChat[u.id]=[]);
  let migrated=false;for(const m of msgs){if(!m.id){m.id=id('MSG');migrated=true;}if(m.from==='user'&&m.adminViewedAt===undefined){m.adminViewedAt=null;migrated=true;}}
  if(req.method==='POST'){
   const message=String(b.message||'').trim().slice(0,2000),image=cleanChatImage(b.image);
   if(image===null)return send(res,400,{ok:false,message:'Photo must be PNG, JPEG or WebP and no larger than 1.6 MB after compression.'});
   if(!message&&!image)return send(res,400,{ok:false,message:'Write a message or attach a photo.'});
   const item={id:id('MSG'),message,from:'user',time:Date.now(),adminViewedAt:null};if(image)item.image=image;msgs.push(item);save();
  }
  else if(migrated)save();
  return send(res,200,{ok:true,messages:msgs});
 }
 if(url==='/api/admin/support-chat/viewed'&&req.method==='POST'){
  if(!admin(req))return send(res,401,{ok:false,message:'Admin login required.'});
  db.supportChat=db.supportChat||{};const userId=String(b.userId||''),ids=Array.isArray(b.messageIds)?new Set(b.messageIds.map(String)):new Set();
  const u=db.users.find(x=>x.id===userId);if(!u)return send(res,404,{ok:false,message:'User conversation not found.'});
  const msgs=db.supportChat[userId]||[];let changed=0;
  for(const m of msgs){if(ids.has(String(m.id))&&m.from==='user'&&!m.adminViewedAt){m.adminViewedAt=new Date().toISOString();changed++;}}
  if(changed)save();return send(res,200,{ok:true,viewed:changed});
 }
 if(url==='/api/admin/support-chat'&&(req.method==='GET'||req.method==='POST')){
  if(!admin(req))return send(res,401,{ok:false,message:'Admin login required.'});
  db.supportChat=db.supportChat||{};
  if(req.method==='POST'){
   const u=db.users.find(x=>x.id===b.userId),message=String(b.message||'').trim().slice(0,2000),image=cleanChatImage(b.image);
   if(!u)return send(res,400,{ok:false,message:'Select a user conversation.'});
   if(image===null)return send(res,400,{ok:false,message:'Photo must be PNG, JPEG or WebP and no larger than 1.6 MB after compression.'});
   if(!message&&!image)return send(res,400,{ok:false,message:'Write a reply or attach a photo.'});
   const msgs=db.supportChat[u.id]||(db.supportChat[u.id]=[]),item={id:id('MSG'),message,from:'admin',time:Date.now()};if(image)item.image=image;msgs.push(item);save();
   // Do not include message text in the notification preview; it is private chat content.
   sendPushToUser(u.id,{title:'Z Star Trader',body:'Admin has replied to your private chat.',url:'/?openChat=1',tag:'zstar-admin-reply'}).catch(e=>console.warn('Web Push queue failed:',e.message));
  }
  let migrated=false;const threads=db.users.map(u=>{const messages=db.supportChat[u.id]||[];for(const m of messages){if(!m.id){m.id=id('MSG');migrated=true;}if(m.from==='user'&&m.adminViewedAt===undefined){m.adminViewedAt=null;migrated=true;}}return {id:u.id,name:u.name,email:u.email,messages,pendingCount:messages.filter(m=>m.from==='user'&&!m.adminViewedAt).length,latestAt:messages.length?Number(messages[messages.length-1].time||0):0};}).filter(t=>t.messages.length>0).sort((a,b)=>(b.pendingCount>0)-(a.pendingCount>0)||b.latestAt-a.latestAt);
  if(migrated)save();return send(res,200,{ok:true,threads,pendingTotal:threads.reduce((n,t)=>n+t.pendingCount,0)});
 }
 if(url==='/api/hourly-demo-status'&&req.method==='GET'){const h=db.settings.hourlyDemo||{};return send(res,200,{ok:true,enabled:!!h.enabled,nextRunAt:h.enabled?(h.nextRunAt||((h.lastRunAt||Date.now())+3600000)):0,serverTime:Date.now(),rates:HOURLY_DEMO_RATES,currency:'USD',notice:'Demo-only simulated USD balance credits; not real earnings or withdrawable funds.'});}
 if(url==='/api/referral-base'){const base='https://v2zstartrader.com';return send(res,200,{ok:true,base});}
 if(url==='/api/health')return send(res,200,{ok:true,service:'Z Star Trader Integrated Server',users:db.users.length,features:['register-login','passkey','deposit','withdrawal','referral-withdrawal','vip','private-chat','web-push-notifications']});
 if(url==='/api/register'&&req.method==='POST'){
  const name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase(),password=String(b.password||'');
  if(!name||!email||password.length<6)return send(res,400,{ok:false,message:'Name, email and password (6+ characters) are required.'});
  if(db.users.some(u=>u.email===email))return send(res,409,{ok:false,message:'This email is already registered. Please login.'});
  const suppliedRef=(/^[A-Za-z0-9_-]{1,80}$/.test(String(b.ref||'').trim())?String(b.ref).trim():''),referrer=db.users.find(x=>suppliedRef&&(x.referralCode===suppliedRef||x.id===suppliedRef||(x.passkeys||[]).some(pk=>String(pk.uid||'')===suppliedRef))),salt=crypto.randomBytes(16).toString('hex'),u={id:id('USR'),name,email,salt,passwordHash:hash(password,salt),status:'REGISTERED',passkeys:[],referralCode:id('REF'),referredBy:referrer?(referrer.referralCode||referrer.id):'',referredByUserId:referrer?referrer.id:'',referralBalance:0,createdAt:new Date().toISOString()};
  db.users.push(u);save();const token=crypto.randomBytes(32).toString('hex');db.sessions[token]={userId:u.id,expiresAt:Date.now()+30*24*60*60*1000};save();return send(res,201,{ok:true,token,user:userSafe(u),message:'Registration successful.'});
 }
 if(url==='/api/login'&&req.method==='POST'){
  const email=String(b.email||'').trim().toLowerCase(),u=db.users.find(x=>x.email===email);
  if(!u||!check(String(b.password||''),u.salt,u.passwordHash))return send(res,401,{ok:false,message:'Email or password is incorrect, or account is not registered.'});
  const token=crypto.randomBytes(32).toString('hex');db.sessions[token]={userId:u.id,expiresAt:Date.now()+30*24*60*60*1000};save();return send(res,200,{ok:true,token,user:userSafe(u),message:'Login successful.'});
 }
 if(url==='/api/vip/line'&&req.method==='GET'){
  expireRecords();if(!auth(req))return send(res,401,{ok:false,message:'Please login.'});
  const members=referredMembersOf(auth(req));
  const active=members.filter(m=>m.status==='ACTIVE').length;
  return send(res,200,{ok:true,members,total:members.length,active,inactive:members.length-active});
 }
 if(url==='/api/referrals/me'&&req.method==='GET'){
  expireRecords();const me=db.users.find(x=>x.id===auth(req));if(!me)return send(res,401,{ok:false,message:'Please login.'});
  const referredMembers=referredMembersOf(me.id),active=referredMembers.filter(m=>m.status==='ACTIVE').length,inac=referredMembers.length-active;
  return send(res,200,{ok:true,referralCode:me.referralCode||me.id,referralBalance:Number(Number(me.referralBalance||0).toFixed(2)),rewardPerVip:Number(db.settings.referralRewardPerVip||40),totalVipMembers:active+inac,activeVipMembers:active,inactiveVipMembers:inac,referredMembers});
 }
 if(url==='/api/me'&&req.method==='GET'){const uid=auth(req),u=db.users.find(x=>x.id===uid);return u?send(res,200,{ok:true,user:userSafe(u)}):send(res,401,{ok:false,message:'Please login.'})}
 if(url==='/api/auth/logout'&&req.method==='POST'){const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(token&&db.sessions[token]){delete db.sessions[token];save();}return send(res,200,{ok:true,message:'Logged out; server session marked inactive.'})}
 if(url==='/api/auth/passkey'&&req.method==='POST'){
  const accountId=auth(req),account=db.users.find(x=>x.id===accountId);
  if(!account)return send(res,401,{ok:false,message:'Please login to the correct registered account first.'});
  const requestedPasskey=String(b.passkey||'').trim();
  let hit=findPass(requestedPasskey);
  if(hit&&hit.u.id!==account.id)return send(res,403,{ok:false,message:'This passkey is permanently linked to a different registered account.'});
  if(!hit||hit.p.status!=='ACTIVE'){
   const v=db.passkeyVault.find(x=>x.passkey===requestedPasskey);
   if(!v)return send(res,403,{ok:false,message:'Passkey not found in the saved backup list.'});
   if(v.ownerUserId&&v.ownerUserId!==account.id)return send(res,403,{ok:false,message:'This passkey belongs to a different registered account.'});
   v.activations=v.activations||[];
   if(v.activations.some(a=>a.userId!==account.id))return send(res,403,{ok:false,message:'This passkey has already been assigned to a different registered account.'});
   if(v.activations.some(a=>a.userId===account.id))return send(res,409,{ok:false,message:'This passkey activation is already recorded for your account. Contact admin if it is missing from your dashboard.'});
   if(v.status!=='AVAILABLE'||v.activations.length>0)return send(res,409,{ok:false,message:'This passkey is not available for a new account.'});
   // A backup passkey can belong to exactly one registered account, regardless of the old dashboard-limit field.
   v.ownerUserId=account.id;v.ownerEmail=account.email;v.maxDashboards=1;
   const p={passkey:v.passkey,uid:v.uid,status:'ACTIVE',balance:0,tier:v.tier||'100',createdAt:new Date().toISOString(),ownerUserId:account.id,ownerEmail:account.email,vaultId:v.id};account.passkeys.push(p);v.activations.push({userId:account.id,email:account.email,activatedAt:new Date().toISOString()});v.status='LIMIT_REACHED';account.status='ACTIVE';save();hit={u:account,p};
  }
  return send(res,200,{ok:true,user:{uid:hit.p.uid,tier:hit.p.tier||'1',balance:hit.p.balance,status:hit.p.status,withdrawalPasskeyUntil:hit.p.withdrawalPasskeyUntil||null,vipUntil:hit.p.vipUntil||null,vipStatus:hit.p.vipStatus||'NONE'}});
 }
 if(url==='/api/deposit'&&req.method==='POST'){
  const uid=auth(req),u=db.users.find(x=>x.id===uid);if(!u)return send(res,401,{ok:false,message:'Login required.'});
  const r={id:id('DEP'),userId:u.id,accountId:u.id,accountEmail:u.email,email:u.email,name:String(b.name||u.name),binanceUid:String(b.binanceUid||''),amount:Number(b.amount||0),image:String(b.image||''),status:'PENDING',createdAt:new Date().toISOString()};
  if(!r.binanceUid||!r.amount||r.amount<=0)return send(res,400,{ok:false,message:'Binance UID and valid amount are required.'});
  if(u.passkeys.some(p=>p.status==='ACTIVE'))return send(res,409,{ok:false,message:'This account already has an active passkey. Deposit is disabled for this account.'});
  if(db.deposits.some(x=>x.userId===u.id&&['PENDING','APPROVED'].includes(x.status)))return send(res,409,{ok:false,message:'A deposit request already exists for this account. Only one deposit is allowed.'});
  db.deposits.push(r);ensureCommission(u,r);save();return send(res,201,{ok:true,request:r});
 }
 if(url==='/api/withdrawal'&&req.method==='POST'){
  const uid=auth(req),u=db.users.find(x=>x.id===uid);if(!u)return send(res,401,{ok:false,message:'Login required.'});
  const k=String(b.passkey||'').trim(),hit=findPass(k);if(!hit||hit.u.id!==u.id||hit.p.status!=='ACTIVE')return send(res,403,{ok:false,message:'An active passkey for this account is required.'});
  const r={id:id('WDR'),userId:u.id,email:u.email,passkey:k,uid:hit.p.uid,amount:Number(b.amount||0),details:String(b.details||''),status:'PENDING',createdAt:new Date().toISOString()};
  if(!Number.isFinite(r.amount)||r.amount<=0)return send(res,400,{ok:false,message:'Enter a valid withdrawal amount.'});
  if(r.amount>Number(hit.p.balance||0))return send(res,409,{ok:false,message:'Insufficient simulated balance.'});
  if(db.withdrawals.some(x=>x.userId===u.id&&x.passkey===k&&x.status==='PENDING'))return send(res,409,{ok:false,message:'A withdrawal request is already pending for this passkey.'});
  hit.p.balance=Number((Number(hit.p.balance||0)-r.amount).toFixed(2));r.balanceDeducted=true;r.balanceRefunded=false;r.balancePasskey=k;r.balanceAfter=hit.p.balance;
   db.withdrawals.push(r);save();return send(res,201,{ok:true,request:r,balance:hit.p.balance,message:'Withdrawal request sent to admin. The amount has been deducted from your simulated balance.'});
 }
 if(url==='/api/referral-withdrawal'&&req.method==='POST'){
  const userId=auth(req),u=db.users.find(x=>x.id===userId);if(!u)return send(res,401,{ok:false,message:'Login required.'});
  const name=String(b.name||'').trim(),binanceUid=String(b.binanceUid||'').trim(),binanceAddress=String(b.binanceAddress||'').trim(),amount=Number(b.amount);
  if(name.length<2||name.length>100)return send(res,400,{ok:false,message:'Enter your name.'});
  if(binanceUid.length<3||binanceUid.length>80)return send(res,400,{ok:false,message:'Enter a valid Binance UID.'});
  if(binanceAddress.length<12||binanceAddress.length>200)return send(res,400,{ok:false,message:'Enter a valid Binance wallet address.'});
  if(!Number.isFinite(amount)||amount<=0||amount>1000000000)return send(res,400,{ok:false,message:'Enter a valid withdrawal amount.'});
  if(amount>Number(u.referralBalance||0))return send(res,409,{ok:false,message:'Insufficient referral balance.'});
  if(db.referralWithdrawals.some(x=>x.userId===u.id&&x.status==='PENDING'))return send(res,409,{ok:false,message:'You already have a pending referral withdrawal request.'});
  const r={id:id('RWD'),type:'REFERRAL_WITHDRAWAL',userId:u.id,email:u.email,name,binanceUid,binanceAddress,amount,status:'PENDING',balanceDeducted:true,balanceRefunded:false,createdAt:new Date().toISOString()};
  u.referralBalance=Number((Number(u.referralBalance||0)-amount).toFixed(2));db.referralWithdrawals.push(r);save();return send(res,201,{ok:true,request:{id:r.id,status:r.status,amount:r.amount},referralBalance:u.referralBalance,message:'Referral withdrawal request sent to admin. The amount has been reserved from your referral balance.'});
 }
 if(url==='/api/admin/login'&&req.method==='POST')return b.password===ADMIN_PASSWORD?send(res,200,{ok:true,key:ADMIN_PASSWORD}):send(res,401,{ok:false,message:'Incorrect admin password.'});
 if(url.startsWith('/api/admin/')){
  if(!admin(req))return send(res,401,{ok:false,message:'Admin login required.'});
  let m;
  if(url==='/api/admin/data'&&req.method==='GET'){expireRecords();return send(res,200,{ok:true,settings:db.settings,users:db.users.map(u=>({...userSafe(u),vipLevel:vipLevelOf(u.id)})),vipLevelCounts:[1,2,3,4,5].map(l=>db.users.filter(u=>vipLevelOf(u.id)===l).length),deposits:db.deposits,withdrawals:db.withdrawals,referralWithdrawals:db.referralWithdrawals,referralRewards:db.referralRewards,referralCommissions:db.referralCommissions.map(c=>({...c,depositStatus:depStatusOf(c)})),vip:db.vip,passkeyVault:db.passkeyVault.map(v=>({...v,passkey:'********',activations:v.activations||[]}))});}
  if(url==='/api/admin/hourly-demo/status'&&req.method==='GET'){return send(res,200,{ok:true,hourlyDemo:db.settings.hourlyDemo||{enabled:false,lastRunAt:0,nextRunAt:0}});}
  if(url==='/api/admin/hourly-demo/start'&&req.method==='POST'){
   const h=db.settings.hourlyDemo||(db.settings.hourlyDemo={});if(!h.enabled){h.enabled=true;h.lastRunAt=Date.now();h.nextRunAt=h.lastRunAt+3600000;h.startedAt=new Date().toISOString();save();}
   return send(res,200,{ok:true,hourlyDemo:h,message:'Hourly simulated credits started. First credit is due after one full hour.'});
  }
  if(url==='/api/admin/hourly-demo/stop'&&req.method==='POST'){
   const h=db.settings.hourlyDemo||(db.settings.hourlyDemo={});h.enabled=false;h.nextRunAt=0;h.stoppedAt=new Date().toISOString();save();
   return send(res,200,{ok:true,hourlyDemo:h,message:'Hourly simulated credits stopped.'});
  }
  if(url==='/api/admin/vip-level/add-balance'&&req.method==='POST'){
   const level=Number(b.level),amount=Number(b.amount);
   if(![1,2,3,4,5].includes(level))return send(res,400,{ok:false,message:'Select a valid VIP level (1 to 5).'});
   if(!Number.isFinite(amount)||amount<=0||amount>1000000000)return send(res,400,{ok:false,message:'Enter a valid positive amount.'});
   let updatedPasskeys=0;const affectedUsers=new Set();
   for(const u of db.users){if(vipLevelOf(u.id)!==level)continue;for(const p of (u.passkeys||[])){if(p.status!=='ACTIVE')continue;const cur=Number(p.balance||0);if(!Number.isFinite(cur)||cur<0)continue;p.balance=Number((cur+amount).toFixed(2));updatedPasskeys++;affectedUsers.add(u.id)}}
   if(updatedPasskeys===0)return send(res,200,{ok:true,updatedUsers:0,updatedPasskeys:0,level,amount,message:'No users with an active passkey are at VIP '+level+' right now; no balances changed.'});
   save();return send(res,200,{ok:true,updatedUsers:affectedUsers.size,updatedPasskeys,level,amount,message:'Added to every active passkey of the users at VIP '+level+'.'});
  }
  if(url==='/api/admin/passkey-vault/add-tier-balance'&&req.method==='POST'){
   const tier=String(b.tier||'');const amount=Number(b.amount);
   if(!['100','300','500','1000'].includes(tier))return send(res,400,{ok:false,message:'Select a valid dashboard tier.'});
   if(!Number.isFinite(amount)||amount<=0||amount>1000000000)return send(res,400,{ok:false,message:'Enter a valid positive simulated balance amount.'});
   let updatedPasskeys=0;const affectedUsers=new Set();
   for(const u of db.users){for(const p of (u.passkeys||[])){
    if(p.status==='ACTIVE'&&String(p.tier||'100')===tier){
     const current=Number(p.balance||0);if(!Number.isFinite(current)||current<0)continue;
     p.balance=Number((current+amount).toFixed(2));updatedPasskeys++;affectedUsers.add(u.id);
    }
   }}
   if(updatedPasskeys===0)return send(res,200,{ok:true,updatedUsers:0,updatedPasskeys:0,tier,amount,message:'No active passkeys found for this dashboard tier; no balances changed.'});
   save();return send(res,200,{ok:true,updatedUsers:affectedUsers.size,updatedPasskeys,tier,amount,message:'Simulated balance added to all active passkeys in the selected tier.'});
  }
  if(url==='/api/admin/passkey-vault/unlock'&&req.method==='POST'){
   if(Date.now()<vaultLockUntil)return send(res,429,{ok:false,message:'Too many wrong attempts. Try again in '+Math.ceil((vaultLockUntil-Date.now())/60000)+' minute(s).'});
   if(!safeEq(b.password||'',VAULT_PASSWORD)){vaultFails++;if(vaultFails>=5){vaultFails=0;vaultLockUntil=Date.now()+5*60*1000;}return send(res,401,{ok:false,message:'Incorrect password.'});}
   vaultFails=0;const t=crypto.randomBytes(24).toString('hex');vaultTokens.set(t,Number.POSITIVE_INFINITY);
   return send(res,200,{ok:true,token:t,expiresInMs:0,manualLock:true});
  }
  if(url==='/api/admin/passkey-vault/lock'&&req.method==='POST'){vaultTokens.delete(String(req.headers['x-vault-token']||''));return send(res,200,{ok:true});}
  if(url==='/api/admin/passkey-vault/list'&&req.method==='POST'){
   if(!vaultOk(req))return send(res,403,{ok:false,message:'Locked. Enter the password.'});
   const tier=String(b.tier||'100'),counts={};for(const t of VAULT_TIERS)counts[t]={total:0,available:0,copied:0};
   for(const v of db.passkeyVault){const c=counts[String(v.tier||'100')];if(c){c.total++;if(v.status==='AVAILABLE')c.available++;if(v.copiedAt)c.copied++;}}
   const items=db.passkeyVault.filter(v=>String(v.tier||'100')===tier).map(v=>({id:v.id,passkey:v.passkey,uid:v.uid,tier:String(v.tier||'100'),status:v.status,used:(v.activations||[]).length>0,activatedBy:(v.activations||[]).map(x=>x.email).filter(Boolean),copiedAt:v.copiedAt||null,createdAt:v.createdAt}));
   return send(res,200,{ok:true,tier,counts,items});
  }
  if(url==='/api/admin/passkey-vault/copied'&&req.method==='POST'){
   if(!vaultOk(req))return send(res,403,{ok:false,message:'Locked. Enter the password.'});
   const v=db.passkeyVault.find(x=>x.id===b.id);if(!v)return send(res,404,{ok:false,message:'Backup passkey not found.'});
   v.copiedAt=b.copied===false?null:new Date().toISOString();save();return send(res,200,{ok:true,copiedAt:v.copiedAt});
  }
  if(url==='/api/admin/tab-check'&&req.method==='POST'){if(Date.now()<tabLockUntil)return send(res,429,{ok:false,message:'Too many wrong attempts. Try again in a few minutes.'});const tp=TAB_PASSWORDS[String(b.tab||'')];if(tp&&safeEq(b.password||'',tp)){tabFails=0;return send(res,200,{ok:true});}tabFails++;if(tabFails>=8){tabFails=0;tabLockUntil=Date.now()+5*60*1000;}return send(res,401,{ok:false,message:'Incorrect password.'});}
  if(url==='/api/admin/passkey-vault/save-check'&&req.method==='POST'){return safeEq(b.password||'',SAVE_PASSWORD)?send(res,200,{ok:true}):send(res,401,{ok:false,message:'Incorrect password.'});}
  if(url==='/api/admin/passkey-vault/bulk'&&req.method==='POST'){
   if(!safeEq(b.savePassword||'',SAVE_PASSWORD))return send(res,403,{ok:false,message:'Incorrect password to add passkeys.'});
   const tier=String(b.tier||'');if(!VAULT_TIERS.includes(tier))return send(res,400,{ok:false,message:'Choose a dashboard tier: 100, 300, 500 or 1000.'});
   const items=Array.isArray(b.items)?b.items:[];if(!items.length)return send(res,400,{ok:false,message:'Add at least one passkey and UID.'});if(items.length>2000)return send(res,400,{ok:false,message:'Maximum 2000 passkeys per save.'});
   const seen=new Set(),skipped=[];let added=0;
   items.forEach((it,i)=>{const passkey=String((it&&it.passkey)||'').trim(),uid=String((it&&it.uid)||'').trim(),line=i+1;let why='';
    if(passkey.length<6)why='passkey must be 6+ characters';else if(passkey.length>200||uid.length>100)why='too long';else if(!uid)why='UID missing';else if(seen.has(passkey))why='duplicate in this list';else if(findPass(passkey)||db.passkeyVault.some(v=>v.passkey===passkey))why='already exists';
    if(why){skipped.push({line,reason:why});return;}
    seen.add(passkey);db.passkeyVault.push({id:id('VLT'),passkey,uid,maxDashboards:1,tier,status:'AVAILABLE',activations:[],createdAt:new Date().toISOString()});added++;});
   if(added)save();
   return send(res,added?201:200,{ok:true,added,total:items.length,skipped:skipped.slice(0,50),skippedCount:skipped.length});
  }
  if(url==='/api/admin/passkey-vault'&&req.method==='POST'){if(!safeEq(b.savePassword||'',SAVE_PASSWORD))return send(res,403,{ok:false,message:'Incorrect password to add passkeys.'});const passkey=String(b.passkey||'').trim(),uid=String(b.uid||'').trim(),maxDashboards=1;if(passkey.length<6||!uid)return send(res,400,{ok:false,message:'Passkey (6+ characters) and UID are required.'});if(findPass(passkey)||db.passkeyVault.some(v=>v.passkey===passkey))return send(res,409,{ok:false,message:'This passkey already exists.'});const v={id:id('VLT'),passkey,uid,maxDashboards,tier:String(b.tier||'100'),status:'AVAILABLE',activations:[],createdAt:new Date().toISOString()};db.passkeyVault.push(v);save();return send(res,201,{ok:true,vault:v});}
  if((m=url.match(/^\/api\/admin\/passkey-vault\/([^/]+)$/))&&req.method==='DELETE'){const before=db.passkeyVault.length;db.passkeyVault=db.passkeyVault.filter(v=>v.id!==m[1]);if(before===db.passkeyVault.length)return send(res,404,{ok:false,message:'Backup passkey not found.'});save();return send(res,200,{ok:true});}
  if((m=url.match(/^\/api\/admin\/users\/([^/]+)$/))&&req.method==='DELETE'){
   const userId=m[1];const exists=db.users.some(u=>u.id===userId);if(!exists)return send(res,404,{ok:false,message:'User not found.'});
   db.users=db.users.filter(u=>u.id!==userId);db.deposits=db.deposits.filter(x=>x.userId!==userId);db.withdrawals=db.withdrawals.filter(x=>x.userId!==userId);db.vip=db.vip.filter(x=>x.userId!==userId);
   for(const [token,session] of Object.entries(db.sessions))if((session.userId||session)===userId)delete db.sessions[token];save();return send(res,200,{ok:true,message:'User, passkeys, deposits, withdrawals and VIP records deleted.'})
  }
  if(url==='/api/admin/settings/referral-reward'&&req.method==='POST'){const n=Number(b.amount);if(!Number.isFinite(n)||n<0||n>100000)return send(res,400,{ok:false,message:'Enter a valid reward amount from 0 to 100000.'});db.settings.referralRewardPerVip=Number(n.toFixed(2));save();return send(res,200,{ok:true,settings:db.settings});}
  if((m=url.match(/^\/api\/admin\/users\/([^/]+)\/referral-balance$/))&&req.method==='POST'){
   const u=db.users.find(x=>x.id===m[1]);if(!u)return send(res,404,{ok:false,message:'User not found.'});
   const n=Number(b.balance);if(!Number.isFinite(n)||n<0||n>1000000000)return send(res,400,{ok:false,message:'Invalid referral balance.'});u.referralBalance=Number(n.toFixed(2));save();return send(res,200,{ok:true});
  }
  if((m=url.match(/^\/api\/admin\/users\/([^/]+)\/balance$/))&&req.method==='POST'){
   const u=db.users.find(x=>x.id===m[1]),p=u&&u.passkeys.find(x=>x.passkey===b.passkey);if(!p)return send(res,404,{ok:false,message:'User/passkey not found.'});
   const n=Number(b.balance);if(!Number.isFinite(n)||n<0)return send(res,400,{ok:false,message:'Invalid balance.'});p.balance=n;save();return send(res,200,{ok:true});
  }
  if(url==='/api/admin/passkeys'&&req.method==='POST'){
   const u=db.users.find(x=>x.id===b.userId);if(!u)return send(res,404,{ok:false,message:'User not found.'});
   const k=String(b.passkey||'').trim(),uid=String(b.uid||'').trim();if(k.length<6||!uid)return send(res,400,{ok:false,message:'Passkey and UID are required.'});
   if(findPass(k))return send(res,409,{ok:false,message:'Passkey already exists.'});
   u.passkeys.push({passkey:k,uid,status:'ACTIVE',balance:Number(b.balance||0),tier:String(b.tier||'100'),createdAt:new Date().toISOString()});u.status='ACTIVE';save();return send(res,201,{ok:true});
  }
  if((m=url.match(/^\/api\/admin\/deposits\/([^/]+)\/reject$/))&&req.method==='POST'){
   const r=db.deposits.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Deposit request not found.'});
   if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This deposit request is no longer pending.'});
   r.status='REJECTED';r.rejectedAt=new Date().toISOString();save();
   return send(res,200,{ok:true,message:'Deposit request rejected. The request record remains in Admin history.'});
  }
  if((m=url.match(/^\/api\/admin\/deposits\/([^/]+)\/approve$/))&&req.method==='POST'){
   const r=db.deposits.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Request not found.'});if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This deposit request is no longer pending.'});if(db.deposits.some(x=>x.userId===r.userId&&x.status==='APPROVED'))return send(res,409,{ok:false,message:'This account already has an approved deposit.'});
   const k=String(b.passkey||'').trim(),uid=String(b.uid||'').trim();if(!k||!uid)return send(res,400,{ok:false,message:'Enter a saved backup passkey and its UID.'});
   const ownerId=r.accountId||r.userId;const u=db.users.find(x=>x.id===ownerId);if(!u||u.id!==r.userId||(r.accountEmail&&u.email!==r.accountEmail))return send(res,404,{ok:false,message:'Original deposit account could not be verified.'});
   if(u.passkeys.some(p=>p.status==='ACTIVE')||db.deposits.some(x=>x.userId===u.id&&x.status==='APPROVED'))return send(res,409,{ok:false,message:'This account already has an active passkey or approved deposit.'});
   const v=db.passkeyVault.find(x=>x.passkey===k&&x.uid===uid);
   if(!v)return send(res,404,{ok:false,message:'Passkey/UID pair is not saved in PASSKEY BACKUP.'});
   v.activations=v.activations||[];
   if(v.ownerUserId&&v.ownerUserId!==u.id)return send(res,409,{ok:false,message:'This backup passkey is already assigned to a different registered account.'});
   if(v.activations.some(a=>a.userId!==u.id)||v.activations.length>0)return send(res,409,{ok:false,message:'This backup passkey has already been used and cannot be assigned to another account.'});
   if(v.status!=='AVAILABLE')return send(res,409,{ok:false,message:'This backup passkey is not available.'});
   const now=new Date().toISOString();u.passkeys.push({passkey:v.passkey,uid:v.uid,status:'ACTIVE',balance:0,tier:v.tier||String(b.tier||'100'),createdAt:now,depositRequestId:r.id,ownerUserId:u.id,ownerEmail:u.email,vaultId:v.id});
   v.ownerUserId=u.id;v.ownerEmail=u.email;v.maxDashboards=1;v.activations.push({userId:u.id,email:u.email,activatedAt:now,source:'deposit-approval'});v.status='LIMIT_REACHED';
   u.status='ACTIVE';r.status='APPROVED';r.approvedAt=now;r.approvedForUserId=u.id;r.approvedForEmail=u.email;r.passkey=v.passkey;r.uid=v.uid;
   // Create one commission review item for the owner of the referral link used at registration.
   const commission=ensureCommission(u,r)||db.referralCommissions.find(x=>x.depositId===r.id)||null;
   save();return send(res,200,{ok:true,activatedFor:{userId:u.id,email:u.email},referralCommissionCreated:!!commission,referralCommission:commission,message:commission?'Deposit approved. The referral commission request is now ACTIVE for the referral-link owner.':'Deposit approved. No valid referral owner was linked to this registration.'});
  }
  if((m=url.match(/^\/api\/admin\/withdrawals\/([^/]+)\/passkey$/))&&req.method==='POST'){
   const r=db.withdrawals.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Withdrawal request not found.'});
   const k=String(b.passkey||'').trim();if(k.length<6)return send(res,400,{ok:false,message:'Enter a valid passkey (at least 6 characters).'});
   const hit=findPass(k);if(!hit||hit.u.id!==r.userId||hit.p.status!=='ACTIVE')return send(res,409,{ok:false,message:'This passkey is not active on the same user account.'});
   const oldKey=r.passkey;r.passkey=hit.p.passkey;r.uid=hit.p.uid;r.details=String(hit.p.tier||r.details||r.tier||'-');
   if(r.status==='APPROVED'){if(oldKey&&oldKey!==hit.p.passkey){const o=findPassForUser(r.userId,oldKey);if(o)o.p.withdrawalPasskeyUntil=null;}hit.p.withdrawalPasskeyUntil=Date.now()+30*60*1000;}
   for(const v of db.vip)if(v.withdrawalId===r.id){v.passkey=r.passkey;v.uid=r.uid;}
   save();return send(res,200,{ok:true,message:'Withdrawal passkey updated.'});
  }
  if((m=url.match(/^\/api\/admin\/withdrawals\/([^/]+)\/reject$/))&&req.method==='POST'){
   const r=db.withdrawals.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Request not found.'});
   if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This withdrawal is no longer pending.'});
   r.status='REJECTED';r.rejectedAt=new Date().toISOString();refundPasskeyWithdrawal(r);save();return send(res,200,{ok:true,message:'Withdrawal rejected and the amount was returned to the user simulated balance.'});
  }
  if((m=url.match(/^\/api\/admin\/withdrawals\/([^/]+)\/approve$/))&&req.method==='POST'){
   const r=db.withdrawals.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Request not found.'});
   if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This withdrawal is no longer pending.'});
   const hit=findPassForUser(r.userId,r.passkey);if(!hit||hit.p.status!=='ACTIVE')return send(res,404,{ok:false,message:'Linked active passkey not found for this account.'});
   const amount=Number(r.amount||0);if(!Number.isFinite(amount)||amount<=0)return send(res,400,{ok:false,message:'Invalid withdrawal amount.'});
   if(!r.balanceDeducted){const balance=Number(hit.p.balance||0);if(amount>balance)return send(res,409,{ok:false,message:'Insufficient simulated balance. Withdrawal was not approved.'});hit.p.balance=Number((balance-amount).toFixed(2));r.balanceDeducted=true;r.balanceRefunded=false;r.balancePasskey=r.passkey}
   hit.p.withdrawalPasskeyUntil=Date.now()+30*60*1000;r.status='APPROVED';r.approvedAt=new Date().toISOString();r.balanceAfter=hit.p.balance;
   const v={id:id('VIP'),userId:r.userId,email:r.email,passkey:r.passkey,uid:r.uid,withdrawalId:r.id,amount,status:'PENDING',createdAt:new Date().toISOString(),expiresAt:Date.now()+12*60*60*1000};db.vip.push(v);save();return send(res,200,{ok:true,balance:hit.p.balance,vip:v});
  }
  if((m=url.match(/^\/api\/admin\/vip\/([^/]+)\/(active|pending)$/))&&req.method==='POST'){
   const v=db.vip.find(x=>x.id===m[1]);if(!v)return send(res,404,{ok:false,message:'VIP request not found.'});
   // The VIP request is bound to the exact account and passkey that submitted
   // the withdrawal. Activate that same passkey and credit that same account.
   const hit=findPassForUser(v.userId,v.passkey);if(!hit)return send(res,404,{ok:false,message:'The passkey linked to this VIP request was not found.'});
   const credited=0,recipientEmail='',rewardRecord=null;
   v.status=m[2]==='active'?'ACTIVE':'PENDING';v.updatedAt=new Date().toISOString();
   hit.p.vipUntil=v.status==='ACTIVE'?Date.now()+12*60*60*1000:null;hit.p.vipStatus=v.status;
   save();return send(res,200,{ok:true,referralRewardAmount:credited,referralRewardedAt:v.referralRewardedAt||null,recipientEmail,referralRewardRecord:rewardRecord,alreadyRewarded:!!(v.referralRewardedAt&&credited===0)});
  }
  if((m=url.match(/^\/api\/admin\/referral-commissions\/([^/]+)\/approve$/))&&req.method==='POST'){
   const r=db.referralCommissions.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Referral commission request not found.'});if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This referral commission has already been reviewed.'});
   if(depStatusOf(r)!=='ACTIVE')return send(res,409,{ok:false,message:'First activate the referred deposit with its saved passkey and UID.'});
   const passkey=String(b.passkey||'').trim(),uid=String(b.uid||'').trim();
   if(!passkey||!uid)return send(res,400,{ok:false,message:'Enter the referred account passkey and UID before approving the commission.'});
   const referredPass=findPassForUser(r.depositUserId,passkey);
   if(!referredPass||referredPass.p.status!=='ACTIVE'||String(referredPass.p.uid||'').trim()!==uid)return send(res,409,{ok:false,message:'Passkey and UID do not match the ACTIVE referred user account.'});
   const amount=Number(b.amount);if(!Number.isFinite(amount)||amount<=0||amount>1000000)return send(res,400,{ok:false,message:'Enter a commission amount greater than 0 and up to 1000000.'});
   const referrer=db.users.find(x=>x.id===r.referrerUserId);if(!referrer)return send(res,404,{ok:false,message:'Referral-link owner account was not found.'});
   referrer.referralBalance=Number((Number(referrer.referralBalance||0)+amount).toFixed(2));r.status='APPROVED';r.commissionAmount=Number(amount.toFixed(2));r.creditedAt=new Date().toISOString();r.balanceAfter=referrer.referralBalance;
   db.referralRewards.push({id:id('RWD'),userId:referrer.id,referrerUserId:referrer.id,referrerEmail:referrer.email,referredUserId:r.depositUserId,referredEmail:r.depositUserEmail,email:referrer.email,amount:r.commissionAmount,creditedAt:r.creditedAt,creditType:'APPROVED_DEPOSIT_REFERRAL_COMMISSION',depositId:r.depositId,passkey,uid});save();return send(res,200,{ok:true,referralBalance:referrer.referralBalance,creditedAmount:r.commissionAmount,referrerEmail:referrer.email});
  }
  if((m=url.match(/^\/api\/admin\/referral-commissions\/([^/]+)\/reject$/))&&req.method==='POST'){
   const r=db.referralCommissions.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Referral commission request not found.'});if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This referral commission has already been reviewed.'});r.status='REJECTED';r.reviewedAt=new Date().toISOString();save();return send(res,200,{ok:true});
  }
  if((m=url.match(/^\/api\/admin\/referral-withdrawals\/([^/]+)\/(approve|reject)$/))&&req.method==='POST'){
   const r=db.referralWithdrawals.find(x=>x.id===m[1]);if(!r)return send(res,404,{ok:false,message:'Referral withdrawal request not found.'});
   if(r.status!=='PENDING')return send(res,409,{ok:false,message:'This referral withdrawal request is no longer pending.'});
   const owner=db.users.find(u=>u.id===r.userId);if(!owner)return send(res,404,{ok:false,message:'Original user account not found.'});if(m[2]==='approve'){if(!r.balanceDeducted){if(Number(owner.referralBalance||0)<Number(r.amount||0))return send(res,409,{ok:false,message:'Referral balance is no longer sufficient.'});owner.referralBalance=Number((Number(owner.referralBalance||0)-Number(r.amount)).toFixed(2));r.balanceDeducted=true;}r.status='APPROVED';}else{r.status='REJECTED';if(r.balanceDeducted&&!r.balanceRefunded){owner.referralBalance=Number((Number(owner.referralBalance||0)+Number(r.amount||0)).toFixed(2));r.balanceRefunded=true;r.refundedAt=new Date().toISOString();}}r.reviewedAt=new Date().toISOString();save();return send(res,200,{ok:true,referralBalance:owner.referralBalance});
  }
  return send(res,404,{ok:false,message:'Admin endpoint not found.'});
 }
 return send(res,404,{ok:false,message:'API endpoint not found.'});
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.json':'application/json'};
process.on('unhandledRejection',e=>console.error('Unhandled rejection:',e));
process.on('uncaughtException',e=>{console.error('Uncaught exception:',e);});
http.createServer(async(req,res)=>{
 const url=decodeURIComponent((req.url||'/').split('?')[0]);
 if(url.startsWith('/api/'))return Promise.resolve(api(req,res,url)).catch(e=>{console.error('API error on',url,e);if(!res.headersSent)send(res,500,{ok:false,message:IS_PRODUCTION?'Internal server error.':'Server error: '+(e&&e.message?e.message:e)});else res.end();});
 if(url==='/admin'||url==='/admin/')return serve(path.join(__dirname,'admin.html'),res);
 let rel=url==='/'?'/index.html':url, file=path.resolve(__dirname,'.'+rel);
 const root=path.resolve(__dirname);
 const relative=path.relative(root,file);
 if(relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative))return send(res,403,{ok:false});
 const base=path.basename(file).toLowerCase();
 const privateFiles=new Set(['server.js','data.json','data.json.bak','data.json.tmp','push-vapid.json','web-push.js','test-web-push.js','package.json','start.bat']);
 if(privateFiles.has(base)||base.startsWith('.env')||base.endsWith('.bak')||base.endsWith('.tmp'))return send(res,404,{ok:false,message:'Not found'});
 serve(file,res);
}).listen(PORT,HOST,()=>{console.log('\\nZ Star Trader running: http://localhost:'+PORT);console.log('Admin panel: http://localhost:'+PORT+'/admin');console.log('Environment: '+(IS_PRODUCTION?'production':'development')); console.log('Admin credentials are loaded from environment variables.');try{const ifs=require('os').networkInterfaces();Object.values(ifs).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal).forEach(i=>console.log('Network/IP link: http://'+i.address+':'+PORT));}catch(e){}console.log('LAN access: use this PC IP with port '+PORT+'\\n');});
function serve(file,res){fs.readFile(file,(e,d)=>{if(e){res.writeHead(404,{'X-Content-Type-Options':'nosniff'});return res.end('Not found')};const headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'SAMEORIGIN'};if(path.basename(file).toLowerCase()==='admin.html')headers['X-Robots-Tag']='noindex, nofollow';res.writeHead(200,headers);res.end(d)})}
