// No-server mode: runs MY GYM directly on Firebase (Auth + Firestore). No Google Cloud / Cloud Run needed.
(function(){
const cfg=window.FIREBASE_CONFIG||{};
window.SERVERLESS=!!cfg.apiKey&&!/PASTE/.test(cfg.apiKey)&&!!window.firebase;
if(!window.SERVERLESS)return;
firebase.initializeApp(cfg);
const auth=firebase.auth(),db=firebase.firestore(),ADMIN=(window.ADMIN_EMAIL||'mygymwebapp@gmail.com').toLowerCase();
const C=n=>db.collection(n),list=async(c,f)=>(await(f?f(C(c)):C(c)).get()).docs.map(d=>({id:d.id,...d.data()}));
const today=()=>new Date().toISOString().slice(0,10),ym=()=>today().slice(0,7),byTs=(a,b)=>b.ts-a.ts;
const ready=new Promise(r=>{const u=auth.onAuthStateChanged(x=>{u();r(x)})});
const isAdmin=()=>auth.currentUser&&(auth.currentUser.email||'').toLowerCase()===ADMIN;
const needAdmin=async()=>{await ready;if(!isAdmin())throw Error('Please log in as admin')};
const mySid=async()=>{await ready;const u=auth.currentUser;if(!u)throw Error('Please log in');const d=await C('uids').doc(u.uid).get();if(!d.exists)throw Error('Student record not found');return d.data().sid};
const rec=()=>'RC'+Date.now().toString().slice(-8)+(10+Math.floor(Math.random()*90));
const addPay=(sid,type,amount,month,date,method,ref,status)=>C('payments').add({receipt:rec(),student_id:sid,type,amount,month,date,method,ref:ref||'',status,ts:Date.now()});
const dec=(s,all)=>{const{uid,...x}=s,pays=all.filter(p=>p.student_id==s.id);
 const admPaid=pays.filter(p=>p.type=='Admission').reduce((a,p)=>a+p.amount,0),mPaid=pays.filter(p=>p.type=='Monthly'&&p.month==ym()).reduce((a,p)=>a+p.amount,0);
 const pend=Math.max(0,s.admission_fee-admPaid)+Math.max(0,s.monthly_fee-mPaid),st=pend<=0?'Paid':(admPaid+mPaid>0?'Partially Paid':'Unpaid'),d=new Date();
 return{...x,services:JSON.parse(s.services||'[]'),adm_paid:admPaid,pending:pend,pay_status:pend>0&&s.expiry_date<today()?'Overdue':st,next_due:new Date(Date.UTC(d.getFullYear(),d.getMonth()+(mPaid>=s.monthly_fee?1:0),1)).toISOString().slice(0,10)}};
const withNames=async p=>{const n={};(await list('students')).forEach(s=>n[s.id]=s.name);return p.map(x=>({...x,student_name:n[x.student_id]||null}))};
async function seed(){if(!(await C('plans').limit(1).get()).size){for(const[name,months,price]of[['Monthly',1,1000],['Quarterly',3,2700],['Half-Yearly',6,5000],['Yearly',12,9000],['Custom',1,0]])await C('plans').add({name,months,price});
 for(const[name,description,price]of[['Cardio','Treadmills, cycles',0],['Weight Training','Free weights & machines',0],['Personal Trainer','One-to-one coaching',1500]])await C('services').add({name,description,price,enabled:1})}}
async function login(b){const id=String(b.id||'').trim(),pw=b.password||'';
 if(b.role=='admin'){const email=id.includes('@')?id:(id.toLowerCase()=='admin'?ADMIN:id);
  try{await auth.signInWithEmailAndPassword(email,pw)}catch{throw Error('Invalid credentials')}
  if(!isAdmin()){await auth.signOut();throw Error('Invalid credentials')}await seed();return{token:'fb',role:'admin'}}
 try{await auth.signInWithEmailAndPassword(id+'@mygym.app',pw)}catch{throw Error('Invalid credentials')}
 const sid=await mySid(),s=(await C('students').doc(sid).get()).data();
 if(!s||!s.active){await auth.signOut();throw Error('Account is inactive. Contact the gym.')}return{token:'fb',role:'student'}}
async function genId(){for(;;){const id='MG'+String(Math.floor(Math.random()*100000)).padStart(5,'0'),r=C('used_ids').doc(id);
 if(await db.runTransaction(async t=>{if((await t.get(r)).exists)return false;t.set(r,{t:Date.now()});return true}))return id}}
async function addStudent(b){for(const k of['name','guardian','sex','phone','dob','address','emergency','plan','start_date','expiry_date'])if(!String(b[k]||'').trim())throw Error('Missing field: '+k);
 if(!/^\d{7,15}$/.test(b.phone))throw Error('Phone must be 7-15 digits');if((b.password||'').length<6)throw Error('Password must be 6+ characters');if(b.password!==b.confirm)throw Error('Passwords do not match');
 const pr=C('phones').doc(b.phone);if((await pr.get()).exists)throw Error('Phone number already registered');
 const id=await genId(),sec=firebase.apps.find(a=>a.name=='sec')||firebase.initializeApp(cfg,'sec');let uid;
 try{uid=(await sec.auth().createUserWithEmailAndPassword(b.phone+'@mygym.app',b.password)).user.uid;await sec.auth().signOut()}
 catch(e){throw Error(e.code=='auth/email-already-in-use'?'Phone number already registered':e.message)}
 await C('students').doc(id).set({uid,name:b.name,guardian:b.guardian,sex:b.sex,phone:b.phone,dob:b.dob,address:b.address,emergency:b.emergency,notes:b.notes||'',admission_date:b.admission_date||today(),plan:b.plan,start_date:b.start_date,expiry_date:b.expiry_date,monthly_fee:+b.monthly_fee||0,admission_fee:+b.admission_fee||0,services:JSON.stringify(b.services||[]),active:b.active===0?0:1,ts:Date.now()});
 await C('uids').doc(uid).set({sid:id});await pr.set({sid:id});
 if(+b.amount_paid>0)await addPay(id,'Admission',+b.amount_paid,'',b.payment_date||today(),b.method||'Cash','',+b.amount_paid>=+b.admission_fee?'Paid':'Partial');return{id}}
async function editStudent(id,b){const ref=C('students').doc(id),cur=(await ref.get()).data();if(!cur)throw Error('Student not found');const u={};
 for(const k of['name','guardian','sex','dob','address','emergency','notes','plan','start_date','expiry_date'])if(k in b)u[k]=b[k];
 for(const k of['monthly_fee','admission_fee','active'])if(k in b)u[k]=+b[k];
 if(b.phone&&b.phone!=cur.phone)throw Error('Changing the phone number is not supported without a server');
 if(b.password)throw Error('Changing a student password is not supported without a server. Student can use "Forgot password" later or be re-registered.');
 if(b.services)u.services=JSON.stringify(b.services);await ref.update(u);return{ok:1}}
async function delStudent(id){const ref=C('students').doc(id),s=(await ref.get()).data();
 if(s){await C('phones').doc(s.phone).delete();if(s.uid)await C('uids').doc(s.uid).delete()}await ref.delete();
 for(const n of await list('notifs',c=>c.where('student_id','==',id)))await C('notifs').doc(n.id).delete();return{ok:1}}
const cols={plans:['name','months','price'],services:['name','description','price','enabled']};
const clean=(t,b)=>{const o={};cols[t].forEach(c=>{if(c in b)o[c]=['months','price','enabled'].includes(c)?+b[c]:String(b[c])});return o};
async function stats(){const[ss,p]=await Promise.all([list('students'),list('payments')]),st=ss.map(s=>dec(s,p)),sum=t=>p.filter(x=>x.type==t).reduce((a,x)=>a+x.amount,0);
 const grp=(a,k,v)=>{const m={};a.forEach(x=>m[k(x)]=(m[k(x)]||0)+v(x));return Object.keys(m).sort().slice(-6).map(k=>({m:k,v:m[k]}))};
 return{total:st.length,active:st.filter(s=>s.active).length,inactive:st.filter(s=>!s.active).length,newAdm:st.filter(s=>s.admission_date.slice(0,7)==ym()).length,admFees:sum('Admission'),monthFees:sum('Monthly'),pending:st.reduce((a,s)=>a+s.pending,0),revenue:sum('Admission')+sum('Monthly'),income:grp(p,x=>x.date.slice(0,7),x=>x.amount),regs:grp(ss,x=>x.admission_date.slice(0,7),_=>1)}}
window.serverlessApi=async function(p,m,b){b=b||{};const[a,id]=p.split('/');
 try{
 if(p=='login')return await login(b);
 if(a=='me'){const sid=await mySid();
  if(!id){const s=(await C('students').doc(sid).get()).data();return dec({id:sid,...s},await list('payments',c=>c.where('student_id','==',sid)))}
  if(id=='payments'){const me=(await C('students').doc(sid).get()).data()||{},pp=await list('payments',c=>c.where('student_id','==',sid));return pp.map(x=>({...x,student_name:me.name||null})).sort(byTs)}
  if(id=='notifications'){const x=[...await list('notifs',c=>c.where('student_id','==',null)),...await list('notifs',c=>c.where('student_id','==',sid))];return x.sort(byTs)}}
 if((a=='plans'||a=='services')&&m=='GET'){await ready;if(!auth.currentUser)throw Error('Please log in');return await list(a)}
 await needAdmin();
 if(a=='students'){if(m=='POST')return await addStudent(b);if(m=='PUT')return await editStudent(id,b);if(m=='DELETE')return await delStudent(id);
  const[s,pp]=await Promise.all([list('students'),list('payments')]);return s.sort(byTs).map(x=>dec(x,pp))}
 if(a=='plans'||a=='services'){if(m=='POST'){if(!b.name)throw Error('Name required');await C(a).add({enabled:1,...clean(a,b)})}
  else if(m=='PUT')await C(a).doc(id).update(clean(a,b));else if(m=='DELETE')await C(a).doc(id).delete();return{ok:1}}
 if(a=='payments'){if(m=='POST'){const s=(await C('students').doc(String(b.student_id)).get()).data();if(!s)throw Error('Student not found');if(!(+b.amount>0))throw Error('Enter a valid amount');
   const type=b.type||'Monthly',st=+b.amount>=(type=='Monthly'?s.monthly_fee:s.admission_fee)?'Paid':'Partial';await addPay(b.student_id,type,+b.amount,b.month||ym(),b.date||today(),b.method||'Cash',b.ref,st);return{ok:1}}
  return(await withNames(await list('payments'))).sort(byTs)}
 if(a=='stats')return await stats();
 if(a=='notifications'){if(!b.title||!b.body)throw Error('Title and message required');for(const i of b.target=='all'?[null]:[].concat(b.target))await C('notifs').add({student_id:i,title:b.title,body:b.body,date:today(),ts:Date.now()});return{ok:1}}
 throw Error('Not found: '+p)
 }catch(e){throw Error(e.code=='permission-denied'?'Permission denied. Publish the Firestore rules from firestore.rules.':e.message)}};
})();
