import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff"}});
function services(){const raw=process.env.FIREBASE_SERVICE_ACCOUNT;if(!raw)throw new Error("Firebase Admin service account is not configured on Netlify.");let credentials;try{credentials=JSON.parse(raw)}catch{throw new Error("FIREBASE_SERVICE_ACCOUNT must contain valid service-account JSON.")}const app=getApps()[0]||initializeApp({credential:cert(credentials),projectId:credentials.project_id});return{auth:getAuth(app),db:getFirestore(app)}}
async function identity(request,auth){const header=request.headers.get("authorization")||"";if(!header.startsWith("Bearer "))throw new Error("Sign in with your verified phone number first.");return auth.verifyIdToken(header.slice(7))}
function roleOf(claims){if(process.env.ARMOR_OWNER_UID&&claims.uid===process.env.ARMOR_OWNER_UID)return"owner";return["admin","staff"].includes(claims.armorRole)?claims.armorRole:"user"}
const clean=(value,max)=>typeof value==="string"?value.trim().slice(0,max):"";
export default async request=>{
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":process.env.URL||"https://a-r-m-o-r-bot-2-0.netlify.app","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST"}});
 if(!["GET","POST"].includes(request.method))return json({error:"Method not allowed."},405);
 try{
  const{auth,db}=services();const claims=await identity(request,auth);const role=roleOf(claims);
  if(!["owner","admin","staff"].includes(role))return json({error:"This account is verified but has not been authorized for staff access."},403);
  if(request.method==="GET"){
   const [draftSnap,logSnap,optInSnap]=await Promise.all([
    db.collection("smsDrafts").orderBy("createdAt","desc").limit(20).get(),
    db.collection("smsLogs").orderBy("createdAt","desc").limit(20).get(),
    db.collection("profiles").where("smsOptIn","==",true).get()
   ]);
   const rows=snap=>snap.docs.map(d=>{const x=d.data();return{id:d.id,title:x.title||"",status:x.status||"draft",audience:x.audience||{},message:x.message||"",createdAt:x.createdAt?.toDate?.().toISOString()||null}});
   let staff=[];
   if(role==="owner"){
    const users=await auth.listUsers(1000);staff=users.users.filter(u=>["admin","staff"].includes(u.customClaims?.armorRole)).map(u=>({uid:u.uid,role:u.customClaims.armorRole,displayName:u.displayName||"Authorized account"}));
   }
   return json({ok:true,role,optedInCount:optInSnap.size,drafts:rows(draftSnap),logs:rows(logSnap),staff});
  }
  let body;try{body=await request.json()}catch{return json({error:"Invalid JSON request."},400)}
  if(body?.action==="createDraft"){
   const title=clean(body.title,80),message=clean(body.message,480),municipality=clean(body.municipality,80),barangay=clean(body.barangay,80);
   if(title.length<4||message.length<10)return json({error:"Add a clear title and a message of at least 10 characters."},400);
   const ref=await db.collection("smsDrafts").add({title,message,audience:{municipality,barangay,consentOnly:true},status:"draft",createdBy:claims.uid,createdRole:role,createdAt:FieldValue.serverTimestamp()});
   return json({ok:true,id:ref.id,message:"Alert draft saved. It has not been sent."},201);
  }
  if(body?.action==="setRole"){
   if(role!=="owner")return json({error:"Only the project owner can change staff permissions."},403);
   const uid=clean(body.uid,128),nextRole=clean(body.role,16);
   if(!uid||!["admin","staff","user"].includes(nextRole))return json({error:"Provide a valid Firebase UID and role."},400);
   if(uid===claims.uid)return json({error:"The owner account cannot change its own role here."},400);
   const target=await auth.getUser(uid);const customClaims={...(target.customClaims||{})};
   if(nextRole==="user")delete customClaims.armorRole;else customClaims.armorRole=nextRole;
   await auth.setCustomUserClaims(uid,customClaims);
   await db.collection("staffAudit").add({action:"role_changed",targetUid:uid,role:nextRole,actorUid:claims.uid,createdAt:FieldValue.serverTimestamp()});
   return json({ok:true,message:"Access updated to "+nextRole+". The user must refresh their sign-in token or sign in again."});
  }
  if(body?.action==="sendAlert")return json({error:"SMS delivery is not connected yet. Save a draft until an approved SMS provider and server-side credentials are configured."},503);
  return json({error:"Unknown action."},400);
 }catch(error){console.error("Staff API error:",error);const status=/token|credential|service account|sign in/i.test(error.message)?401:500;return json({error:error.message||"Staff service unavailable."},status)}
};
export const config={path:"/api/staff"};
