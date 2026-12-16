import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const out=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service,{auth:{persistSession:false}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return out({error:"Method not allowed"},405);
 try{
  const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!token)throw new Error("يلزم تسجيل الدخول");
  const userDb=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error}=await userDb.auth.getUser(token);
  if(error||!user)throw new Error("جلسة غير صالحة");
  const {data:roles,error:re}=await admin.from("user_roles").select("role").eq("user_id",user.id);
  if(re)throw re;
  const roleNames=(roles||[]).map((x:any)=>x.role);
  const body=await req.json();
  const requireRole=(...allowed:string[])=>{if(!allowed.some(x=>roleNames.includes(x)))throw new Error("لا تملك الصلاحية");};
  let data:any=null;
  switch(body.action){
   case "me":{
    const {data:p,error:e}=await admin.from("profiles").select("id,full_name,phone,email").eq("id",user.id).single();
    if(e)throw e; data={profile:p,roles:roleNames}; break;
   }
   case "citizen.submit_topup":{
    requireRole("citizen");
    const {data:d,error:e}=await userDb.rpc("submit_manual_topup",{p_amount:Number(body.amount),p_method_id:body.method_id||null,p_receipt_path:String(body.receipt_path||""),p_reference:body.reference||null});
    if(e)throw e;data=d;break;
   }
   case "professional.request_withdrawal":{
    requireRole("captain","business");
    const {data:d,error:e}=await userDb.rpc("request_withdrawal",{p_amount:Number(body.amount),p_provider:String(body.provider||""),p_destination:String(body.destination||"")});
    if(e)throw e;data=d;break;
   }
   case "professional.update_order_status":{
    requireRole("captain","business","admin","employee");
    const {data:d,error:e}=await userDb.rpc("update_order_status_secure",{p_order_id:body.order_id,p_new_status:body.status,p_note:body.note||null});
    if(e)throw e;data=d;break;
   }
   case "admin.review_topup":{
    requireRole("admin","employee");
    const rpc=body.approved?"admin_approve_topup":"admin_reject_topup";
    const args=body.approved?{p_request_id:body.request_id}:{p_request_id:body.request_id,p_reason:String(body.reason||"")};
    const {data:d,error:e}=await admin.rpc(rpc,args);if(e)throw e;data=d;break;
   }
   case "admin.assign_captain":{
    requireRole("admin","employee");
    const {data:d,error:e}=await admin.rpc("assign_order_secure",{p_order_id:body.order_id,p_captain_id:body.captain_id,p_actor_id:user.id});
    if(e)throw e;data=d;break;
   }
   default: throw new Error("عملية غير معروفة");
  }
  return out({data});
 }catch(e){return out({error:e instanceof Error?e.message:"خطأ غير متوقع"},400);}
});
