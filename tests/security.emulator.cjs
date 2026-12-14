// Run with Firestore Emulator only; never connects to the production project.
const fs=require('node:fs');const path=require('node:path');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,updateDoc,getDoc,getDocs,collection,serverTimestamp}=require('firebase/firestore');
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-kabinet-roles',firestore:{host:'127.0.0.1',port:8080,rules:fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8')}});
 const owner=env.authenticatedContext('yBHHkxuh4OSboz1gGOtZFqmfVHE3').firestore();
 const worker=env.authenticatedContext('worker',{email:'worker@example.com',email_verified:true}).firestore();
 const other=env.authenticatedContext('other',{email:'other@example.com',email_verified:true}).firestore();
 const unverified=env.authenticatedContext('unverified',{email:'u@example.com',email_verified:false}).firestore();
 const request={name:'Worker',email:'worker@example.com',status:'pending',updatedAt:serverTimestamp()};
 try {
  await assertFails(setDoc(doc(unverified,'adminRequests','unverified'),{...request,email:'u@example.com'}));
  await assertFails(setDoc(doc(worker,'adminRequests','worker'),{...request,status:'approved'}));
  await assertSucceeds(setDoc(doc(worker,'adminRequests','worker'),request));
  await assertFails(updateDoc(doc(worker,'adminRequests','worker'),{status:'approved',updatedAt:serverTimestamp()}));
  await assertFails(getDoc(doc(other,'adminRequests','worker')));
  await assertSucceeds(getDocs(collection(owner,'adminRequests')));
  await assertSucceeds(updateDoc(doc(owner,'adminRequests','worker'),{status:'approved',updatedAt:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(worker,'schedules','2026-10'),{employees:[],banquets:{}}));
  await assertSucceeds(setDoc(doc(other,'adminRequests','other'),{...request,email:'other@example.com'}));
  await assertFails(updateDoc(doc(worker,'adminRequests','other'),{status:'approved',updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(worker,'adminRequests','yBHHkxuh4OSboz1gGOtZFqmfVHE3'),request));
  await assertSucceeds(updateDoc(doc(owner,'adminRequests','worker'),{status:'revoked',updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(worker,'schedules','2026-10'),{employees:[],banquets:{}}));
  await assertSucceeds(setDoc(doc(owner,'employeeAccess','e1'),{uid:'other'}));
  await assertSucceeds(setDoc(doc(owner,'employeeAccess','e2'),{uid:'worker'}));
  await assertSucceeds(setDoc(doc(other,'availability','2026-10','employees','e1'),{days:[1],updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(worker,'availability','2026-10','employees','e1'),{days:[2],updatedAt:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(worker,'availability','2026-10','employees','e2'),{days:[3],updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(worker,'availability','2026-10','employees','e2'),{days:[4,32],updatedAt:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(worker,'adminRequests','worker'),request));
  await assertFails(setDoc(doc(worker,'schedules','2026-10'),{employees:[],banquets:{}}));

  // A viewer cannot bypass approval by self-creating viewerAccess.
  const viewer=env.authenticatedContext('viewer',{email:'viewer@example.com',email_verified:true}).firestore();
  await assertSucceeds(setDoc(doc(viewer,'viewerAccess','viewer'),{role:'viewer'}));
  await assertFails(getDoc(doc(viewer,'schedules','2026-10')));
  await assertSucceeds(setDoc(doc(viewer,'userDirectory','viewer'),{name:'Viewer',email:'viewer@example.com',role:'viewer',status:'pending'}));
  await assertFails(getDoc(doc(viewer,'schedules','2026-10')));
  await assertSucceeds(updateDoc(doc(owner,'userDirectory','viewer'),{status:'approved'}));
  await assertSucceeds(getDoc(doc(viewer,'schedules','2026-10')));
  await assertSucceeds(getDocs(collection(viewer,'employeeAvatars')));
  // Presence is self-writable but other users' activity is owner-only.
  await assertSucceeds(setDoc(doc(worker,'presence','worker'),{lastSeen:serverTimestamp()}));
  await assertSucceeds(getDoc(doc(worker,'presence','worker')));
  await assertSucceeds(getDoc(doc(owner,'presence','worker')));
  await assertSucceeds(getDocs(collection(owner,'presence')));
  await assertFails(getDoc(doc(other,'presence','worker')));
  await assertFails(getDocs(collection(other,'presence')));
  await assertFails(setDoc(doc(other,'presence','worker'),{lastSeen:serverTimestamp()}));
  await assertFails(setDoc(doc(worker,'presence','worker'),{lastSeen:serverTimestamp(),admin:true}));
  const guest=env.unauthenticatedContext().firestore();
  const anonymous=env.authenticatedContext('guest',{firebase:{sign_in_provider:'anonymous'}}).firestore();
  await assertFails(getDoc(doc(guest,'schedules','2026-10')));
  await assertFails(getDoc(doc(anonymous,'schedules','2026-10')));
  await assertFails(getDoc(doc(worker,'schedules','2026-10')));
  await assertFails(getDoc(doc(other,'schedules','2026-10')));
  await assertFails(setDoc(doc(other,'teamAccess','other'),{employeeId:'e1'}));
  await assertSucceeds(setDoc(doc(owner,'teamAccess','other'),{employeeId:'e1'}));
  await assertSucceeds(getDoc(doc(other,'schedules','2026-10')));
  await assertSucceeds(getDocs(collection(other,'availability','2026-10','employees')));
  await assertFails(getDocs(collection(worker,'availability','2026-10','employees')));
  await assertFails(getDoc(doc(worker,'schedules','2026-10','receipts','test')));
  await assertSucceeds(setDoc(doc(owner,'teamAccess','worker'),{employeeId:'e2'}));
  await assertSucceeds(setDoc(doc(worker,'employeeAvatars','e2'),{uid:'worker',avatarId:'avatar-01'}));
  await assertFails(setDoc(doc(worker,'employeeAvatars','e1'),{uid:'worker',avatarId:'avatar-02'}));
  await assertFails(setDoc(doc(worker,'employeeAvatars','e2'),{uid:'worker',avatarId:'unknown'}));
  await assertSucceeds(getDocs(collection(worker,'employeeAvatars')));
  await assertSucceeds(setDoc(doc(other,'employeeAvatars','e1'),{uid:'other',avatarId:'avatar-10'}));
  await assertSucceeds(setDoc(doc(owner,'employeeAccess','e1'),{uid:''}));
  await assertFails(getDoc(doc(other,'schedules','2026-10')));
  await assertSucceeds(getDoc(doc(owner,'schedules','2026-10')));
  console.log('PASS: owner/admin roles, private schedule reads, self-grant denial, and immediate revocation.');
 } finally {await env.cleanup();}
})().catch(error=>{console.error(error);process.exitCode=1});
