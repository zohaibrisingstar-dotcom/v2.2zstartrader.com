// Demo seed: creates 2 test users, 1 backup passkey, and a referred deposit request.
const PORT=process.env.PORT||3100,B='http://127.0.0.1:'+PORT;
const ADMIN=process.env.ADMIN_PASSWORD||'ZOH@IB112233SARWAR1',SAVEPW=process.env.SAVE_PASSWORD||'ZOH@IB112233SARWAR3';
const A={'x-admin-key':ADMIN};
async function call(m,p,body,h={}){const r=await fetch(B+p,{method:m,headers:{'Content-Type':'application/json',...h},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>({}))}}
(async()=>{
 await call('POST','/api/register',{name:'Demo Owner',email:'owner@demo.com',password:'demo1234'});
 let l=await call('POST','/api/login',{email:'owner@demo.com',password:'demo1234'});
 if(!l.j.token){console.log('Owner login failed:',l.j.message||l.s);return}
 const me=await call('GET','/api/referrals/me',null,{Authorization:'Bearer '+l.j.token});
 const code=me.j.referralCode;
 await call('POST','/api/register',{name:'Demo Friend',email:'friend@demo.com',password:'demo1234',ref:code});
 const f=await call('POST','/api/login',{email:'friend@demo.com',password:'demo1234'});
 const d=await call('POST','/api/deposit',{name:'Demo Friend',binanceUid:'555000111',amount:100,image:'demo'},{Authorization:'Bearer '+f.j.token});
 await call('POST','/api/admin/passkey-vault/bulk',{tier:'100',items:[{passkey:'DEMOKEY001',uid:'DEMOUID001'}],savePassword:SAVEPW},A);
 console.log('\nDEMO READY');
 console.log('Owner (referral link owner): owner@demo.com / demo1234');
 console.log('Friend (referred user):      friend@demo.com / demo1234');
 console.log('Deposit request:', d.s===201?'created (PENDING)':(d.j.message||d.s));
 console.log('Backup passkey: DEMOKEY001   UID: DEMOUID001');
 console.log('Admin: http://localhost:'+PORT+'/admin  ->  Deposits tab (password ...2222): approve with DEMOKEY001 / DEMOUID001');
})().catch(e=>console.log('Demo setup error (is the server running?):',e.message));
