import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const out=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service,{auth:{persistSession:false}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return out({error:"Method not allowed"},405);
 try{
  const token=req.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");if(!token)throw Error("يلزم تسجيل الدخول");
  const userDb=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error}=await userDb.auth.getUser(token);if(error||!user)throw Error("جلسة غير صالحة");
  const {data:roles,error:re}=await admin.from("user_roles").select("role").eq("user_id",user.id);if(re)throw re;
  const roleNames=(roles||[]).map((x:any)=>x.role);const body=await req.json();
  const requireRole=(...allowed:string[])=>{if(!allowed.some(x=>roleNames.includes(x)))throw Error("لا تملك الصلاحية");};
  let data:any=null;
  switch(body.action){
   case "me":{const {data:p,error:e}=await userDb.from("profiles").select("id,full_name,phone,email").eq("id",user.id).single();if(e)throw e;data={profile:p,roles:roleNames};break;}
   case "dashboard":{
    const isAdmin=roleNames.some((x:string)=>["admin","employee"].includes(x));
    let wallet:any=null,orders:any[]=[],transactions:any[]=[],metrics:any[]=[];
    if(roleNames.includes("citizen")||roleNames.includes("captain")||roleNames.includes("business")){
     const wr=roleNames.includes("citizen")?"citizen":roleNames.includes("captain")?"captain":"business";
     const {data:w,error:we}=await userDb.from("wallets").select("id,balance,currency").eq("owner_id",user.id).eq("wallet_type",wr).maybeSingle();if(we)throw we;wallet=w;
     if(w){const {data:t,error:te}=await userDb.from("wallet_transactions").select("kind,direction,amount,created_at").eq("wallet_id",w.id).order("created_at",{ascending:false}).limit(8);if(te)throw te;transactions=t||[];}
    }
    let oq=admin.from("orders").select("id,status,total,created_at").order("created_at",{ascending:false}).limit(8);
    if(!isAdmin){if(roleNames.includes("citizen"))oq=oq.eq("citizen_id",user.id);else if(roleNames.includes("captain"))oq=oq.eq("captain_id",user.id);else oq=oq.eq("business_id",user.id);}
    const {data:o,error:oe}=await oq;if(oe)throw oe;orders=o||[];
    metrics=[{label:"إجمالي الطلبات الظاهرة",value:orders.length},{label:"رصيد المحفظة",value:Number(wallet?.balance||0).toFixed(2)+" ₪"},{label:"طلبات قيد التنفيذ",value:orders.filter((x:any)=>!["delivered","rejected"].includes(x.status)).length}];
    if(isAdmin){const [u,ot,tp]=await Promise.all([admin.from("profiles").select("id",{count:"exact",head:true}),admin.from("orders").select("id",{count:"exact",head:true}),admin.from("topup_requests").select("id",{count:"exact",head:true}).eq("status","pending")]);if(u.error||ot.error||tp.error)throw (u.error||ot.error||tp.error);metrics=[{label:"الحسابات المسجلة",value:u.count||0},{label:"إجمالي الطلبات",value:ot.count||0},{label:"طلبات الشحن المعلقة",value:tp.count||0}];}
    let pending:any[]=[];if(isAdmin){const {data:p,error:pe}=await admin.from("topup_requests").select("id,user_id,amount,reference").eq("status","pending").order("created_at").limit(30);if(pe)throw pe;pending=p||[];}
    data={wallet,orders,transactions,metrics,pending_topups:pending};break;
   }
   case "orders.list":{
    let q=userDb.from("orders").select("id,status,total,created_at,delivery_fee,items_total,delivery_address,from_zone,to_zone").order("created_at",{ascending:false}).limit(100);
    const {data:rows,error:e}=await q;if(e)throw e;
    const ids=[...new Set((rows||[]).flatMap((x:any)=>[x.from_zone,x.to_zone]).filter(Boolean))];
    const {data:z,error:ze}=ids.length?await userDb.from("delivery_zones").select("id,name").in("id",ids):{data:[],error:null};if(ze)throw ze;
    const names=new Map((z||[]).map((x:any)=>[x.id,x.name]));data=(rows||[]).map((x:any)=>({...x,from_zone_name:names.get(x.from_zone),to_zone_name:names.get(x.to_zone)}));break;
   }
   case "zones.list":{const {data:d,error:e}=await userDb.from("delivery_zones").select("id,name").eq("active",true).order("name");if(e)throw e;data=d||[];break;}
   case "payment.methods":{const {data:d,error:e}=await userDb.from("payment_methods").select("id,name,account_name,account_number,instructions").eq("active",true).order("name");if(e)throw e;data=d||[];break;}
   case "citizen.create_order":{
    requireRole("citizen");const {data:d,error:e}=await userDb.rpc("create_order_secure",{p_from_zone:body.from_zone,p_to_zone:body.to_zone,p_items_total:Number(body.items_total),p_delivery_address:String(body.delivery_address||""),p_notes:body.notes||null,p_coupon_code:body.coupon_code||null});if(e)throw e;data={id:d};break;
   }
   case "citizen.route_price":{requireRole("citizen");const {data:d,error:e}=await userDb.from("delivery_prices").select("price").eq("from_zone",body.from_zone).eq("to_zone",body.to_zone).maybeSingle();if(e)throw e;data=d;break;}
   case "citizen.coupon_quote":{requireRole("citizen");const {data:d,error:e}=await userDb.rpc("coupon_quote",{p_code:String(body.code||""),p_items_total:Number(body.items_total||0),p_delivery_fee:Number(body.delivery_fee||0)});if(e)throw e;data=Array.isArray(d)?d[0]:d;break;}
   case "citizen.submit_topup":{requireRole("citizen");const {data:d,error:e}=await userDb.rpc("submit_manual_topup",{p_amount:Number(body.amount),p_method_id:body.method_id||null,p_receipt_path:String(body.receipt_path||""),p_reference:body.reference||null});if(e)throw e;data=d;break;}
   case "professional.request_withdrawal":{requireRole("captain","business");const {data:d,error:e}=await userDb.rpc("request_withdrawal",{p_amount:Number(body.amount),p_provider:String(body.provider||""),p_destination:String(body.destination||"")});if(e)throw e;data=d;break;}
   case "professional.update_order_status":{requireRole("captain","business","admin","employee");const {data:d,error:e}=await userDb.rpc("update_order_status_secure",{p_order_id:body.order_id,p_new_status:body.status,p_note:body.note||null});if(e)throw e;data=d;break;}
   case "admin.review_topup":{requireRole("admin","employee");const rpc=body.approved?"admin_approve_topup":"admin_reject_topup";const args=body.approved?{p_request_id:body.request_id}:{p_request_id:body.request_id,p_reason:String(body.reason||"")};const {data:d,error:e}=await userDb.rpc(rpc,args);if(e)throw e;data=d;break;}
   case "admin.assign_captain":{requireRole("admin","employee");const {data:d,error:e}=await admin.rpc("assign_order_secure",{p_order_id:body.order_id,p_captain_id:body.captain_id,p_actor_id:user.id});if(e)throw e;data=d;break;}
   case "admin.zones.list":{requireRole("admin","employee");const {data:d,error:e}=await admin.from("delivery_zones").select("id,name,active").order("name");if(e)throw e;data=d||[];break;}
   case "admin.prices.list":{requireRole("admin","employee");const [{data:p,error:pe},{data:z,error:ze}]=await Promise.all([admin.from("delivery_prices").select("id,from_zone,to_zone,price").order("price"),admin.from("delivery_zones").select("id,name")]);if(pe||ze)throw(pe||ze);const names=new Map((z||[]).map((x:any)=>[x.id,x.name]));data=(p||[]).map((x:any)=>({...x,from_zone_name:names.get(x.from_zone)||"—",to_zone_name:names.get(x.to_zone)||"—"}));break;}
   case "admin.payment_methods.list":{requireRole("admin","employee");const {data:d,error:e}=await admin.from("payment_methods").select("id,name,account_name,account_number,instructions,active").order("name");if(e)throw e;data=d||[];break;}
   case "admin.withdrawals.list":{requireRole("admin","employee");const {data:w,error:e}=await admin.from("withdrawal_requests").select("id,user_id,amount,provider,destination,status,provider_reference,review_reason,created_at").order("created_at",{ascending:false}).limit(100);if(e)throw e;const ids=[...new Set((w||[]).map((x:any)=>x.user_id))];const [{data:p,error:pe},{data:rr,error:re}]=await Promise.all([admin.from("profiles").select("id,full_name,phone").in("id",ids.length?ids:["00000000-0000-0000-0000-000000000000"]),admin.from("user_roles").select("user_id,role").in("user_id",ids.length?ids:["00000000-0000-0000-0000-000000000000"])]);if(pe||re)throw(pe||re);const pm=new Map((p||[]).map((x:any)=>[x.id,x]));const rm=new Map<string,string[]>();(rr||[]).forEach((x:any)=>rm.set(x.user_id,[...(rm.get(x.user_id)||[]),x.role]));data=(w||[]).map((x:any)=>({...x,profile:pm.get(x.user_id)||null,roles:rm.get(x.user_id)||[]}));break;}
   case "admin.users.list":{requireRole("admin","employee");const [{data:p,error:pe},{data:rr,error:re}]=await Promise.all([admin.from("profiles").select("id,full_name,phone,email,created_at").order("created_at",{ascending:false}).limit(200),admin.from("user_roles").select("user_id,role")]);if(pe||re)throw(pe||re);const rm=new Map<string,string[]>();(rr||[]).forEach((x:any)=>rm.set(x.user_id,[...(rm.get(x.user_id)||[]),x.role]));data=(p||[]).map((x:any)=>({...x,roles:rm.get(x.id)||[]}));break;}
   case "admin.coupons.list":{requireRole("admin","employee");const {data:d,error:e}=await admin.from("discount_coupons").select("id,code,description,discount_type,discount_value,min_order_total,max_discount,starts_at,ends_at,usage_limit,usage_count,per_user_limit,active,created_at").order("created_at",{ascending:false});if(e)throw e;data=d||[];break;}
   case "admin.coupon.save":{requireRole("admin","employee");const {data:d,error:e}=await userDb.rpc("admin_upsert_coupon",{p_id:body.id||null,p_code:String(body.code||""),p_description:String(body.description||""),p_discount_type:String(body.discount_type||""),p_discount_value:Number(body.discount_value),p_min_order_total:Number(body.min_order_total||0),p_max_discount:body.max_discount===""||body.max_discount==null?null:Number(body.max_discount),p_starts_at:body.starts_at||null,p_ends_at:body.ends_at||null,p_usage_limit:body.usage_limit===""||body.usage_limit==null?null:Number(body.usage_limit),p_per_user_limit:Number(body.per_user_limit||1),p_active:body.active!==false});if(e)throw e;data=d;break;}
   case "admin.zone.save":{requireRole("admin","employee");const {data:d,error:e}=await userDb.rpc("admin_upsert_zone",{p_id:body.id||null,p_name:String(body.name||""),p_active:body.active!==false});if(e)throw e;data=d;break;}
   case "admin.price.save":{requireRole("admin","employee");const {data:d,error:e}=await userDb.rpc("admin_upsert_price",{p_id:body.id||null,p_from_zone:body.from_zone,p_to_zone:body.to_zone,p_price:Number(body.price)});if(e)throw e;data=d;break;}
   case "admin.payment_method.save":{requireRole("admin","employee");const {data:d,error:e}=await userDb.rpc("admin_upsert_payment_method",{p_id:body.id||null,p_name:String(body.name||""),p_account_name:String(body.account_name||""),p_account_number:String(body.account_number||""),p_instructions:String(body.instructions||""),p_active:body.active!==false});if(e)throw e;data=d;break;}
   case "admin.withdrawal.review":{requireRole("admin","employee");const {data:d,error:e}=await userDb.rpc("admin_review_withdrawal",{p_request_id:body.request_id,p_paid:body.paid===true,p_reason:String(body.reason||""),p_provider_reference:String(body.provider_reference||"")});if(e)throw e;data=d;break;}
   default:throw Error("عملية غير معروفة");
  }
  return out({data});
 }catch(e){return out({error:e instanceof Error?e.message:"خطأ غير متوقع"},400);}
});