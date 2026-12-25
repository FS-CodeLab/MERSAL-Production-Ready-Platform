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
    const callRpc=async(name,args={})=>{const {data,error}=await db.rpc(name,args);if(error)throw error;return data;};
    const {data:{user}}=await db.auth.getUser();
    if(action==="dashboard"&&user){
      const {data:roleRows}=await db.from("user_roles").select("role,approved").eq("user_id",user.id);
      if((roleRows||[]).some(r=>r.role==="employee"&&r.approved)){
        const data=await callRpc("employee_dashboard",{});
        const current=location.pathname.split("/").filter(Boolean)[0]||"";
        if(current!=="admin"){location.replace("/admin/index.html");throw new Error("جارٍ نقلك إلى لوحة الإدارة وفق صلاحيات حسابك…");}
        return data;
      }
    }
    const adminActions={
      "professional.update_order_status":()=>callRpc("mersal_update_order_status",{p_order_id:payload.order_id,p_status:payload.status,p_note:payload.reason||payload.note||null}),
      "admin.upsert_delivery_zone":()=>callRpc("admin_upsert_delivery_zone",{p_name:payload.name,p_active:payload.active!==false}),
      "admin.set_delivery_zone_status":()=>callRpc("admin_set_delivery_zone_status",{p_zone_id:payload.id,p_active:payload.active===true}),
      "admin.upsert_delivery_price":()=>callRpc("admin_upsert_delivery_price",{p_from_zone:payload.from_zone,p_to_zone:payload.to_zone,p_price:Number(payload.price),p_minimum_fee:Number(payload.minimum_fee),p_included_km:Number(payload.included_km),p_extra_km_rate:Number(payload.extra_km_rate),p_active:payload.active!==false}),
      "admin.set_delivery_price_status":()=>callRpc("admin_set_delivery_price_status",{p_id:payload.id,p_active:payload.active===true}),
      "admin.review_application":()=>callRpc("admin_review_professional_application",{p_user_id:payload.user_id||payload.application_id,p_role:payload.role==="business"?"merchant":payload.role,p_approve:payload.approve===true||payload.approved===true,p_reason:payload.reason||null}),
      "admin.review_topup":()=>callRpc("admin_review_topup",{p_request_id:payload.id||payload.request_id,p_approve:payload.approve===true||payload.approved===true,p_note:payload.note||payload.reason||null}),
      "admin.review_withdrawal":()=>payload.approve===true||payload.paid===true
        ?callRpc("admin_complete_withdrawal",{p_request_id:payload.id||payload.request_id,p_provider_reference:payload.provider_reference})
        :callRpc("admin_review_withdrawal",{p_request_id:payload.id||payload.request_id,p_action:"reject",p_note:payload.note||payload.reason||null}),
      "admin.wallet.adjust":()=>callRpc("admin_adjust_wallet",{p_user_id:payload.user_id,p_amount:Number(payload.amount),p_direction:payload.direction,p_reason:payload.reason,p_idempotency_key:payload.idempotency_key||crypto.randomUUID()}),
      "admin.wallet.reverse":()=>callRpc("admin_reverse_wallet_transaction",{p_transaction_id:payload.transaction_id,p_reason:payload.reason,p_idempotency_key:payload.idempotency_key||crypto.randomUUID()}),
      "admin.wallet.transactions":()=>callRpc("admin_list_wallet_transactions",{p_limit:150}),
      "admin.assign_captain":()=>callRpc("admin_assign_captain",{p_order_id:payload.order_id,p_captain_id:payload.captain_id}),
      "admin.dispatch_order":()=>callRpc("admin_dispatch_order",{p_order_id:payload.order_id,p_mode:payload.mode,p_limit:payload.limit??null,p_zone_ids:payload.zone_ids||[],p_captain_ids:payload.captain_ids||[]}),
      "admin.assign_captain_zones":()=>callRpc("admin_set_captain_zones",{p_captain_id:payload.captain_id,p_zone_ids:payload.zone_ids||[]}),
      "admin.set_provider_auto_payout":()=>callRpc("admin_set_provider_auto_payout",{p_provider_id:payload.provider_id,p_enabled:payload.enabled===true}),
      "admin.save_provider":async()=>{
        let secret=null;if(payload.secret_json){try{secret=JSON.parse(payload.secret_json)}catch{throw new Error("بيانات الاعتماد يجب أن تكون JSON صحيحة")}}
        return callRpc("admin_save_integration_provider",{p_id:payload.id,p_category:payload.category,p_display_name:payload.display_name,p_provider_name:payload.provider_name,p_is_enabled:payload.enabled===true,p_environment:payload.environment,p_public_config:{logo_url:payload.logo_url||null,api_base_url:payload.api_base_url||null,webhook_url:payload.webhook_url||null,vapid_public_key:payload.vapid_public_key||null},p_secret:secret});
      },
      "admin.claim_first_admin":()=>callRpc("claim_first_admin",{})
    };
    if(adminActions[action])return adminActions[action]();
    if(action==="admin.upsert_payment_method"||action==="admin.set_payment_method_status")throw new Error("إدارة وسائل الدفع أصبحت من مركز مزودات الخدمات؛ اختر مزوداً من هناك.");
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
    if(action==="dashboard"&&j.data?.wallet){j.data.wallet.available_balance=Math.max(0,Number(j.data.wallet.balance||0)-Number(j.data.wallet.reserved_balance||0));}
    if(action==="dashboard"&&Array.isArray(j.data?.roles)&&j.data.roles.includes("admin")){
      const {data:prices,error:priceError}=await db.from("delivery_prices").select("*").order("created_at",{ascending:false});
      if(!priceError)j.data.delivery_prices=prices||[];
    }
    return j.data;
  }
  const v4={
    async rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data;},
    async createMultiBusinessOrder(orders,idempotencyKey=crypto.randomUUID()){return this.rpc("citizen_create_multi_business_order",{p_orders:orders,p_idempotency_key:idempotencyKey});},
    async submitTopup(providerId,amount,reference,receiptPath,idempotencyKey=crypto.randomUUID()){
      return this.rpc("submit_wallet_topup_request",{p_provider_id:providerId,p_amount:Number(amount),p_idempotency_key:idempotencyKey,p_provider_reference:String(reference||"").trim(),p_receipt_path:receiptPath});
    },
    async recordReceiptAttempt(source,reference){return this.rpc("record_receipt_verification_attempt",{p_source:source,p_reference:String(reference||"").trim()});},
    async checkReceiptReference(reference){return this.rpc("check_receipt_reference",{p_reference:String(reference||"").trim()});},
    async uploadIdentityDocument(identityType,side,file){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");if(!file||file.size>5242880||!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type))throw new Error("ملف الهوية يجب أن يكون صورة أو PDF وبحجم لا يتجاوز 5 ميغابايت");const path=user.id+"/"+identityType+"/"+side+"/"+crypto.randomUUID()+"_"+String(file.name||"identity").replace(/[^a-zA-Z0-9._-]/g,"_");const {error}=await db.storage.from("identity-documents").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;const {data,error:rpcError}=await db.rpc("submit_identity_document",{p_identity_type:identityType,p_document_side:side,p_storage_path:path,p_mime_type:file.type,p_file_size:file.size});if(rpcError)throw rpcError;return data;},
    async reviewIdentityDocument(id,approved,reason){return this.rpc("admin_review_identity_document",{p_document_id:id,p_approve:approved===true,p_reason:reason});},
    async submitIdentity(identityType,identityNumber){return this.rpc("submit_identity",{p_identity_type:identityType,p_identity_number:String(identityNumber||"").trim()});},
    async requestIdentityChange(identityType,identityNumber,reason){return this.rpc("request_identity_change",{p_identity_type:identityType,p_identity_number:String(identityNumber||"").trim(),p_reason:reason});},
    async identityStatus(){return this.rpc("get_my_identity_status",{});},
    async blockUser(userId,phone,reason){return this.rpc("admin_block_user",{p_user_id:userId,p_phone:phone,p_reason:reason});},
    async unblockUser(userId){return this.rpc("admin_unblock_user",{p_user_id:userId});},
    async captainAvailability(){return this.rpc("captain_get_availability",{});},
    async setCaptainAvailability(available){return this.rpc("captain_set_availability",{p_available:available===true});},
    async updateCaptainLocation(latitude,longitude,accuracy){return this.rpc("captain_update_live_location",{p_latitude:latitude,p_longitude:longitude,p_accuracy_m:accuracy??null});},
    async clearCaptainLocation(){return this.rpc("captain_clear_live_location",{});},
    async dispatchCandidates(){return this.rpc("admin_list_dispatch_candidates",{});},
    async systemHealth(){return this.rpc("admin_system_health",{});},
    async getDeliveryCode(orderId){return this.rpc("citizen_get_delivery_code",{p_order_id:orderId});},
    async verifyDeliveryCode(orderId,code){return this.rpc("captain_verify_delivery_code",{p_order_id:orderId,p_code:code});},
    async submitOrderRating(orderId,merchantRating,captainRating,comment){return this.rpc("citizen_submit_order_rating",{p_order_id:orderId,p_merchant_rating:merchantRating,p_captain_rating:captainRating,p_comment:comment||null});},
    async orderRatingStatus(orderId){return this.rpc("citizen_order_rating_status",{p_order_id:orderId});},
    async createComplaint(orderId,category,description,targetUserId){return this.rpc("citizen_create_complaint",{p_order_id:orderId||null,p_category:category,p_description:description,p_target_user_id:targetUserId||null});},
    async adminComplaints(){return this.rpc("admin_list_complaints",{});},
    async resolveComplaint(id,status,resolution){return this.rpc("admin_resolve_complaint",{p_complaint_id:id,p_status:status,p_resolution:resolution});},
    async productsForMarkup(){return this.rpc("admin_list_products_for_markup",{});},
    async setProductMarkup(productId,markup,reason){return this.rpc("admin_set_product_markup",{p_product_id:productId,p_markup:markup,p_reason:reason});},
    async setEmployeeRole(userId,approved,reason){return this.rpc("admin_assign_employee_role",{p_user_id:userId,p_approved:approved===true,p_reason:reason});},
    async adminPermissions(userId){return this.rpc("admin_list_user_permissions",{p_user_id:userId});},
    async setPermission(userId,permissionKey,effect,reason){return this.rpc("admin_set_user_permission",{p_user_id:userId,p_permission_key:permissionKey,p_effect:effect,p_reason:reason});},
    async adminIdentities(){return this.rpc("admin_list_identities",{});},
    async reviewIdentity(userId,identityType,approve,reason){return this.rpc("admin_review_identity",{p_user_id:userId,p_identity_type:identityType,p_approve:approve===true,p_reason:reason||""});},
    async reviewIdentityChange(requestId,approve,reason){return this.rpc("admin_review_identity_change",{p_request_id:requestId,p_approve:approve===true,p_reason:reason||""});},
    async supportCreate(subject,portalRole){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("support_conversations").insert({owner_user_id:user.id,portal_role:portalRole,subject}).select().single();if(error)throw error;return data;},
    async supportUpload(conversationId,file){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");if(!file||file.size>5242880||!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type))throw new Error("أرفق صورة أو PDF لا يتجاوز 5 ميغابايت");const path=user.id+"/"+conversationId+"/"+crypto.randomUUID()+"_"+String(file.name||"attachment").replace(/[^a-zA-Z0-9._-]/g,"_");const {error}=await db.storage.from("support-attachments").upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});if(error)throw error;return {path,name:file.name,type:file.type,size:file.size};},
    async supportMarkRead(conversationId){return this.rpc("support_mark_read",{p_conversation_id:conversationId});},
    async assignSupport(conversationId,userId,priority="normal"){return this.rpc("admin_assign_support_conversation",{p_conversation_id:conversationId,p_assigned_to:userId,p_priority:priority});},
    async pushConfig(){return this.rpc("get_push_public_config",{});},
    async savePushSubscription(subscription){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const json=subscription.toJSON();const {error}=await db.from("push_subscriptions").upsert({user_id:user.id,endpoint:json.endpoint,p256dh:json.keys?.p256dh,auth:json.keys?.auth,user_agent:navigator.userAgent,last_used_at:new Date().toISOString()},{onConflict:"endpoint"});if(error)throw error;return true;},
    async providerPreflight(providerId){return this.rpc("admin_record_provider_preflight",{p_provider_id:providerId});},
    async supportSend(conversationId,body,attachments=[]){const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("يلزم تسجيل الدخول");const {data,error}=await db.from("support_messages").insert({conversation_id:conversationId,sender_user_id:user.id,body,attachments}).select().single();if(error)throw error;return data;},
    async supportAgents(){return this.rpc("admin_list_support_agents",{});},
    async assignSupport(conversationId,assignedTo,priority){return this.rpc("admin_assign_support_conversation",{p_conversation_id:conversationId,p_assigned_to:assignedTo||null,p_priority:priority||"normal"});},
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