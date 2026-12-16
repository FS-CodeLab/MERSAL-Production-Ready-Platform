import { createClient } from "npm:@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const out=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service,{auth:{persistSession:false}});
const fail=(e:any)=>{throw new Error(e?.message||"تعذر تنفيذ العملية")};

Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return out({error:"Method not allowed"},405);
 try{
  const token=req.headers.get("Authorization")?.replace(/^Bearer\\s+/i,"");
  if(!token)throw new Error("يلزم تسجيل الدخول");
  const userDb=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await userDb.auth.getUser(token);
  if(authError||!user)throw new Error("جلسة غير صالحة");
  const {data:roles,error:rolesError}=await admin.from("user_roles").select("role").eq("user_id",user.id);
  if(rolesError)fail(rolesError);
  const roleNames=(roles||[]).map((x:any)=>x.role);
  const body=await req.json();
  const requireRole=(...allowed:string[])=>{if(!allowed.some(x=>roleNames.includes(x)))throw new Error("لا تملك الصلاحية");};
  let data:any=null;
  switch(body.action){
   case "me":{
    const {data:p,error:e}=await admin.from("profiles").select("id,full_name,phone,email").eq("id",user.id).single();
    if(e)fail(e);data={profile:p,roles:roleNames};break;
   }
   case "dashboard":{
    const {data:profile,error:pe}=await admin.from("profiles").select("id,full_name,phone,email,created_at").eq("id",user.id).single();
    if(pe)fail(pe);
    const primaryRole=["admin","employee","captain","business","citizen"].find(x=>roleNames.includes(x))||"citizen";
    let wallet=null,transactions:any[]=[];
    if(["citizen","captain","business"].includes(primaryRole)){
     const {data:w,error:we}=await admin.from("wallets").select("id,balance,currency,wallet_type").eq("owner_id",user.id).eq("wallet_type",primaryRole).maybeSingle();
     if(we)fail(we);wallet=w;
     if(wallet){const {data:tx,error:te}=await admin.from("wallet_transactions").select("id,amount,direction,kind,reference_id,description,created_at").eq("wallet_id",wallet.id).order("created_at",{ascending:false}).limit(30);if(te)fail(te);transactions=tx||[];}
    }
    let ordersQuery=admin.from("orders").select("id,citizen_id,business_id,captain_id,delivery_fee,items_total,total,status,delivery_address,notes,created_at,delivered_at").order("created_at",{ascending:false}).limit(30);
    if(primaryRole==="citizen")ordersQuery=ordersQuery.eq("citizen_id",user.id);
    else if(primaryRole==="captain")ordersQuery=ordersQuery.eq("captain_id",user.id);
    else if(primaryRole==="business")ordersQuery=ordersQuery.eq("business_id",user.id);
    else requireRole("admin","employee");
    const {data:orders,error:oe}=await ordersQuery;if(oe)fail(oe);
    let payment_methods:any[]=[];
    if(primaryRole==="citizen"){const {data:pm,error:pme}=await admin.from("payment_methods").select("id,name,account_name,account_number,instructions").eq("active",true).order("name");if(pme)fail(pme);payment_methods=pm||[];}
    let stats={users:0,orders:0},topups:any[]=[],withdrawals:any[]=[];
    if(["admin","employee"].some(x=>roleNames.includes(x))){
     const [uc,oc,tp,wd]=await Promise.all([
      admin.from("profiles").select("id",{count:"exact",head:true}),
      admin.from("orders").select("id",{count:"exact",head:true}),
      admin.from("topup_requests").select("id,user_id,amount,reference,receipt_path,status,created_at").eq("status","pending").order("created_at",{ascending:true}).limit(50),
      admin.from("withdrawal_requests").select("id,user_id,amount,provider,destination,status,created_at").eq("status","pending").order("created_at",{ascending:true}).limit(50)
     ]);
     if(uc.error)fail(uc.error);if(oc.error)fail(oc.error);if(tp.error)fail(tp.error);if(wd.error)fail(wd.error);
     stats={users:uc.count||0,orders:oc.count||0};topups=tp.data||[];withdrawals=wd.data||[];
    }
    data={profile,roles:roleNames,wallet,transactions,orders:orders||[],payment_methods,professional_status:null,business:null,stats,topups,withdrawals};break;
   }
   case "citizen.submit_topup":{
    requireRole("citizen");
    const {data:d,error:e}=await userDb.rpc("submit_manual_topup",{p_amount:Number(body.amount),p_method_id:body.method_id||null,p_receipt_path:String(body.receipt_path||""),p_reference:body.reference||null});
    if(e)fail(e);data=d;break;
   }
   case "professional.request_withdrawal":{
    requireRole("captain","business");
    const {data:d,error:e}=await userDb.rpc("request_withdrawal",{p_amount:Number(body.amount),p_provider:String(body.provider||""),p_destination:String(body.destination||"")});
    if(e)fail(e);data=d;break;
   }
   case "professional.update_order_status":{
    requireRole("captain","business","admin","employee");
    const {data:d,error:e}=await userDb.rpc("update_order_status_secure",{p_order_id:body.order_id,p_new_status:body.status,p_note:body.note||null});
    if(e)fail(e);data=d;break;
   }
   case "admin.review_topup":{
    requireRole("admin","employee");
    const approved=body.approved===true;
    const rpc=approved?"admin_approve_topup":"admin_reject_topup";
    const args=approved?{p_request_id:body.request_id}:{p_request_id:body.request_id,p_reason:String(body.reason||"")};
    const {data:d,error:e}=await admin.rpc(rpc,args);if(e)fail(e);data=d;break;
   }
   case "admin.assign_captain":{
    requireRole("admin","employee");
    const {data:d,error:e}=await admin.rpc("assign_order_secure",{p_order_id:body.order_id,p_captain_id:body.captain_id,p_actor_id:user.id});
    if(e)fail(e);data=d;break;
   }
   default:throw new Error("عملية غير معروفة");
  }
  return out({data});
 }catch(e){return out({error:e instanceof Error?e.message:"خطأ غير متوقع"},400);}
});
