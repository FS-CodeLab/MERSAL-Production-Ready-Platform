import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:Request){
  const internalSecret=process.env.MERSAL_PUSH_INTERNAL_SECRET;
  const authorization=request.headers.get("authorization")||"";
  const trustedInternal=!!internalSecret&&authorization==="Bearer "+internalSecret;
  if(!trustedInternal){
    const userDb=await createSupabaseServerClient();
    const {data:{user},error:authError}=await userDb.auth.getUser();
    if(authError||!user)return NextResponse.json({error:"يلزم تسجيل الدخول."},{status:401});
    const {data:roles,error:rolesError}=await userDb.from("user_roles").select("role").eq("user_id",user.id);
    if(rolesError||!roles?.some(row=>row.role==="admin"))return NextResponse.json({error:"صلاحية الإدارة مطلوبة."},{status:403});
  }
  const body=await request.json().catch(()=>null);
  const userId=String(body?.user_id||"");
  const title=String(body?.title||"مِرسال");
  const message=String(body?.body||"لديك تحديث جديد في مِرسال.");
  const targetUrl=String(body?.url||"/");
  let safeUrl:URL;
  try{safeUrl=new URL(targetUrl,"https://mersal.invalid");}catch{return NextResponse.json({error:"رابط الإشعار غير صالح."},{status:400});}
  if(!userId||title.length>80||message.length>240||safeUrl.origin!=="https://mersal.invalid"||!targetUrl.startsWith("/")||targetUrl.startsWith("//")||targetUrl.includes("\\\\"))
    return NextResponse.json({error:"بيانات الإشعار غير صالحة."},{status:400});
  const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey=process.env.VAPID_PRIVATE_KEY;
  const subject=process.env.VAPID_SUBJECT;
  if(!supabaseUrl||!serviceKey||!publicKey||!privateKey||!subject)
    return NextResponse.json({error:"إعدادات خادم الإشعارات غير مكتملة."},{status:503});
  const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false}});
  const {data:subscriptions,error}=await admin.from("push_subscriptions").select("id,endpoint,subscription").eq("user_id",userId);
  if(error)return NextResponse.json({error:"تعذر تحميل اشتراكات الإشعارات."},{status:500});
  webpush.setVapidDetails(subject,publicKey,privateKey);
  let sent=0,expired=0,failed=0;
  await Promise.all((subscriptions||[]).map(async row=>{
    try{
      await webpush.sendNotification(row.subscription as webpush.PushSubscription,JSON.stringify({title,body:message,url:targetUrl,tag:"mersal-update"}));
      sent++;
    }catch(error){
      const status=Number((error as {statusCode?:number})?.statusCode||0);
      if(status===404||status===410){expired++;await admin.from("push_subscriptions").delete().eq("id",row.id);}
      else failed++;
    }
  }));
  return NextResponse.json({ok:true,sent,expired,failed});
}
