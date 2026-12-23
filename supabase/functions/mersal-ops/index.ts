import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const out=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service,{auth:{persistSession:false}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return out({error:"Method not allowed"},405);
 try{
  const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(!token)return out({error:"يلزم تسجيل الدخول"},401);
  const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await authClient.auth.getUser(token);
  if(authError||!user)return out({error:"جلسة غير صالحة"},401);
  const {data:roles,error:roleError}=await admin.from("user_roles").select("role").eq("user_id",user.id);
  if(roleError)throw roleError;
  if(!(roles||[]).some((r:any)=>r.role==="admin"))return out({error:"هذه الصفحة متاحة لمدير النظام فقط"},403);
  const body=await req.json();let data:unknown;
  switch(body.action){
   case "access.check":data={role:"admin",user_id:user.id};break;
   case "security.audit":{
    const {data:rows,error}=await admin.rpc("mersal_ops_security_report");if(error)throw error;
    const functions=(rows||[]).map((r:any)=>({name:r.function_name,arguments:r.arguments,authenticated_can_execute:r.authenticated_can_execute,anon_can_execute:r.anon_can_execute,search_path:r.configured_search_path,has_auth_uid_guard:r.has_auth_uid_guard,has_admin_guard:r.has_admin_guard,source_length:r.source_length,classification:!r.authenticated_can_execute&&!r.anon_can_execute?"internal_only":r.has_admin_guard?"admin_guarded":r.has_auth_uid_guard?"caller_or_delegated_guarded":r.function_name==="mersal_zone_is_open"?"read_only_public_state":"manual_review"}));
    data={total_security_definer_functions:functions.length,authenticated_executable:functions.filter((x:any)=>x.authenticated_can_execute).length,anon_executable:functions.filter((x:any)=>x.anon_can_execute).length,manual_review:functions.filter((x:any)=>x.classification==="manual_review").length,functions};break;
   }
   case "operations.integrity":{
    const {data:report,error}=await admin.rpc("mersal_ops_integrity_report");if(error)throw error;data=report;break;
   }
   case "payments.status":{
    const {data:rows,error}=await admin.from("payment_provider_configs").select("provider_code,display_name,mode,endpoint_url,merchant_id,public_key,enabled,adapter_status,last_test_at,last_test_status,updated_at").order("provider_code");if(error)throw error;
    const {data:secrets,error:secretError}=await admin.from("payment_provider_configs").select("provider_code,encrypted_secret");if(secretError)throw secretError;
    const configured=new Set((secrets||[]).filter((x:any)=>!!x.encrypted_secret).map((x:any)=>x.provider_code));
    data=(rows||[]).map((r:any)=>({...r,secret_configured:configured.has(r.provider_code),endpoint_configured:!!r.endpoint_url,merchant_configured:!!r.merchant_id}));break;
   }
   default:return out({error:"عملية غير معروفة"},400);
  }
  return out({data});
 }catch(error){console.error("mersal-ops error",error);return out({error:error instanceof Error?error.message:"تعذر تنفيذ العملية"},400);}
});
