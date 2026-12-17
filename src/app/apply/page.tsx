import {redirect} from "next/navigation";
import {getSessionContext} from "@/lib/auth";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {ProfessionalApplicationForm} from "@/components/professional-application-form";
export default async function ApplyPage(){const session=await getSessionContext();if(!session)redirect("/register?next=/apply");if(!session.roles.includes("citizen"))redirect("/portal");const supabase=await createSupabaseServerClient();const {data}=await supabase.from("business_categories").select("id,name,slug").eq("active",true).order("sort_order");return <main className="auth-page apply-page" dir="rtl"><section className="apply-card"><ProfessionalApplicationForm categories={data||[]}/></section></main>}
