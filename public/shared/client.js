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
    // Keep each signed-in account in its own portal; the API remains the authority for roles and data.
    if(action==="dashboard"&&Array.isArray(j.data?.roles)){
      const roles=j.data.roles;
      const target=roles.includes("admin")||roles.includes("employee")?"admin":
        roles.includes("captain")?"captain":
        roles.includes("business")?"business":
        roles.includes("citizen")?"citizen":null;
      const current=location.pathname.split("/").filter(Boolean)[0]||"";
      if(target&&["citizen","captain","business","admin"].includes(current)&&current!==target){
        location.replace("/"+target+"/index.html");
        throw new Error("جارٍ نقلك إلى بوابة حسابك الصحيحة…");
      }
    }
    return j.data;
  }
  const v4={
    async rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data;},
    async submitTopup(providerId,amount,reference,receiptPath,idempotencyKey=crypto.randomUUID()){
      return this.rpc("submit_wallet_topup_request",{p_provider_id:providerId,p_amount:Number(amount),p_idempotency_key:idempotencyKey,p_provider_reference:String(reference||"").trim(),p_receipt_path:receiptPath});
    },
    async checkReceiptReference(reference){return this.rpc("check_receipt_reference",{p_reference:String(reference||"").trim()});},
    async submitIdentity(identityType,identityNumber){return this.rpc("submit_identity",{p_identity_type:identityType,p_identity_number:String(identityNumber||"").trim()});},
    async requestIdentityChange(identityType,identityNumber,reason){return this.rpc("request_identity_change",{p_identity_type:identityType,p_identity_number:String(identityNumber||"").trim(),p_reason:reason});},
    async identityStatus(){return this.rpc("get_my_identity_status",{});},
    async adminPermissions(userId){return this.rpc("admin_list_user_permissions",{p_user_id:userId});},
    async setPermission(userId,permissionKey,effect,reason){return this.rpc("admin_set_user_permission",{p_user_id:userId,p_permission_key:permissionKey,p_effect:effect,p_reason:reason});},
    async adminIdentities(){return this.rpc("admin_list_identities",{});},
    async reviewIdentity(userId,identityType,approve,reason){return this.rpc("admin_review_identity",{p_user_id:userId,p_identity_type:identityType,p_approve:approve===true,p_reason:reason||""});},
    async reviewIdentityChange(requestId,approve,reason){return this.rpc("admin_review_identity_change",{p_request_id:requestId,p_approve:approve===true,p_reason:reason||""});},
    async supportCreate(subject,portalRole){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("support_conversations").insert({owner_user_id:user.id,portal_role:portalRole,subject}).select().single();if(error)throw error;return data;},
    async supportUpload(conversationId,file){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");if(!file||file.size>5242880)throw new Error("الملف غير صالح أو يتجاوز 5 ميغابايت");const path=user.id+"/"+conversationId+"/"+crypto.randomUUID()+"_"+String(file.name||"attachment").replace(/[^a-zA-Z0-9._-]/g,"_");const {error}=await db.storage.from("support-attachments").upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});if(error)throw error;return {path,name:file.name,type:file.type,size:file.size};},
    async supportMarkRead(conversationId){return this.rpc("support_mark_read",{p_conversation_id:conversationId});},
    async assignSupport(conversationId,userId,priority="normal"){return this.rpc("admin_assign_support_conversation",{p_conversation_id:conversationId,p_assigned_to:userId,p_priority:priority});},
    async providerPreflight(providerId){return this.rpc("admin_record_provider_preflight",{p_provider_id:providerId});},
    async supportSend(conversationId,body,attachments=[]){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("support_messages").insert({conversation_id:conversationId,sender_user_id:user.id,body,attachments}).select().single();if(error)throw error;return data;},
    async supportList(){const {data,error}=await db.from("support_conversations").select("*").order("updated_at",{ascending:false}).limit(100);if(error)throw error;return data||[];},
    async supportMessages(conversationId){const {data,error}=await db.from("support_messages").select("*").eq("conversation_id",conversationId).order("created_at");if(error)throw error;return data||[];},
    async closeSupport(conversationId){return this.rpc("support_close_conversation",{p_conversation_id:conversationId});},
    async complaintCreate(payload){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("complaints").insert({...payload,reporter_id:user.id}).select().single();if(error)throw error;return data;},
    async reviewSubmit(payload){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("order_reviews").insert({...payload,user_id:user.id}).select().single();if(error)throw error;return data;},
    async deliveryProof(payload){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("order_delivery_proofs").insert({...payload,captain_id:user.id}).select().single();if(error)throw error;return data;},
    async stockMovement(payload){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("product_stock_movements").insert({...payload,actor_id:user.id}).select().single();if(error)throw error;return data;},
    async currentRelease(portal){const {data,error}=await db.from("app_releases").select("*").in("target_portal",[portal,"all"]).eq("status","published").order("published_at",{ascending:false}).limit(1);if(error)throw error;return data?.[0]||null;},
    async adminReleases(){const {data,error}=await db.from("app_releases").select("*").order("created_at",{ascending:false}).limit(100);if(error)throw error;return data||[];},
    async createRelease(payload){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("app_releases").insert({...payload,created_by:user.id,status:"draft",deployment_ready:!!payload.deployment_ready}).select().single();if(error)throw error;return data;},
    async publishRelease(id){return this.rpc("admin_publish_release",{p_release_id:id});},
    async markSupportRead(conversationId){const {data,error}=await db.from("support_messages").update({read_at:new Date().toISOString()}).eq("conversation_id",conversationId).neq("sender_user_id",(await db.auth.getUser()).data.user.id);if(error)throw error;return data;},
    async registerInstall(portal,version,deviceId){const {data:{user}}=await db.auth.getUser();const {error}=await db.from("app_update_installations").upsert({user_id:user?.id||null,target_portal:portal,version,device_id:deviceId,last_seen_at:new Date().toISOString()},{onConflict:"target_portal,device_id"});if(error)throw error;}
  };
  window.Mersal={db,api,normalizePhone,v4,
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