'use strict';
// Read-only preflight; never modifies Firestore. Run after taking a verified backup.
const admin=require('firebase-admin');
async function main(){
 const [, , project, confirmation]=process.argv;
 const emulator=process.env.FIRESTORE_EMULATOR_HOST;
 if(!project||(!emulator&&confirmation!=='--confirm-live-read')||(emulator&&!project.startsWith('demo-')))
  throw Error('Uso: node plan-ownership.cjs PROJECT_ID [--confirm-live-read]. Emulador: solamente demo-.');
 admin.initializeApp(emulator?{projectId:project}:{projectId:project,credential:admin.credential.applicationDefault()});
 const db=admin.firestore(),by={};
 for(const n of ['users','crmContacts','crmActivities','operations','collections','collectionPayments','documents']){
   const snap=await db.collection(n).select(...({
     users:['ancestorUids','active','role'],
     crmContacts:['ownerUid','teamPath'],
     crmActivities:['ownerUid','teamPath','contactId'],
     operations:['ownerUid','teamPath','contactId'],
     collections:['ownerUid','teamPath','operationId','contactId'],
     collectionPayments:['ownerUid','teamPath','accountId','operationId'],
     documents:['ownerUid','teamPath','operationId']
   }[n])).get();
   by[n]=new Map(snap.docs.map(d=>[d.id,d.data()]));
 }
 const problems=[],proposed=[],canonical={};
 const review=(collection,id,reason)=>problems.push({collection,id,reason});
 for(const [id,x] of by.users)if(typeof x.active!=='boolean'||!Array.isArray(x.ancestorUids))review('users',id,'perfil sin active o ancestorUids explícitos');
 const layers=[
   ['crmContacts',null,null],['crmActivities','crmContacts','contactId'],['operations','crmContacts','contactId'],
   ['collections','operations','operationId'],['collectionPayments','collections','accountId'],['documents','operations','operationId']
 ];
 for(const [n,parent,key] of layers){
   canonical[n]=new Map();
   for(const [id,d] of by[n]){
     let expected;
     if(parent)expected=canonical[parent].get(d[key]);
     else{
       const u=by.users.get(d.ownerUid);
       if(u&&Array.isArray(u.ancestorUids))expected={ownerUid:d.ownerUid,teamPath:[...u.ancestorUids,d.ownerUid]};
     }
     if(!expected){review(n,id,parent?'sin vínculo verificable con '+parent:'sin responsable verificable');continue;}
     canonical[n].set(id,expected);
     const patch={};
     if(d.ownerUid!==expected.ownerUid)patch.ownerUid=expected.ownerUid;
     if(JSON.stringify(d.teamPath)!==JSON.stringify(expected.teamPath))patch.teamPath=expected.teamPath;
     const operation=n==='collections'&&by.operations.get(d.operationId);
     if(operation&&d.contactId!==operation.contactId&&operation.contactId)patch.contactId=operation.contactId;
     const account=n==='collectionPayments'&&by.collections.get(d.accountId);
     if(account&&d.operationId!==account.operationId&&account.operationId)patch.operationId=account.operationId;
     if(Object.keys(patch).length)proposed.push({collection:n,id,reviewBeforeWriting:patch});
   }
 }
 console.log(JSON.stringify({mode:'read-only',project,counts:Object.fromEntries(Object.entries(by).map(([k,v])=>[k,v.size])),proposed,problems},null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
