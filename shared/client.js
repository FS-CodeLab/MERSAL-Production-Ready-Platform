(() => {
  const c=window.MERSAL_CONFIG;
  if(!c||!window.supabase)throw new Error("إعدادات Supabase أو المكتبة غير متوفرة");
  const db=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);
  async function api(action,payload={}){
    const {data:{session}}=await db.auth.getSession();
    if(!session)throw new Error("يرجى تسجيل الدخول أولاً");
    const r=await fetch(c.API_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({action,...payload})});
    const j=await r.json().catch(()=>({error:"استجابة غير صالحة من الخادم"}));
    if(!r.ok||j.error)throw new Error(j.error||"تعذر تنفيذ العملية");
    return j.data;
  }
  window.Mersal={db,api,
    async login(phone,password){const {error}=await db.auth.signInWithPassword({phone:phone.trim(),password});if(error)throw error;},
    async logout(){const {error}=await db.auth.signOut();if(error)throw error;},
    async session(){return (await db.auth.getSession()).data.session;}
  };
})();