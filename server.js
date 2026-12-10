const express=require('express'),admin=require('firebase-admin'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),crypto=require('crypto');
const PROJECT_ID=process.env.GOOGLE_CLOUD_PROJECT||process.env.FIREBASE_PROJECT_ID||'my-gym-14f9c';
let credential;try{const sa=process.env.FIREBASE_SERVICE_ACCOUNT?JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT):require('fs').existsSync(__dirname+'/serviceAccountKey.json')?require('./serviceAccountKey.json'):null;if(sa)credential=admin.credential.cert(sa)}catch(e){console.error('Service account config error:',e.message)}
admin.initializeApp({projectId:PROJECT_ID,...(credential?{credential}:{})});const db=admin.firestore();const C=n=>db.collection(n);
const list=async(c,f)=>(await(f?f(C(c)):C(c)).get()).docs.map(d=>({id:d.id,...d.data()}));
let SECRET=process.env.JWT_SECRET;
const today=()=>new Date().toISOString().slice(0,10),ym=()=>today().slice(0,7);
async function init(){
 if(!SECRET){const d=C('config').doc('secret'),s=await d.get();if(s.exists)SECRET=s.data().v;else{SECRET=crypto.randomBytes(32).toString('hex');await d.set({v:SECRET})}}
 if(!(await C('admins').limit(1).get()).size)await C('admins').add({username:'admin',phone:'',email:(process.env.ADMIN_EMAIL||'mygymwebapp@gmail.com').toLowerCase(),hash:bcrypt.hashSync(process.env.ADMIN_PASSWORD||'admin123',10)});
 if(!(await C('plans').limit(1).get()).size){for(const[name,months,price]of[['Monthly',1,1000],['Quarterly',3,2700],['Half-Yearly',6,5000],['Yearly',12,9000],['Custom',1,0]])await C('plans').add({name,months,price});
  for(const[name,description,price]of[['Cardio','Treadmills, cycles',0],['Weight Training','Free weights & machines',0],['Personal Trainer','One-to-one coaching',1500]])await C('services').add({name,description,price,enabled:1})}}
const app=express();
app.use((q,r,n)=>{r.set({'Access-Control-Allow-Origin':process.env.ALLOWED_ORIGIN||'*','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'});if(q.method==='OPTIONS')return r.sendStatus(204);n()});
app.use(express.json());const WEB=['index.html','backend.js','api-config.js','firebase-config.js','manifest.json','logo.png','logo-192.png'];
app.get('/',(q,r)=>r.sendFile(__dirname+'/index.html'));WEB.forEach(f=>app.get('/'+f,(q,r)=>r.sendFile(__dirname+'/'+f)));
const wrap=f=>(q,r)=>f(q,r).catch(e=>{console.error(e);r.status(400).json({error:e.message})});
const auth=role=>(q,r,n)=>{try{const t=jwt.verify((q.headers.authorization||'').slice(7),SECRET);if(role&&t.role!==role)return r.status(403).json({error:'Forbidden'});q.u=t;n()}catch{r.status(401).json({error:'Please log in'})}};
const A=auth('admin'),S=auth('student'),sign=o=>jwt.sign(o,SECRET,{expiresIn:'12h'});
const dec=(s,all)=>{const{hash,...x}=s,pays=all.filter(p=>p.student_id==s.id);
 const admPaid=pays.filter(p=>p.type=='Admission').reduce((a,p)=>a+p.amount,0),mPaid=pays.filter(p=>p.type=='Monthly'&&p.month==ym()).reduce((a,p)=>a+p.amount,0);
 const pend=Math.max(0,s.admission_fee-admPaid)+Math.max(0,s.monthly_fee-mPaid),st=pend<=0?'Paid':(admPaid+mPaid>0?'Partially Paid':'Unpaid'),d=new Date();
 return{...x,services:JSON.parse(s.services||'[]'),adm_paid:admPaid,pending:pend,pay_status:pend>0&&s.expiry_date<today()?'Overdue':st,next_due:new Date(Date.UTC(d.getFullYear(),d.getMonth()+(mPaid>=s.monthly_fee?1:0),1)).toISOString().slice(0,10)}};
const allPays=()=>list('payments'),byTs=(a,b)=>b.ts-a.ts;
app.post('/api/login',wrap(async(q,r)=>{const{role,id,password}=q.body;
 if(role=='admin'){let a=(await list('admins',c=>c.where('username','==',String(id)).limit(1)))[0];if(!a&&id)a=(await list('admins',c=>c.where('phone','==',String(id)).limit(1)))[0];if(!a&&id)a=(await list('admins',c=>c.where('email','==',String(id).trim().toLowerCase()).limit(1)))[0];
  if(!a||!bcrypt.compareSync(password||'',a.hash))throw Error('Invalid credentials');return r.json({token:sign({role:'admin',id:a.id}),role})}
 const p=await C('phones').doc(String(id)).get(),s=p.exists&&(await C('students').doc(p.data().sid).get()).data();
 if(!s||!bcrypt.compareSync(password||'',s.hash))throw Error('Invalid credentials');if(!s.active)throw Error('Account is inactive. Contact the gym.');
 r.json({token:sign({role:'student',id:p.data().sid}),role:'student'})}));
const genId=async()=>{for(;;){const id='MG'+String(crypto.randomInt(0,100000)).padStart(5,'0');try{await C('used_ids').doc(id).create({t:Date.now()});return id}catch(e){if(e.code!=6)throw e}}};
const rec=()=>'RC'+Date.now().toString().slice(-8)+crypto.randomInt(10,99);
const addPay=(sid,type,amount,month,date,method,ref,status)=>C('payments').add({receipt:rec(),student_id:sid,type,amount,month,date,method,ref:ref||'',status,ts:Date.now()});
const claimPhone=async(phone,sid)=>{try{await C('phones').doc(phone).create({sid})}catch(e){throw Error(e.code==6?'Phone number already registered':e.message)}};
app.post('/api/students',A,wrap(async(q,r)=>{const b=q.body;
 for(const k of['name','guardian','sex','phone','dob','address','emergency','plan','start_date','expiry_date'])if(!String(b[k]||'').trim())throw Error('Missing field: '+k);
 if(!/^\d{7,15}$/.test(b.phone))throw Error('Phone must be 7-15 digits');if((b.password||'').length<6)throw Error('Password must be 6+ characters');if(b.password!==b.confirm)throw Error('Passwords do not match');
 const id=await genId();await claimPhone(b.phone,id);
 try{await C('students').doc(id).set({name:b.name,guardian:b.guardian,sex:b.sex,phone:b.phone,dob:b.dob,address:b.address,emergency:b.emergency,notes:b.notes||'',admission_date:b.admission_date||today(),plan:b.plan,start_date:b.start_date,expiry_date:b.expiry_date,monthly_fee:+b.monthly_fee||0,admission_fee:+b.admission_fee||0,services:JSON.stringify(b.services||[]),active:b.active===0?0:1,hash:bcrypt.hashSync(b.password,10),ts:Date.now()});
 if(+b.amount_paid>0)await addPay(id,'Admission',+b.amount_paid,'',b.payment_date||today(),b.method||'Cash','',+b.amount_paid>=+b.admission_fee?'Paid':'Partial')}
 catch(e){await C('phones').doc(b.phone).delete();throw e}
 r.json({id})}));
app.get('/api/students',A,wrap(async(q,r)=>{const[s,p]=await Promise.all([list('students'),allPays()]);r.json(s.sort(byTs).map(x=>dec(x,p)))}));
app.put('/api/students/:id',A,wrap(async(q,r)=>{const b=q.body,ref=C('students').doc(q.params.id),cur=(await ref.get()).data();if(!cur)throw Error('Student not found');const u={};
 for(const k of['name','guardian','sex','dob','address','emergency','notes','plan','start_date','expiry_date'])if(k in b)u[k]=b[k];
 for(const k of['monthly_fee','admission_fee','active'])if(k in b)u[k]=+b[k];
 if(b.phone&&b.phone!=cur.phone){if(!/^\d{7,15}$/.test(b.phone))throw Error('Phone must be 7-15 digits');await claimPhone(b.phone,q.params.id);await C('phones').doc(cur.phone).delete();u.phone=b.phone}
 if(b.services)u.services=JSON.stringify(b.services);
 if(b.password){if(b.password.length<6)throw Error('Password must be 6+ characters');u.hash=bcrypt.hashSync(b.password,10)}
 await ref.update(u);r.json({ok:1})}));
app.delete('/api/students/:id',A,wrap(async(q,r)=>{const ref=C('students').doc(q.params.id),s=(await ref.get()).data();if(s)await C('phones').doc(s.phone).delete();await ref.delete();
 for(const n of await list('notifs',c=>c.where('student_id','==',q.params.id)))await C('notifs').doc(n.id).delete();r.json({ok:1})}));
for(const[t,cols]of[['plans',['name','months','price']],['services',['name','description','price','enabled']]]){
 const clean=b=>{const o={};cols.forEach(c=>{if(c in b)o[c]=['months','price','enabled'].includes(c)?+b[c]:String(b[c])});return o};
 app.get('/api/'+t,auth(),wrap(async(q,r)=>r.json(await list(t))));
 app.post('/api/'+t,A,wrap(async(q,r)=>{if(!q.body.name)throw Error('Name required');await C(t).add({enabled:1,...clean(q.body)});r.json({ok:1})}));
 app.put('/api/'+t+'/:id',A,wrap(async(q,r)=>{await C(t).doc(q.params.id).update(clean(q.body));r.json({ok:1})}));
 app.delete('/api/'+t+'/:id',A,wrap(async(q,r)=>{await C(t).doc(q.params.id).delete();r.json({ok:1})}))}
app.post('/api/payments',A,wrap(async(q,r)=>{const b=q.body,s=(await C('students').doc(String(b.student_id)).get()).data();if(!s)throw Error('Student not found');if(!(+b.amount>0))throw Error('Enter a valid amount');
 const type=b.type||'Monthly',st=+b.amount>=(type=='Monthly'?s.monthly_fee:s.admission_fee)?'Paid':'Partial';
 await addPay(b.student_id,type,+b.amount,b.month||ym(),b.date||today(),b.method||'Cash',b.ref,st);r.json({ok:1})}));
const withNames=async p=>{const n={};(await list('students')).forEach(s=>n[s.id]=s.name);return p.map(x=>({...x,student_name:n[x.student_id]||null}))};
app.get('/api/payments',A,wrap(async(q,r)=>r.json((await withNames(await allPays())).sort(byTs))));
app.get('/api/stats',A,wrap(async(q,r)=>{const[ss,p]=await Promise.all([list('students'),allPays()]),st=ss.map(s=>dec(s,p)),sum=t=>p.filter(x=>x.type==t).reduce((a,x)=>a+x.amount,0);
 const grp=(a,k,v)=>{const m={};a.forEach(x=>m[k(x)]=(m[k(x)]||0)+v(x));return Object.keys(m).sort().slice(-6).map(k=>({m:k,v:m[k]}))};
 r.json({total:st.length,active:st.filter(s=>s.active).length,inactive:st.filter(s=>!s.active).length,newAdm:st.filter(s=>s.admission_date.slice(0,7)==ym()).length,admFees:sum('Admission'),monthFees:sum('Monthly'),pending:st.reduce((a,s)=>a+s.pending,0),revenue:sum('Admission')+sum('Monthly'),
 income:grp(p,x=>x.date.slice(0,7),x=>x.amount),regs:grp(ss,x=>x.admission_date.slice(0,7),_=>1)})}));
app.post('/api/notifications',A,wrap(async(q,r)=>{const{target,title,body}=q.body;if(!title||!body)throw Error('Title and message required');
 for(const i of target=='all'?[null]:[].concat(target))await C('notifs').add({student_id:i,title,body,date:today(),ts:Date.now()});r.json({ok:1})}));
app.post('/api/admin/password',A,wrap(async(q,r)=>{if((q.body.password||'').length<6)throw Error('6+ characters');await C('admins').doc(q.u.id).update({hash:bcrypt.hashSync(q.body.password,10)});r.json({ok:1})}));
app.get('/api/me',S,wrap(async(q,r)=>{const s=(await C('students').doc(q.u.id).get()).data();r.json(dec({id:q.u.id,...s},await list('payments',c=>c.where('student_id','==',q.u.id)))) }));
app.get('/api/me/payments',S,wrap(async(q,r)=>r.json((await withNames(await list('payments',c=>c.where('student_id','==',q.u.id)))).sort(byTs))));
app.get('/api/me/notifications',S,wrap(async(q,r)=>r.json((await list('notifs')).filter(n=>!n.student_id||n.student_id==q.u.id).sort(byTs))));
init().then(()=>app.listen(process.env.PORT||8080,()=>console.log('MY GYM running'))).catch(e=>{console.error(e);process.exit(1)});
