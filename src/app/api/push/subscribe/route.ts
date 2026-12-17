import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:Request){
  const supabase=await createSupabaseServerClient();
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)return NextResponse.json({error:"يلزم تسجيل الدخول."},{status:401});
  const body=await request.json().catch(()=>null);
  const sub=body?.subscription;
  if(!sub?.endpoint||typeof sub.endpoint!=="string"||!sub.endpoint.startsWith("https://")||!sub.keys?.p256dh||!sub.keys?.auth)
    return NextResponse.json({error:"بيانات اشتراك الإشعارات غير صالحة."},{status:400});
  const {error}=await supabase.from("push_subscriptions").upsert({
    user_id:user.id,endpoint:sub.endpoint,subscription:sub,updated_at:new Date().toISOString()
  },{onConflict:"endpoint"});
  if(error)return NextResponse.json({error:"تعذر حفظ اشتراك الإشعارات."},{status:400});
  return NextResponse.json({ok:true});
}
export async function DELETE(request:Request){
  const supabase=await createSupabaseServerClient();
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)return NextResponse.json({error:"يلزم تسجيل الدخول."},{status:401});
  const body=await request.json().catch(()=>null);
  const endpoint=String(body?.endpoint||"");
  if(!endpoint.startsWith("https://"))return NextResponse.json({error:"عنوان الاشتراك غير صالح."},{status:400});
  const {error}=await supabase.from("push_subscriptions").delete().eq("user_id",user.id).eq("endpoint",endpoint);
  if(error)return NextResponse.json({error:"تعذر إلغاء الاشتراك."},{status:400});
  return NextResponse.json({ok:true});
}
