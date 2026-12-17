'use strict';
// Deploy ONLY on a trusted HTTPS server. Never expose service-account credentials to the browser.
const express=require('express');
const admin=require('firebase-admin');
const crypto=require('node:crypto');
const {canCreate,canManage,normalizedRole,validateNewUser,isActive}=require('./team-policy.cjs');
const emulators=Boolean(process.env.FIRESTORE_EMULATOR_HOST&&process.env.FIREBASE_AUTH_EMULATOR_HOST);
if(Boolean(process.env.FIRESTORE_EMULATOR_HOST)!==Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('Configura ambos emuladores o ninguno.');
if(emulators&&!/^demo-[a-z0-9-]+$/.test(process.env.GCLOUD_PROJECT||''))throw Error('El entorno local requiere un proyecto demo-.');
admin.initializeApp(emulators?{projectId:process.env.GCLOUD_PROJECT}:{credential:admin.credential.applicationDefault(),projectId:process.env.GCLOUD_PROJECT});
const db=admin.firestore(),auth=admin.auth(),app=express();
app.disable('x-powered-by');app.use(express.json({limit:'16kb'}));
app.use((req,res,next)=>{res.set('Cache-Control','no-store');next()});
const fail=(res,status,message)=>res.status(status).json({error:message});
async function verify(req,res,next){try{const token=/^Bearer (.+)$/.exec(req.get('authorization')||'')?.[1];if(!token)return fail(res,401,'Sesión requerida');const decoded=await auth.verifyIdToken(token,true);const snap=await db.collection('users').doc(decoded.uid).get();if(!snap.exists||snap.data().active===false||snap.data().status==='suspendido')return fail(res,403,'Cuenta no autorizada o suspendida');req.actor={...snap.data(),uid:decoded.uid};next()}catch(e){return fail(res,401,'Sesión inválida')}}
app.use('/api/team',verify);
app.get('/api/team/me',(req,res)=>res.json({uid:req.actor.uid,role:req.actor.role,name:req.actor.name||'',email:req.actor.email||'',folio:req.actor.folio||'',parentUid:req.actor.parentUid||'',rootBrokerUid:req.actor.rootBrokerUid||'',ancestorUids:Array.isArray(req.actor.ancestorUids)?req.actor.ancestorUids:[],active:req.actor.active!==false,status:req.actor.status||'activo'}));
app.get('/api/team/users',async(req,res)=>{try{const actor=req.actor,role=normalizedRole(actor.role);if(role==='vendedor')return res.json({users:[]});if(!['superadmin','administrador','broker','consultor'].includes(role))return fail(res,403,'Sin permiso para listar equipo');let query=db.collection('users');if(!['superadmin','administrador'].includes(role))query=query.where('ancestorUids','array-contains',actor.uid);const snap=await query.limit(250).get();const users=snap.docs.map(d=>({...d.data(),uid:d.id})).filter(x=>canManage(actor,x)).map(({uid,name,email,phone,role,folio,parentUid,parentName,rootBrokerUid,ancestorUids,status,active,createdAt})=>({uid,name,email,phone,role,folio,parentUid,parentName,rootBrokerUid,ancestorUids:Array.isArray(ancestorUids)?ancestorUids:[],status,active,createdAt}));return res.json({users})}catch(e){console.error('team list',e);return fail(res,500,'No se pudo consultar el equipo')}});
app.post('/api/team/users',async(req,res)=>{let created=null;try{const actor=req.actor,input=validateNewUser(req.body);
const global=['superadmin','administrador'].includes(normalizedRole(actor.role));
const parentId=typeof req.body?.parentUid==='string'?req.body.parentUid.trim():'';
if(parentId.includes('/')||parentId.length>128)return fail(res,400,'Superior inválido');
let parent=actor;
if(parentId&&parentId!==actor.uid){
 if(!global)return fail(res,403,'No puedes asignar otro superior');
 const snap=await db.collection('users').doc(parentId).get();
 if(!snap.exists)return fail(res,400,'El superior ya no existe');
 parent={...snap.data(),uid:snap.id};
}
if(!isActive(parent)||!canCreate(parent.role,input.role)||(input.role==='administrador'&&normalizedRole(actor.role)!=='superadmin'))return fail(res,403,'El rol no está permitido para el superior elegido');const tempPassword=crypto.randomBytes(48).toString('base64url')+'aA1!';created=await auth.createUser({email:input.email,displayName:input.name,password:tempPassword,emailVerified:false});const activationLink=await auth.generatePasswordResetLink(input.email);const parentAncestors=Array.isArray(parent.ancestorUids)?parent.ancestorUids:[];const ancestorUids=[...new Set([...parentAncestors,parent.uid])];let folio='';await db.runTransaction(async tx=>{const ref=db.collection('counters').doc('userFolio'),snapshot=await tx.get(ref), live=await tx.get(db.collection('users').doc(parent.uid));if(!live.exists||!isActive(live.data())||live.data().role!==parent.role||JSON.stringify(live.data().ancestorUids||[])!==JSON.stringify(parentAncestors))throw Error('El superior cambió; vuelve a intentar.');const seq=(snapshot.exists?Number(snapshot.data().value)||0:0)+1;folio=`USR-${String(seq).padStart(6,'0')}`;tx.set(ref,{value:seq},{merge:true});tx.create(db.collection('users').doc(created.uid),{name:input.name,email:input.email,phone:input.phone||'',role:input.role,folio,parentUid:parent.uid,parentName:parent.name||parent.email||parent.folio||'',rootBrokerUid:input.role==='broker'?created.uid:(parent.rootBrokerUid||(normalizedRole(parent.role)==='broker'?parent.uid:null)),ancestorUids,active:true,status:'activo',createdBy:actor.uid,createdAt:admin.firestore.FieldValue.serverTimestamp()});tx.create(db.collection('teamAudit').doc(),{action:'create',actorUid:actor.uid,targetUid:created.uid,role:input.role,folio,createdAt:admin.firestore.FieldValue.serverTimestamp()})});return res.status(201).json({uid:created.uid,folio,activationLink,warning:'Entrega el enlace solo al nuevo usuario. No se envía correo automáticamente.'});}catch(e){if(created){try{await auth.deleteUser(created.uid)}catch(cleanupError){console.error('User cleanup failed',created.uid,cleanupError)}}console.error('team create',e.code||e.message);return fail(res,e.code==='auth/email-already-exists'?409:400,'No se pudo crear el usuario. Revisa correo y permisos.')}});
app.post('/api/team/users/:uid/status',async(req,res)=>{try{const actor=req.actor,uid=req.params.uid,status=req.body?.status;if(!['activo','suspendido'].includes(status))return fail(res,400,'Estado inválido');if(uid===actor.uid)return fail(res,400,'No puedes suspender tu propia cuenta');const ref=db.collection('users').doc(uid),snap=await ref.get();if(!snap.exists)return fail(res,404,'Usuario no encontrado');const target={...snap.data(),uid};if(!canManage(actor,target)||normalizedRole(actor.role)===normalizedRole(target.role)&&normalizedRole(actor.role)!=='superadmin')return fail(res,403,'No puedes modificar este usuario');const change=()=>db.batch().set(ref,{status,active:status==='activo',updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true}).create(db.collection('teamAudit').doc(),{action:status,actorUid:actor.uid,targetUid:uid,createdAt:admin.firestore.FieldValue.serverTimestamp()}).commit();
if(status==='suspendido'){
 await change(); // Fail closed even for previously issued ID tokens.
 await auth.updateUser(uid,{disabled:true});
 await auth.revokeRefreshTokens(uid);
}else{
 await auth.updateUser(uid,{disabled:false});
 await change(); // Firestore access remains denied until this succeeds.
}
return res.json({ok:true,status});}catch(e){console.error('team status',e);return fail(res,500,'No se pudo cambiar el estado')}});
app.get('/api/team/health',(_req,res)=>res.json({ok:true}));
const port=Number(process.env.PORT||8080);if(require.main===module)app.listen(port,'127.0.0.1',()=>console.log(`Pepusco team API listening on localhost:${port}`));module.exports=app;
