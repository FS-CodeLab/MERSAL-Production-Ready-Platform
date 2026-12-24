(() => {
  const c=window.MERSAL_CONFIG;
  if(!c||!window.supabase)throw new Error("إعدادات Supabase أو المكتبة غير متوفرة");
  const db=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);

  // Normalize Palestinian local mobile numbers to E.164; never synthesize an email identity.
  function normalizePhone(input){
    let value=String(input||"").trim().replace(/[\s()-]/g,"");
    if(/^00/.test(value))value="+"+value.slice(2);
    if(/^0(5[69]\d{7})$/.test(value))value="+970"+value.slice(1);
    else if(/^970(5[69]\d{7})$/.test(value))value="+"+value;
    if(!/^\+[1-9]\d{7,14}$/.test(value))throw new Error("أدخل رقم جوال صحيحاً مع مفتاح الدولة، مثال: +970599123456");
    return value;
  }

  async function api(action,payload={}){
    const {data:{session}}=await db.auth.getSession();
    if(!session)throw new Error("يرجى تسجيل الدخول أولاً");
    const r=await fetch(c.API_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},body:JSON.stringify({action,...payload})});
    const j=await r.json().catch(()=>({error:"استجابة غير صالحة من الخادم"}));
    if(!r.ok||j.error)throw new Error(j.error||"تعذر تنفيذ العملية");
    return j.data;
  }
  window.Mersal={db,api,normalizePhone,
    async login(phone,password){
      const normalized=normalizePhone(phone);
      if(!password)throw new Error("أدخل كلمة المرور");
      const {error}=await db.auth.signInWithPassword({phone:normalized,password});
      if(error)throw error;
    },
    async logout(){const {error}=await db.auth.signOut();if(error)throw error;},
    async session(){return (await db.auth.getSession()).data.session;}
  };
})();