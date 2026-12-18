import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" }
});
const url = Deno.env.get("SUPABASE_URL")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, service, { auth: { persistSession: false } });

async function encryptProviderSecret(secret: string): Promise<string> {
  const master = Deno.env.get("MERSAL_PROVIDER_ENCRYPTION_KEY");
  if (!master || master.length < 32) throw new Error("يجب ضبط سر التشفير MERSAL_PROVIDER_ENCRYPTION_KEY بطول 32 حرفاً على الأقل");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(master));
  const key = await crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(secret));
  const toB64 = (v: Uint8Array) => btoa(String.fromCharCode(...v));
  return "v1." + toB64(iv) + "." + toB64(new Uint8Array(encrypted));
}

const fail = (e: any): never => { throw new Error(e?.message || "تعذر تنفيذ العملية"); };

async function createUserNotification(userId:string,title:string,message:string,type:string,urlPath="/") {
  const {error}=await admin.from("user_notifications").insert({user_id:userId,title,body:message,notification_type:type,action_url:urlPath});
  if(error)console.error("Mersal notification insert failed",error.message);
}

async function sendUserPush(userId:string,title:string,message:string,urlPath="/") {
  const appUrl=Deno.env.get("MERSAL_APP_URL");
  const secret=Deno.env.get("MERSAL_PUSH_INTERNAL_SECRET");
  if(!appUrl||!secret)return;
  try {
    const endpoint=new URL("/api/push/send",appUrl).toString();
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+secret},body:JSON.stringify({user_id:userId,title,body:message,url:urlPath})});
    if(!response.ok)console.error("Mersal push delivery failed",response.status,await response.text());
  } catch(error) { console.error("Mersal push delivery error",error); }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ error: "Method not allowed" }, 405);

  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) throw new Error("يلزم تسجيل الدخول");
    const userDb = createClient(url, anon, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false }
    });
    const { data: { user }, error: authError } = await userDb.auth.getUser(token);
    if (authError || !user) throw new Error("جلسة غير صالحة");

    const { data: roles, error: rolesError } = await admin.from("user_roles")
      .select("role").eq("user_id", user.id);
    if (rolesError) fail(rolesError);
    const roleNames = (roles || []).map((x: any) => x.role);
    const body = await req.json();
    const employeePermissionByAction:Record<string,string>={
      "admin.assign_captain":"orders.assign",
      "admin.update_operational_settings":"settings.manage",
      "admin.review_application":"applications.review",
      "admin.review_topup":"finance.approve",
      "admin.review_withdrawal":"finance.approve",
      "admin.record_captain_cash_remittance":"finance.approve",
      "admin.list_captain_cash_receivables":"finance.read",
      "admin.platform_statement":"finance.read",
      "admin.reverse_citizen_wallet":"finance.reverse",
      "admin.set_account_status":"users.manage",
      "admin.list_business_categories":"businesses.manage",
      "admin.save_business_category":"businesses.manage",
      "admin.set_business_category_status":"businesses.manage",
      "admin.upsert_delivery_zone":"settings.manage",
      "admin.set_delivery_zone_status":"settings.manage",
      "admin.set_business_operations":"settings.manage",
      "admin.set_zone_operations":"settings.manage",
      "admin.upsert_delivery_price":"settings.manage",
      "admin.set_delivery_price_status":"settings.manage",
      "admin.list_payment_providers":"payments.manage",
      "admin.save_payment_provider":"payments.manage",
      "admin.set_payment_provider_status":"payments.manage",
      "admin.preflight_payment_provider":"payments.manage",
      "admin.upsert_payment_method":"payments.manage",
      "admin.set_payment_method_status":"payments.manage",
      "job.list_applications":"jobs.review",
      "job.review_application":"jobs.review"
    };
    const {data:employeeGrantRows,error:employeeGrantError}=await admin.from("employee_permission_grants").select("permission_key").eq("user_id",user.id).eq("active",true);
    if(employeeGrantError)fail(employeeGrantError);
    const employeePermissions=new Set((employeeGrantRows||[]).map((x:any)=>x.permission_key));
    const hasEmployeePermission=(key:string)=>employeePermissions.has(key);
    const { data: actorProfile, error: actorProfileError } = await admin.from("profiles")
      .select("account_status,account_status_reason,account_status_until").eq("id", user.id).single();
    if (actorProfileError) fail(actorProfileError);
    if (actorProfile?.account_status === "suspended" && !roleNames.includes("admin")
        && !["me","dashboard","wallet.statement"].includes(String(body.action))) {
      throw new Error("حسابك موقوف مؤقتًا من إدارة مِرسال. راجع سبب الإيقاف أو تواصل مع الدعم.");
    }
    const requireRole = (...allowed: string[]) => {
      if (roleNames.includes("admin")) return;
      if (roleNames.includes("employee") && allowed.includes("employee")) {
        const needed=employeePermissionByAction[String(body.action||"")];
        if (!needed || !hasEmployeePermission(needed)) throw new Error("لا تملك الصلاحية المحددة لهذه العملية؛ راجع مدير النظام.");
        return;
      }
      if (!allowed.some(x => roleNames.includes(x))) throw new Error("لا تملك الصلاحية");
    };

    let data: any = null;
    switch (body.action) {
      case "professional.submit_application": {
        if (!roleNames.includes("citizen") || roleNames.includes("captain") || roleNames.includes("business")) {
          throw new Error("يجب استخدام حساب مواطن لإرسال طلب انضمام مهني.");
        }
        if (!user.phone || !user.phone_confirmed_at) {
          throw new Error("يجب التحقق من رقم الجوال قبل إرسال طلب الانضمام.");
        }
        const payload = body.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : {};
        const applicationType = String(body.application_type || "");
        if (!["captain", "business"].includes(applicationType)) throw new Error("نوع طلب الانضمام غير صالح.");
        const fullName = String(payload.full_name || "").trim();
        const phone = String(payload.phone || "").trim();
        const city = String(payload.city || "").trim();
        const workZone = String(payload.work_zone || "").trim();
        const address = String(payload.address || "").trim();
        const digits = (value:string) => value.replace(/\D/g, "");
        if (fullName.length < 4 || fullName.length > 120 || (applicationType === "captain" && fullName.split(/\s+/).length < 4)) throw new Error(applicationType === "captain" ? "أدخل الاسم الرباعي للكابتن." : "أدخل اسم صاحب المنشأة كاملًا.");
        if (digits(phone) !== digits(user.phone)) throw new Error("رقم الجوال في الطلب يجب أن يطابق رقم الحساب الموثّق.");
        if (city.length < 2 || address.length < 5) throw new Error("المحافظة/المدينة والعنوان التفصيلي مطلوبان.");
        if (workZone.length > 120) throw new Error("اسم المنطقة أطول من الحد المسموح.");
        const submittedDocs = Array.isArray(payload.documents) ? payload.documents.slice(0, 15) : [];
        const safeDocs = submittedDocs.filter((doc:any) =>
          doc && typeof doc.storage_path === "string" &&
          doc.storage_path.startsWith(user.id + "/application/") &&
          ["application/pdf","image/jpeg","image/png"].includes(String(doc.mime_type || ""))
        ).map((doc:any) => ({
          document_type: String(doc.document_type || (applicationType + "_application")),
          storage_path: String(doc.storage_path),
          original_file_name: String(doc.original_file_name || "").slice(0,180),
          mime_type: String(doc.mime_type),
          file_size_bytes: Math.max(0, Number(doc.file_size_bytes || 0))
        }));
        if (!safeDocs.length) throw new Error("ارفع وثيقة هوية أو وثيقة داعمة واحدة على الأقل.");
        const paths = safeDocs.map((doc:any) => doc.storage_path);
        const { data: ownedDocs, error: docsError } = await admin.from("user_documents")
          .select("storage_path").eq("user_id", user.id).in("storage_path", paths);
        if (docsError) fail(docsError);
        const ownedPaths = new Set((ownedDocs || []).map((doc:any) => doc.storage_path));
        const verifiedDocs = safeDocs.filter((doc:any) => ownedPaths.has(doc.storage_path));
        if (!verifiedDocs.length) throw new Error("لم يتم العثور على الملفات المرفوعة ضمن مستندات حسابك.");
        const businessData = payload.business_data && typeof payload.business_data === "object" && !Array.isArray(payload.business_data)
          ? payload.business_data : {};
        let businessName:string|null = null, businessType:string|null = null, vehicleType:string|null = null;
        if (applicationType === "captain") {
          vehicleType = String(payload.vehicle_type || "").trim();
          if (!["دراجة نارية","دراجة كهربائية","سيارة","وسيلة أخرى"].includes(vehicleType)) throw new Error("حدد وسيلة التوصيل.");
        } else {
          businessName = String(payload.business_name || "").trim();
          businessType = String(payload.business_type || "").trim();
          if (businessName.length < 2 || businessName.length > 160 || !businessType) throw new Error("اسم المنشأة ونوع النشاط مطلوبان.");
          const { data: category, error: categoryError } = await admin.from("business_categories")
            .select("slug").eq("slug", businessType).eq("active", true).maybeSingle();
          if (categoryError) fail(categoryError);
          if (!category) throw new Error("تصنيف المنشأة غير متاح حاليًا.");
        }
        const record = {
          user_id: user.id, application_type: applicationType, full_name: fullName, phone: user.phone,
          business_name: businessName, business_type: businessType, vehicle_type: vehicleType,
          city, work_zone: workZone || null, address,
          documents: verifiedDocs, business_data: businessData, status: "pending",
          review_reason: null, reviewed_by: null, reviewed_at: null, updated_at: new Date().toISOString()
        };
        const { data: existing, error: existingError } = await admin.from("professional_applications")
          .select("id,status").eq("user_id", user.id).eq("application_type", applicationType).maybeSingle();
        if (existingError) fail(existingError);
        let saved:any;
        if (existing?.status === "pending") throw new Error("لديك طلب انضمام قيد المراجعة بالفعل. يمكنك متابعة حالته من حسابك.");
        if (existing?.status === "approved") throw new Error("تم اعتماد طلبك سابقًا؛ افتح بوابة حسابك المهني.");
        if (existing?.id) {
          const { data: updated, error } = await admin.from("professional_applications")
            .update(record).eq("id", existing.id).select("id,status").single();
          if (error) fail(error);
          saved = updated;
        } else {
          const { data: inserted, error } = await admin.from("professional_applications")
            .insert(record).select("id,status").single();
          if (error) fail(error);
          saved = inserted;
        }
        const { error: auditError } = await admin.from("audit_logs").insert({
          user_id: user.id, action: "professional_application_submitted",
          details: { application_id: saved.id, application_type: applicationType, documents_count: verifiedDocs.length }
        });
        if (auditError) fail(auditError);
        await createUserNotification(user.id, "تم استلام طلب الانضمام", "وصل طلبك إلى إدارة مِرسال وهو الآن قيد المراجعة. سنحدّثك عند اتخاذ القرار.", "application_update", "/apply");
        data = { application_id: saved.id, status: saved.status, message: "تم استلام طلب انضمامك بنجاح وهو قيد المراجعة." };
        break;
      }
      case "me": {
        const { data: profile, error } = await admin.from("profiles")
          .select("id,full_name,phone,email").eq("id", user.id).single();
        if (error) fail(error);
        data = { profile, roles: roleNames };
        break;
      }
      case "dashboard": {
        const { data: profile, error: profileError } = await admin.from("profiles")
          .select("id,full_name,phone,email,created_at,account_status,account_status_reason,account_status_until").eq("id", user.id).single();
        if (profileError) fail(profileError);

        const primaryRole = ["admin", "employee", "captain", "business", "citizen"]
          .find(role => roleNames.includes(role)) || "citizen";
        if (primaryRole === "employee") {
          const can = (...keys:string[]) => keys.some(key => employeePermissions.has(key));
          const wantsOrders = can("orders.read","orders.assign","orders.manage");
          const wantsFinance = can("finance.read","finance.approve");
          const wantsApplications = can("applications.review","captains.review","businesses.review","businesses.manage");
          const wantsUsers = can("users.manage");
          const wantsSettings = can("settings.manage");
          const [ordersResult,topupsResult,withdrawalsResult,appsResult,usersResult,zonesResult,pricesResult,settingsResult,businessesResult] = await Promise.all([
            wantsOrders ? admin.from("orders").select("id,order_number,status,total,created_at,delivery_address").order("created_at",{ascending:false}).limit(30) : Promise.resolve({data:[],error:null}),
            wantsFinance ? admin.from("topup_requests").select("id,user_id,amount,status,created_at").eq("status","pending").order("created_at").limit(50) : Promise.resolve({data:[],error:null}),
            wantsFinance ? admin.from("withdrawal_requests").select("id,user_id,amount,status,created_at").eq("status","pending").order("created_at").limit(50) : Promise.resolve({data:[],error:null}),
            wantsApplications ? admin.from("professional_applications").select("id,user_id,application_type,full_name,phone,business_name,status,created_at").eq("status","pending").order("created_at").limit(50) : Promise.resolve({data:[],error:null}),
            wantsUsers ? admin.from("profiles").select("id,full_name,phone,email,created_at,account_status").order("created_at",{ascending:false}).limit(250) : Promise.resolve({data:[],error:null}),
            wantsSettings ? admin.from("delivery_zones").select("id,name,active,parent_id,zone_level,accepting_orders,service_paused,pause_reason").order("name") : Promise.resolve({data:[],error:null}),
            wantsSettings ? admin.from("delivery_prices").select("id,from_zone,to_zone,price,minimum_fee,active").order("from_zone") : Promise.resolve({data:[],error:null}),
            wantsSettings ? admin.from("platform_settings").select("setting_key,setting_value,description,updated_at").order("setting_key") : Promise.resolve({data:[],error:null}),
            can("businesses.manage","businesses.review","captains.review") ? admin.from("business_profiles").select("user_id,business_name,business_type,city,zone_id,accepting_orders,service_paused,pause_reason").order("business_name") : Promise.resolve({data:[],error:null})
          ]);
          for (const result of [ordersResult,topupsResult,withdrawalsResult,appsResult,usersResult,zonesResult,pricesResult,settingsResult,businessesResult]) if (result.error) fail(result.error);
          const operationalSettings:Record<string,unknown> = {};
          for (const setting of settingsResult.data || []) operationalSettings[setting.setting_key] = setting.setting_value;
          data = {
            profile, roles:roleNames, employee_permissions:[...employeePermissions],
            orders:ordersResult.data||[], topups:topupsResult.data||[], withdrawals:withdrawalsResult.data||[],
            applications:appsResult.data||[], users:usersResult.data||[], zones:zonesResult.data||[],
            delivery_prices:pricesResult.data||[], operational_settings:operationalSettings,
            businesses:businessesResult.data||[],
            stats:{users:wantsUsers?(usersResult.data||[]).length:0,orders:wantsOrders?(ordersResult.data||[]).length:0}
          };
          break;
        }
        let wallet: any = null;
        let transactions: any[] = [];
        let products: any[] = [];
        if (["citizen", "captain", "business"].includes(primaryRole)) {
          const { data: w, error: walletError } = await admin.from("wallets")
            .select("id,balance,currency,wallet_type")
            .eq("owner_id", user.id).eq("wallet_type", primaryRole).maybeSingle();
          if (walletError) fail(walletError);
          wallet = w;
          if (wallet) {
            const { data: tx, error: txError } = await admin.from("wallet_transactions")
              .select("id,amount,direction,kind,reference_id,description,created_at")
              .eq("wallet_id", wallet.id).order("created_at", { ascending: false }).limit(30);
            if (txError) fail(txError);
            transactions = tx || [];
          }
        }

        let ordersQuery = admin.from("orders")
          .select("id,citizen_id,business_id,captain_id,delivery_fee,items_total,total,merchant_due,captain_due,captain_earning,order_number,status,payment_method,payment_status,settled_at,delivery_address,notes,created_at,delivered_at,order_items(id,product_name_snapshot,quantity,customer_unit_price,line_total,merchant_line_total)")
          .order("created_at", { ascending: false }).limit(30);
        if (primaryRole === "citizen") ordersQuery = ordersQuery.eq("citizen_id", user.id);
        else if (primaryRole === "captain") ordersQuery = ordersQuery.eq("captain_id", user.id);
        else if (primaryRole === "business") ordersQuery = ordersQuery.eq("business_id", user.id);
        else requireRole("admin", "employee");
        const { data: orders, error: ordersError } = await ordersQuery;
        if (ordersError) fail(ordersError);

        let paymentMethods: any[] = [];
        let zones: any[] = [], deliveryPrices: any[] = [];
        if (primaryRole === "citizen") {
          const { data: p, error: productError } = await admin.from("business_products").select("id,business_id,name,description,category,price,image_path,track_inventory,stock_quantity,low_stock_threshold,unit_label,product_options,customer_markup_enabled,customer_markup_mode,customer_markup_value,business_profiles!inner(business_name,accepting_orders,service_paused,zone_id)").eq("active", true).eq("business_profiles.accepting_orders", true).eq("business_profiles.service_paused", false).order("created_at", { ascending: false }).limit(100);
          if (productError) fail(productError);
          const { data: markupRows, error: markupError } = await admin.from("platform_settings")
            .select("setting_key,setting_value").in("setting_key",["merchant_markup_enabled","merchant_markup_mode","merchant_markup_value"]);
          if (markupError) fail(markupError);
          const markupSettings:Record<string,any> = Object.fromEntries((markupRows||[]).map((x:any)=>[x.setting_key,x.setting_value]));
          const globalMarkupEnabled = markupSettings.merchant_markup_enabled === true;
          const globalMarkupMode = markupSettings.merchant_markup_mode === "percent" ? "percent" : "fixed";
          const globalMarkupValue = Math.max(0,Number(markupSettings.merchant_markup_value ?? 0));
          products = (p || []).map((product:any) => {
            const base = Number(product.price);
            const enabled = globalMarkupEnabled && product.customer_markup_enabled !== false;
            const mode = product.customer_markup_mode || globalMarkupMode;
            const value = product.customer_markup_value == null ? globalMarkupValue : Math.max(0,Number(product.customer_markup_value));
            const markup = enabled ? (mode === "percent" ? base * value / 100 : value) : 0;
            return {...product,merchant_markup:Number(markup.toFixed(2)),customer_price:Number((base+markup).toFixed(2))};
          });
          const { data: methods, error: methodsError } = await admin.from("payment_methods")
            .select("id,name,account_name,account_number,instructions,logo_path")
            .eq("active", true).order("name");
          if (methodsError) fail(methodsError);
          paymentMethods = methods || [];
        }
        const isAdmin = roleNames.includes("admin");
        const [zonesResult, pricesResult] = await Promise.all([
          admin.from("delivery_zones").select("id,name,active,parent_id,zone_level,accepting_orders,service_paused,pause_reason,sort_order").eq("active", true).eq("accepting_orders", true).eq("service_paused", false).order("sort_order").order("name"),
          admin.from("delivery_prices").select("id,from_zone,to_zone,price,included_km,extra_km_rate,minimum_fee,active").eq("active", true)
        ]);
        if (zonesResult.error) fail(zonesResult.error);
        if (pricesResult.error) fail(pricesResult.error);
        zones = zonesResult.data || [];
        if (primaryRole === "citizen" && zones.length) {
          const availability = await Promise.all(zones.map(async (zone:any) => {
            const { data: open, error } = await admin.rpc("mersal_zone_is_open", { p_zone_id: zone.id });
            if (error) fail(error);
            return open === true;
          }));
          zones = zones.filter((_:any,index:number) => availability[index]);
        }
        deliveryPrices = pricesResult.data || [];

        let stats = { users: 0, orders: 0 };
        let topups: any[] = [], withdrawals: any[] = [], applications: any[] = [], adminPaymentMethods: any[] = [], businesses: any[] = [], users: any[] = [];
        if (["admin", "employee"].some(role => roleNames.includes(role))) {
          const [usersResult, ordersResult, topupsResult, withdrawalsResult, appsResult, paymentMethodsResult, allZonesResult, allPricesResult, businessesResult] = await Promise.all([
            admin.from("profiles").select("id", { count: "exact", head: true }),
            admin.from("orders").select("id", { count: "exact", head: true }),
            admin.from("topup_requests").select("id,user_id,amount,method_id,reference,receipt_path,status,created_at")
              .eq("status", "pending").order("created_at", { ascending: true }).limit(50),
            admin.from("withdrawal_requests").select("id,user_id,amount,provider,destination,status,created_at")
              .eq("status", "pending").order("created_at", { ascending: true }).limit(50),
            admin.from("professional_applications").select("id,user_id,application_type,full_name,phone,business_name,business_type,vehicle_type,city,work_zone,address,documents,status,created_at")
              .eq("status", "pending").order("created_at", { ascending: true }).limit(50),
            admin.from("payment_methods").select("id,name,account_name,account_number,instructions,logo_path,active").order("name"),
            admin.from("delivery_zones").select("id,name,active,parent_id,zone_level,accepting_orders,service_paused,pause_reason,sort_order").order("sort_order").order("name"),
            admin.from("delivery_prices").select("id,from_zone,to_zone,price,included_km,extra_km_rate,minimum_fee,active").order("from_zone"),
            admin.from("business_profiles").select("user_id,business_name,business_type,city,zone_id,accepting_orders,service_paused,pause_reason").order("business_name")
          ]);
          if (usersResult.error) fail(usersResult.error);
          if (ordersResult.error) fail(ordersResult.error);
          if (topupsResult.error) fail(topupsResult.error);
          if (withdrawalsResult.error) fail(withdrawalsResult.error);
          if (appsResult.error) fail(appsResult.error);
          if (paymentMethodsResult.error) fail(paymentMethodsResult.error);
          if (allZonesResult.error) fail(allZonesResult.error);
          if (allPricesResult.error) fail(allPricesResult.error);
          if (businessesResult.error) fail(businessesResult.error);
          stats = { users: usersResult.count || 0, orders: ordersResult.count || 0 };
          topups = topupsResult.data || [];
          withdrawals = withdrawalsResult.data || [];
          applications = appsResult.data || [];
          adminPaymentMethods = paymentMethodsResult.data || [];
          zones = allZonesResult.data || [];
          deliveryPrices = allPricesResult.data || [];
          businesses = businessesResult.data || [];
          const [profilesResult, roleRowsResult, allWalletsResult] = await Promise.all([
            admin.from("profiles").select("id,full_name,phone,email,created_at,account_status,account_status_reason,account_status_until").order("created_at",{ascending:false}).limit(250),
            admin.from("user_roles").select("user_id,role").limit(1000),
            admin.from("wallets").select("owner_id,id,balance,currency,wallet_type").limit(750)
          ]);
          if (profilesResult.error) fail(profilesResult.error);
          if (roleRowsResult.error) fail(roleRowsResult.error);
          if (allWalletsResult.error) fail(allWalletsResult.error);
          users = (profilesResult.data || []).map((p:any) => ({
            ...p,
            roles: (roleRowsResult.data || []).filter((r:any)=>r.user_id===p.id).map((r:any)=>r.role),
            wallets: (allWalletsResult.data || []).filter((w:any)=>w.owner_id===p.id),
            wallet: (allWalletsResult.data || []).find((w:any)=>w.owner_id===p.id && w.wallet_type==="citizen") || null
          }));
          topups = topups.map((item:any)=>{const profile=(profilesResult.data||[]).find((p:any)=>p.id===item.user_id);return {...item,full_name:profile?.full_name||"مواطن",phone:profile?.phone||null};});
        }

        const { data: settingRows, error: settingsError } = await admin.from("platform_settings")
          .select("setting_key,setting_value,description,updated_at").order("setting_key");
        if (settingsError && settingsError.code !== "42P01") fail(settingsError);
        const operationalSettings: Record<string, unknown> = {};
        for (const setting of settingRows || []) operationalSettings[setting.setting_key] = setting.setting_value;

        let application: any = null, business: any = null;
        if (primaryRole === "captain" || primaryRole === "business") {
          const { data: app, error } = await admin.from("professional_applications")
            .select("id,status,review_reason,application_type")
            .eq("user_id", user.id).eq("application_type", primaryRole).maybeSingle();
          if (error) fail(error);
          application = app;
        }
        if (primaryRole === "business") {
          const { data: p, error: productError } = await admin.from("business_products").select("id,name,description,category,price,image_path,active,created_at,track_inventory,stock_quantity,low_stock_threshold,unit_label,product_options").eq("business_id", user.id).order("created_at", { ascending: false });
          if (productError) fail(productError);
          products = p || [];
          const { data: b, error } = await admin.from("business_profiles")
            .select("business_name,business_type,city,address").eq("user_id", user.id).maybeSingle();
          if (error) fail(error);
          business = b;
        }
        data = {
          profile, roles: roleNames, employee_permissions:[...employeePermissions], wallet, transactions, orders: orders || [],
          payment_methods: paymentMethods, professional_status: application?.status || null,
          application, business, products, stats, topups, withdrawals, applications, admin_payment_methods: adminPaymentMethods, zones, delivery_prices: deliveryPrices, operational_settings: operationalSettings, businesses, users
        };
        break;
      }
      case "citizen.create_order": {
        requireRole("citizen");
        const items = Array.isArray(body.items) ? body.items : [];
        const {data:result,error}=await userDb.rpc("create_citizen_order_api",{
          p_business_id:String(body.business_id||""),p_to_zone:String(body.to_zone||""),
          p_delivery_address:String(body.delivery_address||""),p_notes:String(body.notes||""),
          p_items:items,p_idempotency_key:String(body.idempotency_key||"")
        });
        if(error)fail(error);
        const order=result as {order_number:string;total:number;replayed?:boolean};
        if(!order.replayed){const message="وصل طلب جديد "+String(order.order_number||"")+" بقيمة "+String(order.total||0)+" شيكل.";await createUserNotification(String(body.business_id),"طلب جديد في مِرسال",message,"new_order","/portal/business");await sendUserPush(String(body.business_id),"طلب جديد في مِرسال",message,"/portal/business");}
        data=order;break;
      }
      case "citizen.create_multi_business_order": {
        requireRole("citizen");
        const orders=Array.isArray(body.orders)?body.orders:[];
        const {data:result,error}=await userDb.rpc("create_citizen_multi_order_with_coupon",{p_orders:orders,p_idempotency_key:String(body.idempotency_key||""),p_coupon_code:String(body.coupon_code||"")});
        if(error)fail(error);
        const created=(result?.orders||[]) as Array<{order_number:string;total:number;replayed?:boolean}>;
        for(let index=0;index<created.length;index++){if(!created[index].replayed){const businessId=String(orders[index]?.business_id||"");const message="وصل طلب جديد "+String(created[index].order_number||"")+" بقيمة "+String(created[index].total||0)+" شيكل.";await createUserNotification(businessId,"طلب جديد في مِرسال",message,"new_order","/portal/business");await sendUserPush(businessId,"طلب جديد في مِرسال",message,"/portal/business");}}
        data=result;break;
      }
      case "citizen.submit_topup": {
        requireRole("citizen");
        const { data: topupSetting, error: topupSettingError } = await admin.from("platform_settings").select("setting_value").eq("setting_key","manual_topups_enabled").maybeSingle();
        if (topupSettingError) fail(topupSettingError);
        if (topupSetting?.setting_value === false) throw new Error("طلبات شحن المحافظ متوقفة مؤقتًا من الإدارة.");
        const { data: result, error } = await userDb.rpc("submit_manual_topup", {
          p_amount: Number(body.amount), p_method_id: body.method_id || null,
          p_receipt_path: String(body.receipt_path || ""), p_reference: body.reference || null
        });
        if (error) fail(error);
        data = result;
        const [adminRows,financeRows]=await Promise.all([
          admin.from("user_roles").select("user_id").eq("role","admin"),
          admin.from("employee_permission_grants").select("user_id").eq("permission_key","finance.approve").eq("active",true)
        ]);
        if(adminRows.error)fail(adminRows.error);if(financeRows.error)fail(financeRows.error);
        const recipients=[...new Set([...(adminRows.data||[]).map((x:any)=>x.user_id),...(financeRows.data||[]).map((x:any)=>x.user_id)])];
        await Promise.all(recipients.map(async (id:string)=>{const message="وصل طلب شحن جديد بقيمة "+Number(body.amount).toFixed(2)+" شيكل. افتح مركز المدفوعات لمراجعة الإيصال.";await createUserNotification(id,"طلب شحن محفظة جديد",message,"wallet_topup","/admin/payments");await sendUserPush(id,"طلب شحن محفظة جديد",message,"/admin/payments");}));
        break;
      }
      case "job.submit_application": {
        requireRole("citizen");
        const p = body.payload || {};
        const allowedJobs = ["captain","marketer","content_creator","support_agent","field_coordinator"];
        const jobCode = String(p.job_code || "");
        const fullName = String(p.full_name || "").trim().slice(0,120);
        const phone = String(p.phone || "").trim().slice(0,30);
        const country = String(p.country || "").trim().slice(0,80);
        const city = String(p.city || "").trim().slice(0,100);
        if (!allowedJobs.includes(jobCode)) throw new Error("الوظيفة المختارة غير متاحة");
        if (fullName.length < 2 || phone.length < 6 || country.length < 2 || city.length < 2) throw new Error("أكمل الاسم ورقم الهاتف والدولة والمدينة");
        if (p.requirements_confirmed !== true) throw new Error("يجب تأكيد قراءة متطلبات الوظيفة");
        const portfolio = String(p.portfolio_url || "").trim();
        if (portfolio && !/^https:\/\//i.test(portfolio)) throw new Error("رابط الأعمال يجب أن يبدأ بـ https://");
        const titles:Record<string,string> = {captain:"كابتن توصيل",marketer:"مسوّق",content_creator:"مقدّم/ة محتوى",support_agent:"موظف دعم العملاء",field_coordinator:"منسق ميداني"};
        const record = {
          user_id:user.id, job_code:jobCode, job_title:titles[jobCode], full_name:fullName, phone,
          email:String(p.email || user.email || "").trim().slice(0,254) || null,
          country, city, work_area:String(p.work_area || "").trim().slice(0,100) || null,
          address:String(p.address || "").trim().slice(0,240) || null,
          skills:String(p.skills || "").trim().slice(0,2000) || null,
          experience:String(p.experience || "").trim().slice(0,3000) || null,
          availability:String(p.availability || "").trim().slice(0,300) || null,
          portfolio_url:portfolio || null,
          answers:p.answers && typeof p.answers === "object" && !Array.isArray(p.answers) ? p.answers : {},
          requirements_confirmed:true
        };
        const {data:result,error}=await admin.from("job_applications").insert(record).select("id,job_title,status,created_at").single();
        if(error) {
          if(error.code==="23505") throw new Error("لديك طلب قائم أو مقبول لهذه الوظيفة بالفعل");
          fail(error);
        }
        data=result;
        break;
      }
      case "job.list_applications": {
        requireRole("admin","employee");
        let query=admin.from("job_applications").select("id,user_id,job_code,job_title,full_name,phone,email,country,city,work_area,address,skills,experience,availability,portfolio_url,answers,requirements_confirmed,status,review_reason,created_at,reviewed_at").order("created_at",{ascending:false}).limit(250);
        if(body.status && ["pending","under_review","accepted","rejected"].includes(String(body.status))) query=query.eq("status",String(body.status));
        const {data:rows,error}=await query;
        if(error) fail(error);
        data=rows||[];
        break;
      }
      case "job.review_application": {
        requireRole("admin","employee");
        const status=String(body.status||"");
        if(!["under_review","accepted","rejected"].includes(status)) throw new Error("حالة المراجعة غير صالحة");
        const reason=String(body.reason||"").trim().slice(0,1000);
        if(status==="rejected" && !reason) throw new Error("اكتب سبب الرفض قبل الحفظ");
        const {data:result,error}=await admin.from("job_applications").update({
          status,review_reason:reason||null,reviewed_by:user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()
        }).eq("id",String(body.application_id||"")).select("id,user_id,job_title,status,review_reason").single();
        if(error) fail(error);
        await admin.from("audit_logs").insert({user_id:user.id,action:"admin.job_application_reviewed",details:result});
        await sendUserPush(result.user_id,"تحديث طلب التوظيف","تم تحديث حالة طلبك لوظيفة "+result.job_title+".","/careers");
        data=result;
        break;
      }
      case "professional.submit_application": {
        requireRole("citizen");
        const p = body.payload || {};
        const { data: result, error } = await userDb.rpc("submit_professional_application_v2", {
          p_type: String(body.application_type || ""), p_full_name: String(p.full_name || ""),
          p_phone: String(p.phone || ""), p_business_name: p.business_name || null,
          p_business_type: p.business_type || null, p_vehicle_type: p.vehicle_type || null,
          p_city: p.city || null, p_work_zone: p.work_zone || null,
          p_address: p.address || null, p_documents: p.documents || [], p_business_data: p.business_data || {}
        });
        if (error) fail(error);
        data = result;
        break;
      }
      case "professional.request_withdrawal": {
        requireRole("captain", "business");
        const { data: result, error } = await userDb.rpc("request_withdrawal", {
          p_amount: Number(body.amount), p_provider: String(body.provider || ""),
          p_destination: String(body.destination || "")
        });
        if (error) fail(error);
        data = result;
        break;
      }
      case "professional.update_order_status": {
        requireRole("captain", "business", "admin", "employee");
        if(body.status==="delivered" && body.cash_collected_confirmed!==true) {
          throw new Error("يجب تأكيد استلام المبلغ النقدي كاملاً قبل إغلاق الطلب");
        }
        const { data: result, error } = await userDb.rpc("update_order_status_secure", {
          p_order_id: body.order_id, p_new_status: body.status,
          p_note: body.status==="delivered" ? "cash_collected_confirmed" : (body.note || null)
        });
        if (error) fail(error);
        const {data:changedOrder}=await admin.from("orders").select("citizen_id,captain_id,business_id,status").eq("id",body.order_id).maybeSingle();
        if(changedOrder){
          const recipients=[...new Set([changedOrder.citizen_id,changedOrder.captain_id,changedOrder.business_id].filter((x:any)=>typeof x==="string"))] as string[];
          const statusLabel=String(body.status||"تم تحديث الطلب");
          await Promise.all(recipients.map(async id=>{
            const {data:recipientRoles}=await admin.from("user_roles").select("role").eq("user_id",id);
            const portalPath=(recipientRoles||[]).some((x:any)=>x.role==="citizen")?"/customer/orders":"/portal/orders";
            const message="تم تحديث حالة الطلب: "+statusLabel;await createUserNotification(id,"تحديث طلب مِرسال",message,"order_update",portalPath);await sendUserPush(id,"تحديث طلب مِرسال",message,portalPath);
          }));
        }
        data = result;
        break;
      }
      case "admin.platform_statement": {
        requireRole("admin");
        let accountQuery = admin.from("platform_accounts").select("id,account_code,account_name,currency,balance,active");
        if (body.account_id) accountQuery = accountQuery.eq("id",String(body.account_id));
        else accountQuery = accountQuery.eq("account_code","company_wallet");
        const { data: treasury, error: treasuryError } = await accountQuery.maybeSingle();
        if (treasuryError) fail(treasuryError);
        if (!treasury) throw new Error("حساب خزينة مِرسال غير موجود");
        const { data: treasuryRows, error: treasuryRowsError, count: treasuryCount } = await admin.from("platform_account_transactions")
          .select("id,amount,direction,kind,reference_id,description,created_at",{count:"exact"})
          .eq("platform_account_id",treasury.id).order("created_at",{ascending:false}).limit(5000);
        if (treasuryRowsError) fail(treasuryRowsError);
        data = {
          account:treasury,
          transactions:(treasuryRows||[]).reverse(),
          total_transactions:treasuryCount||0,
          truncated:(treasuryCount||0)>5000,
          generated_at:new Date().toISOString(),
          brand:{name:"مِرسال للنقليات والخدمات اللوجستية",slogan:"مِرسال… طريقك الأسرع للوصول"}
        };
        break;
      }
      case "wallet.statement": {
        const isAdministrator = roleNames.includes("admin");
        const targetUserId = isAdministrator && body.user_id ? String(body.user_id) : user.id;
        if (!isAdministrator && targetUserId !== user.id) throw new Error("لا يمكنك عرض كشف حساب مستخدم آخر");
        let walletQuery = admin.from("wallets").select("id,owner_id,wallet_type,balance,currency");
        if (body.wallet_id) walletQuery = walletQuery.eq("id",String(body.wallet_id)).eq("owner_id",targetUserId);
        else {
          const requestedType = String(body.wallet_type || "citizen");
          if (!isAdministrator && !roleNames.includes(requestedType)) throw new Error("نوع المحفظة غير متاح لهذا الحساب");
          walletQuery = walletQuery.eq("owner_id",targetUserId).eq("wallet_type",requestedType);
        }
        const { data: statementWallet, error: statementWalletError } = await walletQuery.maybeSingle();
        if (statementWalletError) fail(statementWalletError);
        if (!statementWallet) throw new Error("المحفظة المطلوبة غير موجودة");
        const { data: statementProfile, error: statementProfileError } = await admin.from("profiles")
          .select("id,full_name,phone,email").eq("id",targetUserId).single();
        if (statementProfileError) fail(statementProfileError);
        const { data: statementRows, error: statementRowsError, count: statementCount } = await admin.from("wallet_transactions")
          .select("id,amount,direction,kind,reference_id,description,created_at",{count:"exact"})
          .eq("wallet_id",statementWallet.id).order("created_at",{ascending:false}).limit(5000);
        if (statementRowsError) fail(statementRowsError);
        data = {
          profile: statementProfile,
          wallet: statementWallet,
          transactions: (statementRows || []).reverse(),
          total_transactions: statementCount || 0,
          truncated: (statementCount || 0) > 5000,
          generated_at: new Date().toISOString(),
          brand: { name:"مِرسال للنقليات والخدمات اللوجستية", slogan:"مِرسال… طريقك الأسرع للوصول" }
        };
        break;
      }
      case "wallet.lookup_recipient": {
        requireRole("citizen", "captain", "business");
        const rawPhone=String(body.phone||"").trim();
        if(!rawPhone)throw new Error("أدخل رقم هاتف المستلم.");
        let digits=rawPhone.replace(/\D/g,"");
        if(digits.startsWith("00"))digits=digits.slice(2);
        const national=digits.startsWith("970")||digits.startsWith("972")?"0"+digits.slice(3):digits;
        const local=national.startsWith("0")?national:"0"+national;
        const subscriber=local.slice(1);
        const phoneCandidates=[...new Set([rawPhone,local,"+970"+subscriber,"+972"+subscriber])];
        const {data:matches,error}=await admin.from("profiles").select("id,full_name,phone,account_status").in("phone",phoneCandidates).neq("id",user.id).limit(2);
        if(error)fail(error);
        if(!matches||matches.length!==1)throw new Error("لم يتم العثور على مستلم واحد بهذا الرقم.");
        const recipient=matches[0];
        if(recipient.account_status==="suspended")throw new Error("حساب المستلم موقوف ولا يمكن استقبال التحويلات.");
        const {data:recipientRoles,error:recipientRolesError}=await admin.from("user_roles").select("role").eq("user_id",recipient.id);
        if(recipientRolesError)fail(recipientRolesError);
        const allowed=(recipientRoles||[]).map((x:any)=>x.role).filter((x:string)=>["citizen","captain","business"].includes(x));
        if(!allowed.length)throw new Error("هذا الحساب لا يملك محفظة داخلية مؤهلة للتحويل.");
        data={recipient_id:recipient.id,full_name:recipient.full_name,phone:recipient.phone,roles:allowed};
        break;
      }
      case "wallet.transfer": {
        requireRole("citizen", "captain", "business");
        const { data: result, error } = await userDb.rpc("transfer_wallet_by_phone_confirmed", {
          p_recipient_phone: String(body.phone || ""), p_amount: Number(body.amount),
          p_note: body.note || null,p_expected_recipient_id:String(body.expected_recipient_id||"")
        });
        if (error) fail(error);
        const {data:transferRow}=await admin.from("wallet_transfers").select("recipient_user_id").eq("id",result).maybeSingle();
        if(transferRow?.recipient_user_id){
          const {data:recipientRoles}=await admin.from("user_roles").select("role").eq("user_id",transferRow.recipient_user_id);
          const recipientPath=(recipientRoles||[]).some((x:any)=>x.role==="citizen")?"/customer/wallet":"/portal/wallet";
          await sendUserPush(transferRow.recipient_user_id,"تحويل وارد إلى محفظتك","تم استلام تحويل داخلي جديد في محفظتك.",recipientPath);
        }
        data = result;
        break;
      }
      case "admin.set_account_status": {
        requireRole("admin");
        const { data: result, error } = await userDb.rpc("admin_set_account_status", {
          p_user_id: String(body.user_id || ""),
          p_status: String(body.status || ""),
          p_reason: String(body.reason || ""),
          p_until: body.until || null
        });
        if (error) fail(error);
        await sendUserPush(String(body.user_id||""),"تحديث حالة حسابك","تم تحديث حالة حسابك في مِرسال: "+String(body.status||""),"/");
        data = { event_id: result };
        break;
      }
      case "admin.reverse_citizen_wallet": {
        requireRole("admin");
        const { data: result, error } = await userDb.rpc("mersal_admin_reverse_citizen_wallet", {
          p_wallet_id: String(body.wallet_id || ""),
          p_amount: Number(body.amount),
          p_reason: String(body.reason || ""),
          p_request_key: String(body.request_key || "")
        });
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.lookup_citizen_wallet": {
        requireRole("admin");
        const rawPhone=String(body.phone||"").trim();
        if(!rawPhone)throw new Error("أدخل رقم جوال المواطن.");
        let digits=rawPhone.replace(/\D/g,"");
        if(digits.startsWith("00"))digits=digits.slice(2);
        const national=digits.startsWith("970")||digits.startsWith("972")?"0"+digits.slice(3):digits;
        const local=national.startsWith("0")?national:"0"+national;
        const subscriber=local.slice(1);
        const candidates=[...new Set([rawPhone,local,"+970"+subscriber,"+972"+subscriber])];
        const {data:matches,error:matchError}=await admin.from("profiles")
          .select("id,full_name,phone,account_status").in("phone",candidates).limit(2);
        if(matchError)fail(matchError);
        if(!matches||matches.length!==1)throw new Error("لم يتم العثور على حساب مواطن واحد بهذا الرقم.");
        const citizen=matches[0];
        if(citizen.account_status!=="active")throw new Error("حساب المواطن غير نشط ولا يمكن إضافة رصيد إليه.");
        const {data:roles,error:rolesLookupError}=await admin.from("user_roles").select("role").eq("user_id",citizen.id);
        if(rolesLookupError)fail(rolesLookupError);
        if(!(roles||[]).some((x:any)=>x.role==="citizen"))throw new Error("الرقم لا يعود إلى حساب مواطن.");
        const {data:wallet,error:walletError}=await admin.from("wallets")
          .select("id,balance,currency").eq("owner_id",citizen.id).eq("wallet_type","citizen").maybeSingle();
        if(walletError)fail(walletError);
        if(!wallet)throw new Error("لا توجد محفظة مواطن لهذا الحساب.");
        data={citizen_id:citizen.id,full_name:citizen.full_name,phone:citizen.phone,
          wallet_id:wallet.id,balance:wallet.balance,currency:wallet.currency};
        break;
      }
      case "admin.grant_citizen_wallet": {
        requireRole("admin");
        const {data:result,error}=await userDb.rpc("mersal_admin_grant_citizen_wallet",{
          p_citizen_id:String(body.citizen_id||""),
          p_amount:Number(body.amount),
          p_currency:String(body.currency||"ILS"),
          p_reason:String(body.reason||""),
          p_request_key:String(body.request_key||"")
        });
        if(error)fail(error);
        const {data:profile}=await admin.from("profiles").select("full_name").eq("id",String(body.citizen_id||"")).maybeSingle();
        const message="تمت إضافة "+Number(body.amount).toFixed(2)+" "+String(body.currency||"ILS")+" إلى محفظتك كمنحة دعم من مِرسال.";
        if(!result?.duplicate){
          await createUserNotification(String(body.citizen_id||""),"إضافة رصيد إلى محفظتك",message,"wallet_grant","/customer/wallet");
          await sendUserPush(String(body.citizen_id||""),"إضافة رصيد إلى محفظتك",message,"/customer/wallet");
        }
        data={...result,full_name:profile?.full_name||null};
        break;
      }
      case "admin.list_wallet_grants": {
        requireRole("admin");
        const {data:rows,error}=await admin.from("wallet_grant_requests")
          .select("id,citizen_id,amount,currency,reason,created_by,wallet_transaction_id,created_at")
          .order("created_at",{ascending:false}).limit(50);
        if(error)fail(error);
        const ids=[...new Set((rows||[]).map((x:any)=>x.citizen_id))];
        const {data:profiles,error:profilesError}=ids.length
          ? await admin.from("profiles").select("id,full_name,phone").in("id",ids)
          : {data:[],error:null};
        if(profilesError)fail(profilesError);
        const profileMap=new Map((profiles||[]).map((x:any)=>[x.id,x]));
        data=(rows||[]).map((x:any)=>({...x,full_name:profileMap.get(x.citizen_id)?.full_name||null,phone:profileMap.get(x.citizen_id)?.phone||null}));
        break;
      }
      case "admin.review_topup": {
        requireRole("admin", "employee");
        const approved = body.approved === true;
        const rpc = approved ? "admin_approve_topup" : "admin_reject_topup";
        const args = approved
          ? { p_request_id: body.request_id }
          : { p_request_id: body.request_id, p_reason: String(body.reason || "") };
        const { data: result, error } = await userDb.rpc(rpc, args);
        if (error) fail(error);
        const {data:topup}=await admin.from("topup_requests").select("user_id").eq("id",body.request_id).maybeSingle();
        if(topup?.user_id){
          const message=approved?"تم اعتماد طلب شحن محفظتك وإضافة الرصيد.":"تم رفض طلب شحن المحفظة. السبب: "+String(body.reason||"يرجى مراجعة الإدارة.");
          await createUserNotification(topup.user_id,"تحديث طلب شحن المحفظة",message,"wallet_topup_review","/customer/wallet");
          await sendUserPush(topup.user_id,"تحديث طلب شحن المحفظة",message,"/customer/wallet");
        }
        data = result;
        break;
      }
      case "captain.get_presence": {
        requireRole("captain");
        const {data:presence,error}=await admin.from("captain_profiles").select("is_online,last_seen_at,vehicle_type,city,work_zone").eq("user_id",user.id).maybeSingle();
        if(error)fail(error); data=presence||{is_online:false,last_seen_at:null}; break;
      }
      case "captain.set_presence": {
        requireRole("captain");
        const online=body.is_online===true;
        const {data:presence,error}=await admin.from("captain_profiles").update({is_online:online,last_seen_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("user_id",user.id).select("is_online,last_seen_at").single();
        if(error)fail(error); data=presence; break;
      }
      case "captain.share_location": {
        requireRole("captain");
        const latitude=Number(body.latitude),longitude=Number(body.longitude),accuracy=Number(body.accuracy_meters||0);
        if(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)throw new Error("إحداثيات الموقع غير صحيحة");
        if(Number.isFinite(accuracy)&&accuracy>10000)throw new Error("دقة الموقع ضعيفة؛ حاول في مكان مفتوح");
        const now=new Date();
        const {data:location,error}=await admin.from("user_location_shares").upsert({user_id:user.id,latitude,longitude,accuracy_meters:Number.isFinite(accuracy)?accuracy:null,captured_at:now.toISOString(),expires_at:new Date(now.getTime()+10*60*1000).toISOString()},{onConflict:"user_id"}).select("latitude,longitude,accuracy_meters,captured_at,expires_at").single();
        if(error)fail(error);
        await admin.from("captain_profiles").update({last_seen_at:now.toISOString(),updated_at:now.toISOString()}).eq("user_id",user.id);
        data=location; break;
      }
      case "business.get_operations": {
        requireRole("business");
        const [hoursResult,staffResult,ordersResult,conversationsResult]=await Promise.all([
          admin.from("business_hours").select("day_of_week,opens_at,closes_at,is_closed,delivery_enabled,pickup_enabled").eq("business_id",user.id).order("day_of_week"),
          admin.from("business_staff").select("id,full_name,phone,staff_role,shift_start,shift_end,work_days,active,created_at").eq("business_id",user.id).order("created_at",{ascending:false}),
          admin.from("orders").select("id,order_number,status,total,merchant_due,items_total,created_at,delivery_address,notes").eq("business_id",user.id).gte("created_at",new Date(Date.now()-30*86400000).toISOString()).order("created_at",{ascending:false}).limit(500),
          admin.from("business_conversations").select("id,customer_id,order_id,subject,status,last_message_at").eq("business_id",user.id).order("last_message_at",{ascending:false}).limit(50)
        ]);
        if(hoursResult.error)fail(hoursResult.error); if(staffResult.error)fail(staffResult.error);
        if(ordersResult.error)fail(ordersResult.error); if(conversationsResult.error)fail(conversationsResult.error);
        const orders=ordersResult.data||[];
        const now=new Date();
        const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Gaza",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(now);
        const part=(type:string)=>parts.find(x=>x.type===type)?.value||"00";
        const localDate=part("year")+"-"+part("month")+"-"+part("day");
        const localAsUtc=Date.UTC(Number(part("year")),Number(part("month"))-1,Number(part("day")),Number(part("hour")),Number(part("minute")),Number(part("second")));
        const offset=localAsUtc-Math.floor(now.getTime()/1000)*1000;
        const todayStart=new Date(Date.parse(localDate+"T00:00:00Z")-offset);
        const completed=orders.filter((o:any)=>!["rejected","cancelled"].includes(o.status));
        const today=completed.filter((o:any)=>new Date(o.created_at)>=todayStart);
        const revenue=today.reduce((sum:number,o:any)=>sum+Number(o.merchant_due??o.items_total??0),0);
        const conversations=conversationsResult.data||[];
        const customerIds=[...new Set(conversations.map((x:any)=>x.customer_id))];
        let customers:Record<string,string>={};
        if(customerIds.length){
          const {data:profiles,error}=await admin.from("profiles").select("id,full_name").in("id",customerIds);
          if(error)fail(error);
          customers=Object.fromEntries((profiles||[]).map((x:any)=>[x.id,x.full_name||"عميل"]));
        }
        data={
          hours:hoursResult.data||[],staff:staffResult.data||[],
          analytics:{today_orders:today.length,today_revenue:Number(revenue.toFixed(2)),average_order:today.length?Number((revenue/today.length).toFixed(2)):0,orders_30_days:completed.length},
          conversations:conversations.map((x:any)=>({...x,customer_name:customers[x.customer_id]||"عميل"}))
        };
        break;
      }
      case "business.save_hours": {
        requireRole("business");
        const rows=Array.isArray(body.hours)?body.hours:[];
        if(rows.length!==7)throw new Error("يجب تحديد ساعات العمل للأيام السبعة");
        const normalized=rows.map((x:any)=>{
          const day=Number(x.day_of_week);
          const closed=x.is_closed===true;
          const opens=String(x.opens_at||"");
          const closes=String(x.closes_at||"");
          if(!Number.isInteger(day)||day<0||day>6)throw new Error("يوم عمل غير صالح");
          if(!closed&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(opens)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(closes)||opens>=closes))throw new Error("راجع وقت الفتح والإغلاق");
          return {business_id:user.id,day_of_week:day,opens_at:closed?null:opens,closes_at:closed?null:closes,is_closed:closed,delivery_enabled:x.delivery_enabled!==false,pickup_enabled:x.pickup_enabled===true,updated_at:new Date().toISOString()};
        });
        const {data:result,error}=await admin.from("business_hours").upsert(normalized,{onConflict:"business_id,day_of_week"}).select("day_of_week,opens_at,closes_at,is_closed,delivery_enabled,pickup_enabled");
        if(error)fail(error); data=result||[]; break;
      }
      case "business.save_staff": {
        requireRole("business");
        const fullName=String(body.full_name||"").trim().slice(0,120);
        const phone=String(body.phone||"").trim().slice(0,30);
        const role=String(body.staff_role||"operator");
        const allowed=["manager","operator","cashier","kitchen","viewer"];
        if(fullName.length<2||phone.length<6||!allowed.includes(role))throw new Error("أدخل اسم الموظف ورقم هاتف ودوراً صالحاً");
        const days=Array.isArray(body.work_days)?body.work_days.map(Number).filter((x:number)=>Number.isInteger(x)&&x>=0&&x<=6):[0,1,2,3,4,5,6];
        const record={business_id:user.id,full_name:fullName,phone,staff_role:role,shift_start:body.shift_start||null,shift_end:body.shift_end||null,work_days:days,active:body.active!==false,updated_at:new Date().toISOString()};
        if(record.shift_start&&record.shift_end&&String(record.shift_start)>=String(record.shift_end))throw new Error("وقت نهاية الوردية يجب أن يكون بعد بدايتها");
        const query=body.id?admin.from("business_staff").update(record).eq("id",String(body.id)).eq("business_id",user.id):admin.from("business_staff").insert(record);
        const {data:result,error}=await query.select("id,full_name,phone,staff_role,shift_start,shift_end,work_days,active").single();
        if(error)fail(error); data=result; break;
      }
      case "business.set_staff_status": {
        requireRole("business");
        const {data:result,error}=await admin.from("business_staff").update({active:body.active===true,updated_at:new Date().toISOString()}).eq("id",String(body.id||"")).eq("business_id",user.id).select("id,active").single();
        if(error)fail(error); data=result; break;
      }
      case "business.list_messages": {
        requireRole("business");
        const {data:conversations,error}=await admin.from("business_conversations").select("id,customer_id,order_id,subject,status,last_message_at").eq("business_id",user.id).order("last_message_at",{ascending:false}).limit(50);
        if(error)fail(error);
        const ids=(conversations||[]).map((x:any)=>x.id);
        const {data:messages,error:messageError}=ids.length?await admin.from("business_messages").select("id,conversation_id,sender_id,sender_role,message,created_at,read_at").in("conversation_id",ids).order("created_at",{ascending:false}).limit(300):{data:[],error:null};
        if(messageError)fail(messageError);
        data={conversations:conversations||[],messages:messages||[]}; break;
      }
      case "citizen.list_business_conversations": {
        requireRole("citizen");
        const {data:rows,error}=await admin.from("business_conversations").select("id,business_id,order_id,subject,status,last_message_at").eq("customer_id",user.id).order("last_message_at",{ascending:false}).limit(100);
        if(error)fail(error);
        const ids=(rows||[]).map((x:any)=>x.id);
        const businessIds=[...new Set((rows||[]).map((x:any)=>x.business_id))];
        const [businessResult,messageResult]=await Promise.all([
          businessIds.length?admin.from("business_profiles").select("user_id,business_name").in("user_id",businessIds):Promise.resolve({data:[],error:null}),
          ids.length?admin.from("business_messages").select("id,conversation_id,sender_id,sender_role,message,created_at,read_at").in("conversation_id",ids).order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null})
        ]);
        if(businessResult.error)fail(businessResult.error); if(messageResult.error)fail(messageResult.error);
        const names=Object.fromEntries((businessResult.data||[]).map((x:any)=>[x.user_id,x.business_name||"منشأة"]));
        data={conversations:(rows||[]).map((x:any)=>({...x,business_name:names[x.business_id]||"منشأة"})),messages:messageResult.data||[]};
        break;
      }
      case "citizen.start_business_conversation": {
        requireRole("citizen");
        const businessId=String(body.business_id||"");
        const message=String(body.message||"").trim().slice(0,4000);
        if(!businessId||!message)throw new Error("حدد المنشأة واكتب رسالتك");
        const {data:business,error:businessError}=await admin.from("business_profiles").select("user_id,business_name").eq("user_id",businessId).maybeSingle();
        if(businessError)fail(businessError);
        if(!business)throw new Error("المنشأة غير موجودة");
        let orderId:string|null=null;
        if(body.order_id){
          const {data:order,error:orderError}=await admin.from("orders").select("id").eq("id",String(body.order_id)).eq("citizen_id",user.id).eq("business_id",businessId).maybeSingle();
          if(orderError)fail(orderError);
          if(!order)throw new Error("الطلب المحدد غير مرتبط بحسابك أو بهذه المنشأة");
          orderId=order.id;
        }
        let conversationQuery=admin.from("business_conversations").select("id,status").eq("business_id",businessId).eq("customer_id",user.id).eq("status","open");
        conversationQuery=orderId?conversationQuery.eq("order_id",orderId):conversationQuery.is("order_id",null);
        let {data:conversation,error:conversationError}=await conversationQuery.maybeSingle();
        if(conversationError)fail(conversationError);
        if(!conversation){
          const {data:created,error:createError}=await admin.from("business_conversations").insert({business_id:businessId,customer_id:user.id,order_id:orderId,subject:orderId?"استفسار حول الطلب":"رسالة من العميل"}).select("id,status").single();
          if(createError)fail(createError);
          conversation=created;
        }
        const {data:sent,error:sendError}=await admin.from("business_messages").insert({conversation_id:conversation.id,sender_id:user.id,sender_role:"citizen",message}).select("id,conversation_id,sender_id,sender_role,message,created_at").single();
        if(sendError)fail(sendError);
        await admin.from("business_conversations").update({last_message_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",conversation.id);
        await sendUserPush(businessId,"رسالة جديدة من عميل",message.slice(0,140),"/portal/business");
        data={conversation_id:conversation.id,business_name:business.business_name,message:sent};
        break;
      }
      case "business.send_message": {
        requireRole("business");
        const message=String(body.message||"").trim().slice(0,4000);
        if(!message)throw new Error("اكتب الرسالة أولاً");
        const {data:conversation,error:conversationError}=await admin.from("business_conversations").select("id,customer_id").eq("id",String(body.conversation_id||"")).eq("business_id",user.id).single();
        if(conversationError)fail(conversationError);
        const {data:result,error}=await admin.from("business_messages").insert({conversation_id:conversation.id,sender_id:user.id,sender_role:"business",message}).select("id,conversation_id,sender_id,sender_role,message,created_at").single();
        if(error)fail(error);
        await admin.from("business_conversations").update({last_message_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",conversation.id);
        await createUserNotification(conversation.customer_id,"رسالة جديدة من المنشأة",message.slice(0,240),"business_message","/customer/orders");
        await sendUserPush(conversation.customer_id,"رسالة جديدة من المنشأة",message.slice(0,140),"/customer/orders");
        data=result; break;
      }
      case "business.save_product": {
        requireRole("business");
        const trackInventory = body.track_inventory === true;
        const stockQuantity = body.stock_quantity === null || body.stock_quantity === undefined || body.stock_quantity === "" ? null : Number(body.stock_quantity);
        const lowStockThreshold = Number(body.low_stock_threshold ?? 5);
        const productOptions = Array.isArray(body.product_options) ? body.product_options.slice(0,30) : [];
        if (trackInventory && (!Number.isInteger(stockQuantity) || Number(stockQuantity)<0)) throw new Error("أدخل كمية مخزون صحيحة.");
        if (!Number.isInteger(lowStockThreshold) || lowStockThreshold<0) throw new Error("حد التنبيه للمخزون غير صحيح.");
        const record = {
          business_id: user.id,
          name: String(body.name || "").trim(),
          description: String(body.description || "").trim(),
          category: String(body.category || "").trim(),
          price: Number(body.price),
          active: body.active !== false,
          track_inventory: trackInventory,
          stock_quantity: trackInventory ? stockQuantity : null,
          low_stock_threshold: lowStockThreshold,
          unit_label: String(body.unit_label || "").trim() || null,
          product_options: productOptions
        };
        if (!record.name || !Number.isFinite(record.price) || record.price <= 0) throw new Error("اسم المنتج وسعر صحيح مطلوبان");
        const query = body.id
          ? admin.from("business_products").update(record).eq("id", body.id).eq("business_id", user.id).select("id").single()
          : admin.from("business_products").insert(record).select("id").single();
        const { data: result, error } = await query;
        if (error) fail(error);
        data = result;
        break;
      }
      case "business.save_product_variant": {
        requireRole("business");
        const productId=String(body.product_id||"");
        const {data:product,error:productError}=await admin.from("business_products").select("id").eq("id",productId).eq("business_id",user.id).maybeSingle();
        if(productError)fail(productError);
        if(!product)throw new Error("المنتج غير موجود في منشأتك.");
        const variantName=String(body.variant_name||"").trim();
        const priceDelta=Number(body.price_delta||0);
        const stock=body.stock_quantity===""||body.stock_quantity===null||body.stock_quantity===undefined?null:Number(body.stock_quantity);
        if(!variantName||!Number.isFinite(priceDelta)||!Number.isInteger(stock===null?0:stock)||(stock!==null&&stock<0))throw new Error("تحقق من اسم الخيار والسعر والمخزون.");
        const record={product_id:productId,variant_name:variantName,option_group:String(body.option_group||"الخيار").trim(),sku:String(body.sku||"").trim()||null,price_delta:priceDelta,stock_quantity:stock,attributes:body.attributes&&typeof body.attributes==="object"?body.attributes:{}};
        const query=body.id?admin.from("product_variants").update(record).eq("id",body.id).select("id").single():admin.from("product_variants").insert(record).select("id").single();
        const {data:result,error}=await query;if(error)fail(error);data=result;break;
      }
      case "business.set_variant_status": {
        requireRole("business");
        const {data:owned,error:ownedError}=await admin.from("business_products").select("id").eq("business_id",user.id);
        if(ownedError)fail(ownedError);
        const ownedIds=(owned||[]).map((x:any)=>x.id);
        if(!ownedIds.length)throw new Error("لا توجد منتجات في المنشأة.");
        const {data:result,error}=await admin.from("product_variants").update({active:body.active===true}).eq("id",body.id).in("product_id",ownedIds).select("id,active").single();
        if(error)fail(error);data=result;break;
      }
      case "business.set_product_status": {
        requireRole("business");
        const { data: result, error } = await admin.from("business_products")
          .update({ active: body.active === true }).eq("id", body.id).eq("business_id", user.id).select("id,active").single();
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.upsert_delivery_zone": {
        requireRole("admin", "employee");
        const name = String(body.name || "").trim();
        if (!name) throw new Error("اسم المنطقة مطلوب");
        const zoneLevel = ["city","area","neighborhood","street"].includes(String(body.zone_level)) ? String(body.zone_level) : "area";
        const record: Record<string,unknown> = { name, active: body.active !== false, zone_level: zoneLevel,
          accepting_orders: body.accepting_orders !== false, service_paused: body.service_paused === true,
          parent_id: body.parent_id || null, updated_at: new Date().toISOString() };
        const { data: result, error } = await admin.from("delivery_zones")
          .upsert(record, { onConflict: "name" })
          .select("id,name,active,parent_id,zone_level,accepting_orders,service_paused").single();
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.set_delivery_zone_status": {
        requireRole("admin", "employee");
        const { data: result, error } = await admin.from("delivery_zones")
          .update({ active: body.active === true }).eq("id", body.id).select("id,active").single();
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.set_business_operations": {
        requireRole("admin", "employee");
        if (!body.business_id) throw new Error("معرّف المنشأة مطلوب");
        const record: Record<string,unknown> = { updated_at:new Date().toISOString() };
        if (typeof body.accepting_orders === "boolean") record.accepting_orders = body.accepting_orders;
        if (typeof body.service_paused === "boolean") record.service_paused = body.service_paused;
        if (body.pause_reason !== undefined) record.pause_reason = String(body.pause_reason || "").trim().slice(0,240) || null;
        if (body.zone_id !== undefined) {
          const zoneId = body.zone_id ? String(body.zone_id) : null;
          if (zoneId) {
            const {data:zone,error:zoneError}=await admin.from("delivery_zones").select("id").eq("id",zoneId).maybeSingle();
            if(zoneError)fail(zoneError);
            if(!zone)throw new Error("منطقة المنشأة غير موجودة");
          }
          record.zone_id = zoneId;
        }
        const { data: result, error } = await admin.from("business_profiles").update(record)
          .eq("user_id",body.business_id)
          .select("user_id,business_name,zone_id,accepting_orders,service_paused,pause_reason").single();
        if (error) fail(error);
        await admin.from("audit_logs").insert({user_id:user.id,action:"admin.business_operations_updated",details:{...result,changes:record}});
        data = result;
        break;
      }
      case "admin.set_zone_operations": {
        requireRole("admin", "employee");
        if (!body.id) throw new Error("معرّف المنطقة مطلوب");
        const record: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (typeof body.active === "boolean") record.active = body.active;
        if (typeof body.accepting_orders === "boolean") record.accepting_orders = body.accepting_orders;
        if (typeof body.service_paused === "boolean") record.service_paused = body.service_paused;
        if (body.pause_reason !== undefined) record.pause_reason = String(body.pause_reason || "").trim().slice(0,240) || null;
        const { data: result, error } = await admin.from("delivery_zones")
          .update(record).eq("id", body.id)
          .select("id,name,active,parent_id,zone_level,accepting_orders,service_paused,pause_reason").single();
        if (error) fail(error);
        await admin.from("audit_logs").insert({ user_id: user.id, action: "admin.zone_operations_updated", details: { zone_id: result.id, changes: record } });
        data = result;
        break;
      }
      case "admin.update_operational_settings": {
        requireRole("admin");
        const allowed: Record<string,{label:string;type:"boolean"|"number"|"mode"}> = {
          cash_on_delivery_enabled:{label:"السماح بالدفع النقدي",type:"boolean"},
          wallet_payments_enabled:{label:"السماح بالدفع من المحفظة",type:"boolean"},
          manual_topups_enabled:{label:"السماح بشحن المحافظ اليدوي",type:"boolean"},
          online_payments_enabled:{label:"السماح بالدفع الإلكتروني",type:"boolean"},
          platform_orders_enabled:{label:"استقبال الطلبات",type:"boolean"},
          maintenance_mode:{label:"وضع الصيانة",type:"boolean"},
          external_transfers_enabled:{label:"التحويلات الخارجية",type:"boolean"},
          merchant_markup_enabled:{label:"رسوم مِرسال على منتجات المتاجر",type:"boolean"},
          merchant_markup_mode:{label:"طريقة رسوم المنتج",type:"mode"},
          merchant_markup_value:{label:"قيمة رسوم المنتج",type:"number"},
          company_commission_percent:{label:"نسبة عمولة الشركة",type:"number"},
          captain_commission_percent:{label:"نسبة مستحق الكابتن",type:"number"}
        };
        const changes = body.settings;
        if (!changes || typeof changes !== "object" || Array.isArray(changes)) throw new Error("إعدادات غير صالحة");
        const entries = Object.entries(changes);
        if (!entries.length || entries.length > 12) throw new Error("لا توجد إعدادات قابلة للتحديث");
        for (const [key,value] of entries) {
          const rule = allowed[key];
          if (!rule) throw new Error("إعداد غير مسموح: " + key);
          if (rule.type === "boolean" && typeof value !== "boolean") throw new Error("قيمة غير صالحة: " + key);
          if (rule.type === "mode" && !["fixed","percent"].includes(String(value))) throw new Error("طريقة احتساب غير صالحة");
          if (rule.type === "number") {
            const n = Number(value);
            if (!Number.isFinite(n) || n < 0 || ((key.endsWith("_percent") || (key === "merchant_markup_value" && changes.merchant_markup_mode === "percent")) && n > 100)) {
              throw new Error("قيمة النسبة أو العمولة خارج النطاق المسموح: " + key);
            }
          }
          if (key === "merchant_markup_enabled" && value === true) {
            const { data: readiness, error: readinessError } = await admin.from("platform_settings")
              .select("setting_value").eq("setting_key","merchant_markup_checkout_ready").maybeSingle();
            if (readinessError) fail(readinessError);
            if (readiness?.setting_value !== true) {
              throw new Error("لا يمكن تحصيل رسوم المنتجات قبل اكتمال واختبار الطلبات والتسوية المالية. يمكنك إعداد النسبة الآن، وسيبقى التحصيل مغلقًا حتى اعتماد دورة الطلب.");
            }
          }
          if (key === "online_payments_enabled" && value === true) {
            const { data: providers, error } = await admin.from("payment_provider_configs")
              .select("provider_code,enabled,adapter_status,encrypted_secret,endpoint_url,merchant_id")
              .eq("enabled",true);
            if (error) fail(error);
            if (!(providers || []).some((p:any)=>p.adapter_status === "ready" && p.encrypted_secret && p.endpoint_url && p.merchant_id)) {
              throw new Error("لا يمكن تفعيل الدفع الإلكتروني قبل اعتماد موائم مزود حقيقي واكتمال إعداداته.");
            }
          }
          const { error } = await admin.from("platform_settings").upsert({
            setting_key:key, setting_value:value, description:allowed[key].label,
            updated_by:user.id, updated_at:new Date().toISOString()
          },{onConflict:"setting_key"});
          if (error) fail(error);
        }
        await admin.from("audit_logs").insert({user_id:user.id,action:"admin.operational_settings_updated",details:{changes}});
        const { data: rows, error } = await admin.from("platform_settings").select("setting_key,setting_value,updated_at").order("setting_key");
        if (error) fail(error);
        data = Object.fromEntries((rows||[]).map((x:any)=>[x.setting_key,x.setting_value]));
        break;
      }
      case "admin.upsert_delivery_price": {
        requireRole("admin", "employee");
        const price = Number(body.price), minimum_fee = Number(body.minimum_fee ?? 7);
        const included_km = Number(body.included_km ?? 5), extra_km_rate = Number(body.extra_km_rate ?? 1.5);
        if (!body.from_zone || !body.to_zone || !Number.isFinite(price) || price < minimum_fee || minimum_fee < 0 || included_km < 0 || extra_km_rate < 0) {
          throw new Error("تحقق من المناطق والسعر والحد الأدنى وقيم المسافة");
        }
        const { data: result, error } = await admin.from("delivery_prices")
          .upsert({ from_zone: body.from_zone, to_zone: body.to_zone, price, minimum_fee, included_km, extra_km_rate, active: body.active === true }, { onConflict: "from_zone,to_zone" })
          .select("id,from_zone,to_zone,price,minimum_fee,included_km,extra_km_rate,active").single();
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.set_delivery_price_status": {
        requireRole("admin", "employee");
        const { data: result, error } = await admin.from("delivery_prices")
          .update({ active: body.active === true }).eq("id", body.id).select("id,active").single();
        if (error) fail(error);
        data = result;
        break;
      }

      case "admin.list_captain_cash_receivables": {
        requireRole("admin");
        const {data:result,error}=await userDb.rpc("admin_list_captain_cash_receivables");
        if(error)fail(error); data=result||[]; break;
      }
      case "admin.record_captain_cash_remittance": {
        requireRole("admin");
        const {data:result,error}=await userDb.rpc("admin_record_captain_cash_remittance_safe",{
          p_captain_id:String(body.captain_id||""),
          p_amount:Number(body.amount||0),
          p_currency:String(body.currency||"ILS"),
          p_reference:String(body.reference||""),
          p_notes:String(body.notes||"")
        });
        if(error)fail(error); data=result; break;
      }
      case "admin.list_payment_providers": {
        requireRole("admin");
        const { data: rows, error } = await admin.from("payment_provider_configs")
          .select("id,provider_code,display_name,mode,endpoint_url,merchant_id,public_key,enabled,adapter_status,last_test_at,last_test_status,updated_at")
          .order("provider_code");
        if (error) fail(error);
        const { data: secrets, error: secretError } = await admin.from("payment_provider_configs")
          .select("provider_code,encrypted_secret");
        if (secretError) fail(secretError);
        const configured = new Set((secrets || []).filter((x: any) => !!x.encrypted_secret).map((x: any) => x.provider_code));
        data = (rows || []).map((x: any) => ({ ...x, secret_configured: configured.has(x.provider_code) }));
        break;
      }
      case "admin.save_payment_provider": {
        requireRole("admin");
        const code = String(body.provider_code || "");
        const names: Record<string,string> = { palpay:"PalPay", jawwal_pay:"Jawwal Pay", hawal_pay:"حول باي", other:"مزود آخر" };
        if (!names[code]) throw new Error("مزود الدفع غير معروف");
        const endpoint = String(body.endpoint_url || "").trim();
        if (endpoint && !endpoint.startsWith("https://")) throw new Error("عنوان واجهة المزود يجب أن يبدأ بـ https://");
        const secret = String(body.api_secret || "");
        let encrypted_secret: string | undefined;
        if (secret) encrypted_secret = await encryptProviderSecret(secret);
        const current = await admin.from("payment_provider_configs").select("encrypted_secret,adapter_status").eq("provider_code", code).maybeSingle();
        if (current.error) fail(current.error);
        const record: any = {
          provider_code: code, display_name: names[code],
          mode: body.mode === "production" ? "production" : "sandbox",
          endpoint_url: endpoint || null,
          merchant_id: String(body.merchant_id || "").trim() || null,
          public_key: String(body.public_key || "").trim() || null,
          adapter_status: current.data?.adapter_status || "awaiting_official_adapter",
          enabled: false,
          updated_at: new Date().toISOString()
        };
        if (encrypted_secret) record.encrypted_secret = encrypted_secret;
        const { data: saved, error } = await admin.from("payment_provider_configs")
          .upsert(record, { onConflict: "provider_code" })
          .select("id,provider_code,display_name,mode,endpoint_url,merchant_id,public_key,enabled,adapter_status,updated_at")
          .single();
        if (error) fail(error);
        data = { ...saved, secret_configured: !!(encrypted_secret || current.data?.encrypted_secret) };
        break;
      }
      case "admin.set_payment_provider_status": {
        requireRole("admin");
        const code = String(body.provider_code || "");
        const enabled = body.enabled === true;
        const { data: current, error: currentError } = await admin.from("payment_provider_configs")
          .select("provider_code,adapter_status,encrypted_secret,endpoint_url,merchant_id")
          .eq("provider_code",code).maybeSingle();
        if (currentError) fail(currentError);
        if (!current) throw new Error("مزود الدفع غير موجود");
        if (enabled && (current.adapter_status !== "ready" || !current.encrypted_secret || !current.endpoint_url || !current.merchant_id)) {
          throw new Error("لا يمكن تشغيل مزود غير معتمد أو غير مكتمل الإعداد.");
        }
        const { data: result, error } = await admin.from("payment_provider_configs")
          .update({enabled,updated_at:new Date().toISOString()}).eq("provider_code",code)
          .select("provider_code,enabled,adapter_status").single();
        if (error) fail(error);
        await admin.from("audit_logs").insert({user_id:user.id,action:"admin.payment_provider_status",details:result});
        data = result;
        break;
      }
      case "admin.preflight_payment_provider": {
        requireRole("admin");
        const code = String(body.provider_code || "");
        const { data: row, error } = await admin.from("payment_provider_configs")
          .select("provider_code,endpoint_url,merchant_id,public_key,encrypted_secret,adapter_status,mode")
          .eq("provider_code", code).maybeSingle();
        if (error) fail(error);
        if (!row) throw new Error("احفظ إعدادات المزود أولاً");
        const missing = [];
        if (!row.endpoint_url) missing.push("عنوان API الرسمي");
        if (!row.merchant_id) missing.push("معرّف التاجر");
        if (!row.public_key) missing.push("المفتاح العام");
        if (!row.encrypted_secret) missing.push("المفتاح السري");
        if (missing.length) throw new Error("الإعداد غير مكتمل: " + missing.join("، "));
        if (row.adapter_status !== "ready") {
          await admin.from("payment_provider_configs").update({
            last_test_at: new Date().toISOString(),
            last_test_status: "pending_official_adapter"
          }).eq("provider_code", code);
          data = { status: "pending_official_adapter", message: "تم التحقق من اكتمال الحقول وتخزين السر مشفراً. لم يتم إرسال طلب حقيقي للمزود؛ يلزم اعتماد وثائق API الرسمية وبناء موائم المزود." };
          break;
        }
        data = { status: "adapter_ready", message: "الموائم الرسمي مفعّل. نفّذ اختبار الاتصال الخاص بالمزود." };
        break;
      }
      case "admin.upsert_payment_method": {
        requireRole("admin", "employee");
        const record = {
          name: String(body.name || "").trim(),
          account_name: String(body.account_name || "").trim(),
          account_number: String(body.account_number || "").trim(),
          instructions: String(body.instructions || "").trim(),
          logo_path: String(body.logo_path || "").trim() || null,
          active: body.active !== false
        };
        if (!record.name || !record.account_number) throw new Error("اسم وسيلة الدفع ورقم الحساب مطلوبان");
        const query = body.id
          ? admin.from("payment_methods").update(record).eq("id", body.id).select("id").single()
          : admin.from("payment_methods").insert(record).select("id").single();
        const { data: result, error } = await query;
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.set_payment_method_status": {
        requireRole("admin", "employee");
        const { data: result, error } = await admin.from("payment_methods")
          .update({ active: body.active === true }).eq("id", body.id).select("id,active").single();
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.list_business_categories": {
        requireRole("admin", "employee");
        const { data: result, error } = await userDb.from("business_categories").select("id,name,slug,description,icon,sort_order,active").order("sort_order").order("name");
        if (error) fail(error);
        data = result || [];
        break;
      }
      case "admin.save_business_category": {
        requireRole("admin", "employee");
        const p = body.payload || {};
        const { data: result, error } = await userDb.rpc("admin_upsert_business_category", {
          p_id: p.id || null, p_name: String(p.name || ""), p_slug: String(p.slug || ""),
          p_description: p.description || null, p_icon: p.icon || null, p_sort_order: Number(p.sort_order || 0)
        });
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.set_business_category_status": {
        requireRole("admin", "employee");
        const { error } = await userDb.rpc("admin_set_business_category_status", { p_id: body.category_id, p_active: body.active === true });
        if (error) fail(error);
        data = { success: true };
        break;
      }
      case "admin.review_application": {
        requireRole("admin", "employee");
        const { data: result, error } = await userDb.rpc("admin_review_professional_application", {
          p_application_id: body.application_id, p_approved: body.approved === true,
          p_reason: String(body.reason || "")
        });
        if (error) fail(error);
        data = result;
        break;
      }
      case "admin.review_withdrawal": {
        requireRole("admin", "employee");
        const { data: result, error } = await userDb.rpc("admin_review_withdrawal", {
          p_request_id: body.request_id, p_paid: body.paid === true,
          p_provider_reference: body.provider_reference || null, p_reason: body.reason || null
        });
        if (error) fail(error);
        const {data:withdrawal}=await admin.from("withdrawal_requests").select("user_id").eq("id",body.request_id).maybeSingle();
        if(withdrawal?.user_id)await sendUserPush(withdrawal.user_id,"تحديث طلب السحب",body.paid===true?"تم اعتماد صرف طلب السحب.":"تم تحديث طلب السحب الخاص بك.","/portal/wallet");
        data = result;
        break;
      }
      case "admin.assign_captain": {
        requireRole("admin", "employee");
        const { data: result, error } = await userDb.rpc("assign_order_secure", {
          p_order_id: body.order_id, p_captain_id: body.captain_id, p_actor_id: user.id
        });
        if (error) fail(error);
        await createUserNotification(String(body.captain_id),"مهمة توصيل جديدة","تم إسناد طلب توصيل جديد إليك. افتح بوابة الكابتن لمراجعة التفاصيل.","order_assignment","/portal/captain");
        await sendUserPush(String(body.captain_id),"مهمة توصيل جديدة","تم إسناد طلب توصيل جديد إليك. افتح بوابة الكابتن لمراجعة التفاصيل.","/portal/captain");
        data = result;
        break;
      }
      default:
        throw new Error("عملية غير معروفة");
    }
    return out({ data });
  } catch (error) {
    return out({ error: error instanceof Error ? error.message : "خطأ غير متوقع" }, 400);
  }
});
