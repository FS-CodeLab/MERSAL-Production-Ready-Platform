(() => {
  const $ = id => document.getElementById(id);
  let snapshot = null;
  let cart = new Map();
  const money = v => new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(v||0));
  const friendlyError=e=>{const m=String(e?.message||e||"");const map={insufficient_wallet_balance:"رصيد محفظتك المتاح لا يكفي لإتمام الطلب. اشحن المحفظة أو قلل قيمة السلة.",wallet_unavailable:"المحفظة غير متاحة حالياً.",merchant_unavailable:"المنشأة غير متاحة لاستقبال الطلب.",delivery_zone_unavailable:"منطقة التوصيل غير متاحة حالياً.",product_unavailable:"أحد المنتجات لم يعد متاحاً.",insufficient_product_stock:"الكمية المطلوبة غير متوفرة.",duplicate_product_in_checkout:"يوجد منتج مكرر في السلة.",invalid_status_transition:"لا يمكن إلغاء الطلب بعد قبول المنشأة.",not_authorized:"لا تملك صلاحية تنفيذ هذا الإجراء."};return map[m]||m||"حدث خطأ غير متوقع.";};
  const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function ensureUI(){
    if($("mersalMarketTools")) return;
    const root=$("catalog");
    if(!root) return;
    const tools=document.createElement("div");
    tools.id="mersalMarketTools";
    tools.innerHTML='<div class="market-tools"><input id="marketSearch" placeholder="ابحث عن مطعم أو منتج أو تصنيف..." aria-label="بحث"><select id="marketBusiness"><option value="">كل المتاجر والمطاعم</option></select><button id="marketCartButton" type="button" class="secondary">السلة <span id="marketCartCount">0</span></button></div><div id="marketCartPanel" class="market-cart hidden"><div class="section-title"><h3>سلة مشترياتك</h3><button id="marketCloseCart" class="secondary" type="button">إغلاق</button></div><div id="marketCartItems"></div><div class="market-checkout"><label>منطقة التسليم</label><select id="marketZone"><option value="">اختر المنطقة</option></select><label>عنوان التوصيل بالتفصيل</label><input id="marketAddress" maxlength="300" placeholder="الشارع، الحي، أقرب معلم"><label>ملاحظات الطلب</label><textarea id="marketNotes" maxlength="500" placeholder="ملاحظات للمطعم أو الكابتن (اختياري)"></textarea><div id="marketTotal" class="market-total"></div><button id="marketCheckout" type="button">تأكيد الطلب وإرساله</button><p class="muted">الدفع النقدي عند الاستلام فقط عندما يكون مفعّلاً من الإدارة. يتم احتساب الأسعار والمخزون والتحقق منها داخل الخادم.</p><div id="marketMessage" class="notice hidden"></div></div></div>';
    const list=$("catalogList"); root.insertBefore(tools,list);
    const detail=document.createElement("div");detail.id="marketProductDetail";detail.className="market-cart hidden";detail.innerHTML='<div class="section-title"><h3 id="marketDetailName">تفاصيل المنتج</h3><button id="marketDetailClose" class="secondary" type="button">إغلاق</button></div><div id="marketDetailBody"></div>';root.insertBefore(detail,list);
    $("marketDetailClose").onclick=()=>detail.classList.add("hidden");
    const style=document.createElement("style");
    style.textContent='.market-tools{display:grid;grid-template-columns:2fr 1fr auto;gap:10px;align-items:center;margin:15px 0}.market-tools input,.market-tools select{margin:0}.market-cart{background:#fff;border:1px solid var(--line);border-radius:20px;padding:18px;margin:15px 0;box-shadow:var(--shadow)}.market-cart-row{display:grid;grid-template-columns:1fr auto auto;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}.market-cart-row button{width:auto;margin:0;padding:8px 12px}.market-checkout{margin-top:18px}.market-total{font-weight:900;font-size:20px;margin:15px 0;color:var(--brand)}.market-product{display:flex;flex-direction:column;gap:8px}.market-product button{margin-top:auto}.market-product .product-price{font-weight:900;color:var(--brand);font-size:19px}.market-product .product-meta{font-size:12px;color:var(--muted)}@media(max-width:650px){.market-tools{grid-template-columns:1fr 1fr}.market-tools input{grid-column:1/-1}.market-tools button{grid-column:1/-1}.market-cart-row{grid-template-columns:1fr auto}.market-cart-row .line-total{grid-column:1/-1}}';
    document.head.appendChild(style);
    $("marketCartButton").onclick=()=>{$("marketCartPanel").classList.toggle("hidden");renderCart()};
    $("marketCloseCart").onclick=()=> $("marketCartPanel").classList.add("hidden");
    $("marketSearch").oninput=renderProducts;
    $("marketBusiness").onchange=renderProducts;
    $("marketCheckout").onclick=checkout;
    $("marketCartItems").addEventListener("click",e=>{
      const b=e.target.closest("[data-cart-action]"); if(!b)return;
      const id=b.dataset.id, row=cart.get(id); if(!row)return;
      if(b.dataset.cartAction==="remove")cart.delete(id);
      else {row.quantity+=Number(b.dataset.delta);if(row.quantity<1)cart.delete(id);}
      renderCart();renderProducts();
    });
    list.addEventListener("click",e=>{
      const detailButton=e.target.closest("[data-view-product]");
      if(detailButton){showProduct(detailButton.dataset.viewProduct);return}
      const b=e.target.closest("[data-add-product]"); if(!b)return;
      const p=(snapshot?.products||[]).find(x=>x.id===b.dataset.addProduct);if(!p)return;
      const old=cart.get(p.id);if(old)old.quantity=Math.min(50,old.quantity+1);else cart.set(p.id,{product:p,quantity:1});
      renderCart();b.textContent="أُضيف للسلة ✓";setTimeout(()=>{if(b.isConnected)b.textContent="أضف إلى السلة"},1100);
    });
  }
  function renderProducts(){
    if(!snapshot||!$("catalogList"))return;
    const term=($("marketSearch")?.value||"").trim().toLowerCase(), biz=$("marketBusiness")?.value||"";
    const rows=(snapshot.products||[]).filter(p=>(!biz||p.business_id===biz)&&(!term||[p.name,p.description,p.category,p.business_profiles?.business_name].join(" ").toLowerCase().includes(term)));
    $("catalogList").innerHTML=rows.length?rows.map(p=>'<article class="card market-product"><span class="pill">'+esc(p.category||"منتج")+'</span><h3>'+esc(p.name)+'</h3><p>'+esc(p.description||"")+'</p><div class="product-meta">'+esc(p.business_profiles?.business_name||"متجر مِرسال")+'</div><div class="product-price">'+money(p.customer_price??p.price)+'</div><div class="product-meta">'+(p.track_inventory?'المخزون المتاح: '+esc(p.stock_quantity??0):'متاح للطلب')+'</div><div class="toolbar"><button type="button" class="secondary" data-view-product="'+esc(p.id)+'">تفاصيل المنتج</button><button type="button" data-add-product="'+esc(p.id)+'" '+(p.track_inventory&&Number(p.stock_quantity)<=0?'disabled':'')+'>أضف إلى السلة</button></div></article>').join(""):'<div class="empty">لا توجد نتائج مطابقة أو لا توجد منتجات متاحة حالياً.</div>';
  }
  function showProduct(id){
    const p=(snapshot?.products||[]).find(x=>x.id===id);if(!p)return;
    $("marketDetailName").textContent=p.name;
    $("marketDetailBody").innerHTML='<p>'+esc(p.description||"لا يوجد وصف إضافي لهذا المنتج.")+'</p><p><strong>التصنيف:</strong> '+esc(p.category||"غير مصنف")+'</p><p><strong>المنشأة:</strong> '+esc(p.business_profiles?.business_name||"")+'</p><p><strong>السعر:</strong> '+money(p.customer_price??p.price)+'</p><p><strong>التوفر:</strong> '+(p.track_inventory?'المخزون: '+esc(p.stock_quantity??0):'متاح للطلب')+'</p><button type="button" data-detail-add="'+esc(p.id)+'" '+(p.track_inventory&&Number(p.stock_quantity)<=0?'disabled':'')+'>أضف إلى السلة</button>';
    $("marketProductDetail").classList.remove("hidden");
    $("marketDetailBody").onclick=e=>{const b=e.target.closest("[data-detail-add]");if(!b)return;const product=(snapshot?.products||[]).find(x=>x.id===b.dataset.detailAdd);if(!product)return;const old=cart.get(product.id);if(old)old.quantity=Math.min(50,old.quantity+1);else cart.set(product.id,{product,quantity:1});renderCart();$("marketProductDetail").classList.add("hidden");$("marketCartPanel").classList.remove("hidden")};
  }
  function renderOrders(){
    const host=$("ordersList");if(!host||!snapshot)return;
    const stages=["pending","accepted","preparing","ready_for_pickup","assigned","picked_up","on_the_way","delivered"];
    const names=["استلام الطلب","قبول المنشأة","التجهيز","جاهز","إسناد الكابتن","الاستلام","في الطريق","التسليم"];
    host.innerHTML=(snapshot.orders||[]).length?(snapshot.orders||[]).map(o=>{
      const current=stages.indexOf(o.status),failed=["rejected","cancelled"].includes(o.status);
      const steps=failed?'<span class="pill">'+(o.status==="rejected"?"تم رفض الطلب":"تم إلغاء الطلب")+'</span>': '<div class="order-progress">'+names.map((n,i)=>'<span class="'+(i<=current?"done":"")+'">'+n+'</span>').join("")+'</div>';
      const items=(o.order_items||[]).map(x=>esc(x.product_name||x.product_name_snapshot||"منتج")+" × "+esc(x.quantity)).join("، ");
      return '<article class="item"><strong>طلب '+esc(o.order_number||o.id.slice(0,8))+'</strong><small>'+new Date(o.created_at).toLocaleString("ar")+' · '+esc(o.status)+'</small>'+steps+'<p>'+items+'</p><p>الإجمالي: '+money(o.total)+' · التوصيل: '+money(o.delivery_fee)+'</p><p>'+esc(o.delivery_address||"")+'</p>'+(["assigned","picked_up","on_the_way"].includes(o.status)?'<p data-delivery-code="'+esc(o.id)+'">جاري تحميل رمز التسليم...</p>':'')+(o.status==="pending"?'<button type="button" class="secondary" data-cancel-order="'+esc(o.id)+'">إلغاء الطلب</button>':'')+(o.status==="delivered"?'<button type="button" class="secondary" data-rate-order="'+esc(o.id)+'">تقييم الطلب</button>':'')+'</article>';
    }).join(""):'<div class="empty">لا توجد طلبات مسجلة حتى الآن.</div>';
    loadDeliveryCodes();loadRatingStatus();
  }
  async function loadRatingStatus(){
    for(const o of (snapshot?.orders||[]).filter(x=>x.status==="delivered")){const b=document.querySelector('[data-rate-order="'+CSS.escape(o.id)+'"]');if(!b)continue;try{const rated=await Mersal.v4.orderRatingStatus(o.id);if(rated){b.textContent="تم تقييم الطلب";b.disabled=true;}}catch(_){}}
  }
  async function openRatingModal(orderId){
    const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100009;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
    modal.innerHTML='<div style="width:min(460px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>تقييم تجربتك</h3><label>تقييم المنشأة</label><select id="m27MerchantRating"><option value="5">5 - ممتاز</option><option value="4">4 - جيد جداً</option><option value="3">3 - جيد</option><option value="2">2 - مقبول</option><option value="1">1 - ضعيف</option></select><label>تقييم الكابتن</label><select id="m27CaptainRating"><option value="5">5 - ممتاز</option><option value="4">4 - جيد جداً</option><option value="3">3 - جيد</option><option value="2">2 - مقبول</option><option value="1">1 - ضعيف</option></select><label>ملاحظتك (اختياري)</label><textarea id="m27RatingComment" rows="3"></textarea><p id="m27RatingError"></p><div style="display:flex;gap:8px;margin-top:12px"><button id="m27RatingSubmit">إرسال التقييم</button><button id="m27RatingCancel" class="secondary">إلغاء</button></div></div>';
    document.body.appendChild(modal);modal.querySelector("#m27RatingCancel").onclick=()=>modal.remove();
    modal.querySelector("#m27RatingSubmit").onclick=async()=>{const btn=modal.querySelector("#m27RatingSubmit");btn.disabled=true;try{await Mersal.v4.submitOrderRating(orderId,Number(modal.querySelector("#m27MerchantRating").value),Number(modal.querySelector("#m27CaptainRating").value),modal.querySelector("#m27RatingComment").value.trim());modal.remove();const msg=$("marketMessage");msg.textContent="شكراً لك، تم حفظ تقييمك.";msg.classList.remove("hidden","error");msg.classList.add("success");await enrich();}catch(e){modal.querySelector("#m27RatingError").textContent=e.message;btn.disabled=false;}};
  }
  async function loadDeliveryCodes(){
    const active=(snapshot?.orders||[]).filter(o=>["assigned","picked_up","on_the_way"].includes(o.status));
    for(const o of active){const el=document.querySelector('[data-delivery-code="'+CSS.escape(o.id)+'"]');if(!el)continue;try{const d=await Mersal.v4.getDeliveryCode(o.id);el.innerHTML='رمز التسليم الخاص بك: <strong style="letter-spacing:3px;font-size:20px">'+esc(d.code)+'</strong><small> · صالح حتى '+new Date(d.expires_at).toLocaleTimeString("ar")+'</small>';}catch(e){el.textContent="تعذر عرض رمز التسليم حالياً؛ تواصل مع الدعم إذا انتهت صلاحيته.";}}
  }
  function renderCart(){
    const entries=[...cart.values()], count=entries.reduce((s,x)=>s+x.quantity,0);
    if($("marketCartCount"))$("marketCartCount").textContent=String(count);
    if(!$("marketCartItems"))return;
    $("marketCartItems").innerHTML=entries.length?entries.map(x=>'<div class="market-cart-row"><div><strong>'+esc(x.product.name)+'</strong><div class="muted">'+esc(x.product.business_profiles?.business_name||"")+' · '+money(x.product.customer_price??x.product.price)+'</div></div><div><button type="button" class="secondary" data-cart-action="remove" data-id="'+esc(x.product.id)+'">حذف</button></div><div><button type="button" class="secondary" data-cart-action="qty" data-delta="-1" data-id="'+esc(x.product.id)+'">−</button> '+x.quantity+' <button type="button" class="secondary" data-cart-action="qty" data-delta="1" data-id="'+esc(x.product.id)+'">+</button></div></div>').join(""):'<div class="empty">سلتك فارغة. أضف منتجات من المتاجر.</div>';
    const estimate=entries.reduce((s,x)=>s+Number(x.product.customer_price??x.product.price)*x.quantity,0);
    $("marketTotal").textContent="إجمالي المنتجات التقديري: "+money(estimate)+" · أجرة التوصيل يحددها النظام بعد اختيار المنطقة";
  }
  function fillOptions(){
    const biz=[...new Map((snapshot.products||[]).map(p=>[p.business_id,{id:p.business_id,name:p.business_profiles?.business_name||"منشأة"}])).values()];
    $("marketBusiness").innerHTML='<option value="">كل المتاجر والمطاعم</option>'+biz.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");
    $("marketZone").innerHTML='<option value="">اختر المنطقة</option>'+(snapshot.zones||[]).map(z=>'<option value="'+esc(z.id)+'">'+esc(z.name)+'</option>').join("");
  }
  async function checkout(){
    const msg=$("marketMessage");msg.classList.add("hidden");
    try{
      if(!cart.size)throw new Error("السلة فارغة.");
      const zone=$("marketZone").value,address=$("marketAddress").value.trim(),notes=$("marketNotes").value.trim();
      if(!zone)throw new Error("اختر منطقة التسليم.");
      if(address.length<5)throw new Error("أدخل عنوان توصيل واضحاً (5 أحرف على الأقل).");
      const grouped=new Map();
      for(const {product,quantity} of cart.values()){
        if(!grouped.has(product.business_id))grouped.set(product.business_id,[]);
        grouped.get(product.business_id).push({product_id:product.id,quantity});
      }
      if(grouped.size>10)throw new Error("يمكن الطلب من 10 منشآت كحد أقصى في العملية الواحدة.");
      const orders=[...grouped.entries()].map(([business_id,items])=>({business_id,to_zone:zone,delivery_address:address,notes,items}));
      $("marketCheckout").disabled=true;
      const result=await Mersal.v4.createMultiBusinessOrder(orders,crypto.randomUUID());
      cart.clear();renderCart();$("marketCartPanel").classList.add("hidden");
      msg.textContent="تم إرسال "+(result.order_count||orders.length)+" طلب بنجاح. إجمالي الطلبات: "+money(result.total||0)+". تابع الحالة من قسم طلباتي.";
      msg.classList.remove("hidden");msg.classList.remove("error");msg.classList.add("success");
      if(typeof window.refresh==="function")await window.refresh();
    }catch(e){msg.textContent=e.message||"تعذر إتمام الطلب";msg.classList.remove("hidden");msg.classList.add("error")}
    finally{$("marketCheckout").disabled=false}
  }
  async function cancelCitizenOrder(orderId){
    const modal=document.createElement("div");modal.style.cssText="position:fixed;inset:0;z-index:100004;background:#020a16dd;display:flex;align-items:center;justify-content:center;padding:18px";
    modal.innerHTML='<div style="width:min(460px,100%);background:#10243d;color:#fff;border:1px solid #c8ad70;border-radius:18px;padding:20px"><h3>إلغاء الطلب</h3><p>يمكن إلغاء الطلب قبل قبول المنشأة. بعد القبول لن يظهر خيار الإلغاء للمواطن.</p><label>سبب الإلغاء</label><select id="m27CancelReason" style="width:100%"><option value="غيرت رأيي">غيرت رأيي</option><option value="أدخلت بيانات غير صحيحة">أدخلت بيانات غير صحيحة</option><option value="طلبت بالخطأ">طلبت بالخطأ</option><option value="سبب آخر">سبب آخر</option></select><label>ملاحظة (اختياري)</label><textarea id="m27CancelNote" rows="2" style="width:100%"></textarea><p id="m27CancelError" style="color:#e59b7c"></p><div style="display:flex;gap:8px;margin-top:14px"><button id="m27CancelConfirm">تأكيد الإلغاء</button><button id="m27CancelBack" class="secondary">رجوع</button></div></div>';
    document.body.appendChild(modal);
    const close=()=>modal.remove();
    modal.querySelector("#m27CancelBack").onclick=close;
    modal.querySelector("#m27CancelConfirm").onclick=async()=>{
      const btn=modal.querySelector("#m27CancelConfirm");btn.disabled=true;
      const reason=modal.querySelector("#m27CancelReason").value+" "+modal.querySelector("#m27CancelNote").value.trim();
      try{
        const {error}=await Mersal.db.rpc("mersal_update_order_status",{p_order_id:orderId,p_status:"cancelled",p_note:reason.trim()});
        if(error)throw error;
        close();const msg=$("marketMessage");msg.textContent="تم إلغاء الطلب وتحرير المبلغ المحجوز في محفظتك.";msg.classList.remove("hidden","error");msg.classList.add("success");await enrich();
      }catch(e){modal.querySelector("#m27CancelError").textContent=friendlyError(e)||"تعذر إلغاء الطلب";btn.disabled=false;}
    };
  }
  async function enrich(){
    try{snapshot=await Mersal.api("dashboard");fillOptions();renderProducts();renderCart();renderOrders()}
    catch(e){console.warn("Mersal marketplace unavailable",e)}
  }
  function start(){
    ensureUI();
    if(typeof window.refresh==="function"&&!window.__mersalMarketplaceWrapped){
      const old=window.refresh;
      window.refresh=async function(){const result=await old.apply(this,arguments);await enrich();return result};
      window.__mersalMarketplaceWrapped=true;
    }
    if(window.Mersal)Mersal.session().then(s=>{if(s)enrich()});
  }
  document.addEventListener("click",ev=>{const r=ev.target.closest("[data-rate-order]");if(r)openRatingModal(r.dataset.rateOrder);const b=ev.target.closest("[data-cancel-order]");if(b)cancelCitizenOrder(b.dataset.cancelOrder);});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();