(() => {
  const role = document.body.dataset.role;
  const labels = {citizen:"المواطن",captain:"الكابتن",business:"المطعم والمنشأة",admin:"الإدارة"};
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money = v => new Intl.NumberFormat("ar-PS",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v||0))+" ₪";
  let profile=null, roles=[];
  const msg=(text,type="info")=>{const n=$("toast");n.textContent=text;n.className="toast "+type;n.hidden=false;};
  const api=async(action,payload={})=>{const {data:{session}}=await Mersal.db.auth.getSession();if(!session)throw Error("انتهت الجلسة، سجّل الدخول مجدداً");const r=await fetch(MERSAL_CONFIG.API_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token,"apikey":MERSAL_CONFIG.SUPABASE_ANON_KEY},body:JSON.stringify({action,...payload})});const j=await r.json();if(!r.ok||j.error)throw Error(j.error||"تعذر تنفيذ العملية");return j.data;};
  const show=(id)=>{document.querySelectorAll("[data-view]").forEach(x=>x.hidden=x.dataset.view!==id);document.querySelectorAll("[data-nav]").forEach(x=>x.classList.toggle("active",x.dataset.nav===id));};
  const card=(label,value,sub="")=>'<article class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></article>';
  const table=(heads,rows)=>'<div class="table-wrap"><table><thead><tr>'+heads.map(x=>'<th>'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join(""):'<tr><td colspan="'+heads.length+'" class="empty">لا توجد سجلات حالياً</td></tr>')+'</tbody></table></div>';
  const status=s=>'<span class="status status-'+esc(s)+'">'+esc(({pending:"قيد المراجعة",approved:"مقبول",rejected:"مرفوض",assigned:"تم الإسناد",accepted:"مقبول",preparing:"قيد التجهيز",ready:"جاهز للاستلام",picked_up:"تم الاستلام",on_the_way:"في الطريق",delivered:"تم التسليم"}[s]||s))+'</span>';
  async function loadDashboard(){
    const d=await api("dashboard");
    $("welcome").textContent="مرحباً "+(profile?.full_name||"بك")+" — بوابة "+labels[role];
    $("metrics").innerHTML=(d.metrics||[]).map(x=>card(x.label,x.value,x.hint||"بيانات مباشرة من قاعدة البيانات")).join("");
    $("recent").innerHTML=table(["رقم الطلب","الحالة","الإجمالي","تاريخ الإنشاء"],(d.orders||[]).map(o=>["#"+esc(o.id.slice(0,8)),status(o.status),money(o.total),esc(new Date(o.created_at).toLocaleString("ar-PS"))]));
    $("walletValue").textContent=money(d.wallet?.balance);
    $("transactions").innerHTML=table(["النوع","الحركة","المبلغ","التاريخ"],(d.transactions||[]).map(t=>[esc(t.kind),esc(t.direction==="credit"?"إيداع":"خصم"),money(t.amount),esc(new Date(t.created_at).toLocaleString("ar-PS"))]));
    if(role==="admin") $("adminQueue").innerHTML=table(["صاحب الطلب","المبلغ","المرجع","الإجراء"],(d.pending_topups||[]).map(t=>[esc(t.user_id.slice(0,8)),money(t.amount),esc(t.reference||"—"),'<button class="btn tiny" data-approve="'+t.id+'">مراجعة</button>']));
  }
  async function loadOrders(){const d=await api("orders.list");$("ordersTable").innerHTML=table(["رقم الطلب","منطقة الانطلاق","منطقة الوصول","الحالة","الإجمالي","إجراء"],(d||[]).map(o=>["#"+esc(o.id.slice(0,8)),esc(o.from_zone_name||"—"),esc(o.to_zone_name||"—"),status(o.status),money(o.total),role==="captain"||role==="business"?'<select data-status="'+o.id+'"><option value="">تحديث الحالة</option><option value="accepted">قبول</option><option value="preparing">قيد التجهيز</option><option value="ready">جاهز</option><option value="picked_up">استلام</option><option value="on_the_way">في الطريق</option><option value="delivered">تم التسليم</option></select>':"—"]));}
  async function loadZones(){const z=await api("zones.list");const opts=z.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("");$("fromZone").innerHTML=opts;$("toZone").innerHTML=opts;}
  async function loadMethods(){const m=await api("payment.methods");$("paymentMethods").innerHTML=m.length?m.map(x=>'<div class="method"><b>'+esc(x.name)+'</b><span>'+esc(x.account_name||"")+'</span><strong>'+esc(x.account_number||"")+'</strong><p>'+esc(x.instructions||"")+'</p></div>').join(""):'<p class="muted">لا توجد طرق دفع مفعّلة حالياً.</p>';}
  async function refresh(){try{await loadDashboard();await loadOrders();if(role==="citizen"){await loadZones();await loadMethods();}}catch(e){msg(e.message,"error");}}
  async function login(e){e.preventDefault();try{await Mersal.login($("email").value,$("password").value);await boot();}catch(x){msg(x.message,"error");}}
  async function boot(){const m=await api("me");profile=m.profile;roles=m.roles||[];if(!roles.includes(role))throw Error("هذا الحساب لا يمتلك صلاحية دخول هذه البوابة");$("authScreen").hidden=true;$("appScreen").hidden=false;await refresh();show("overview");}
  document.querySelectorAll("[data-nav]").forEach(b=>b.addEventListener("click",()=>show(b.dataset.nav)));
  $("loginForm").addEventListener("submit",login);
  $("logout").addEventListener("click",async()=>{await Mersal.logout();location.reload();});
  $("refresh").addEventListener("click",refresh);
  $("orderForm")?.addEventListener("submit",async e=>{e.preventDefault();try{const d=await api("citizen.create_order",{from_zone:$("fromZone").value,to_zone:$("toZone").value,items_total:Number($("itemsTotal").value),delivery_address:$("deliveryAddress").value,notes:$("orderNotes").value});msg("تم إنشاء الطلب بنجاح: "+d.id,"success");e.target.reset();await refresh();show("orders");}catch(x){msg(x.message,"error");}});
  $("topupForm")?.addEventListener("submit",async e=>{e.preventDefault();try{const file=$("receipt").files[0];if(!file)throw Error("أرفق إيصال التحويل");const {data:{user}}=await Mersal.db.auth.getUser();const path=user.id+"/"+crypto.randomUUID()+"-"+file.name.replace(/[^\w.-]/g,"_");const up=await Mersal.db.storage.from("payment-receipts").upload(path,file,{upsert:false});if(up.error)throw up.error;await api("citizen.submit_topup",{amount:Number($("topupAmount").value),method_id:$("methodId").value||null,receipt_path:path,reference:$("topupReference").value||null});msg("تم إرسال طلب الشحن للمراجعة.","success");e.target.reset();await refresh();}catch(x){msg(x.message,"error");}});
  $("methodId")?.addEventListener("focus",async()=>{try{const m=await api("payment.methods");$("methodId").innerHTML='<option value="">اختر طريقة الدفع</option>'+m.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join("");}catch(x){msg(x.message,"error");}},{once:true});
  $("withdrawForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api("professional.request_withdrawal",{amount:Number($("withdrawAmount").value),provider:$("withdrawProvider").value,destination:$("withdrawDestination").value});msg("تم تسجيل طلب السحب.","success");e.target.reset();await refresh();}catch(x){msg(x.message,"error");}});
  $("ordersTable").addEventListener("change",async e=>{const id=e.target.dataset.status;if(!id||!e.target.value)return;try{await api("professional.update_order_status",{order_id:id,status:e.target.value});msg("تم تحديث حالة الطلب.","success");await refresh();}catch(x){msg(x.message,"error");}});
  $("adminQueue")?.addEventListener("click",async e=>{const id=e.target.dataset.approve;if(!id)return;const ok=confirm("اعتماد طلب الشحن؟ سيتم إضافة المبلغ إلى محفظة المواطن.");if(!ok)return;try{await api("admin.review_topup",{request_id:id,approved:true});msg("تم اعتماد طلب الشحن.","success");await refresh();}catch(x){msg(x.message,"error");}});
  $("assignForm")?.addEventListener("submit",async e=>{e.preventDefault();try{await api("admin.assign_captain",{order_id:$("assignOrder").value,captain_id:$("captainId").value});msg("تم إسناد الطلب.","success");await refresh();}catch(x){msg(x.message,"error");}});
  Mersal.db.auth.getSession().then(({data})=>{if(data.session)boot().catch(e=>msg(e.message,"error"));});
  window.addEventListener("unhandledrejection",e=>msg(e.reason?.message||"حدث خطأ غير متوقع","error"));
})();