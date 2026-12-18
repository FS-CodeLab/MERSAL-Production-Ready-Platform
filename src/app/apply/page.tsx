import {createSupabaseServerClient} from "@/lib/supabase/server";
import {ProfessionalApplicationForm} from "@/components/professional-application-form";
export default async function ApplyPage(){
 const supabase=await createSupabaseServerClient();
 const {data}=await supabase.from("business_categories").select("id,name,slug").eq("active",true).order("sort_order");
 return <main className="auth-page apply-page" dir="rtl"><section className="apply-card"><ProfessionalApplicationForm categories={data||[]}/></section></main>;
}
