"use client";
import { useMemo,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
type Zone={id:string;name:string};
type Price={from_zone:string;to_zone:string;price:number;minimum_fee:number;active:boolean};
type Product={id:string;business_id:string;name:string;description:string|null;category:string|null;price:number;customer_price:number;merchant_markup:number;track_inventory?:boolean;stock_quantity?:number|null;unit_label?:string|null;product_options?:Array<{name:string}>;business_profiles:{business_name:string;zone_id:string|null}};
type CartLine={product:Product;quantity:number};
const money=(n:number)=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(n);
async function createOrder(payload:Record<string,unknown>){const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.functions.invoke("mersal-api",{body:payload});if(error)throw new Error(error.message);if(data?.error)throw new Error(String(data.error));return data?.data;}
export function CustomerStorefront({products,zones,deliveryPrices}:{products:Product[];zones:Zone[];deliveryPrices:Price[]}){
 const router=useRouter();
 const [cart,setCart]=useState<Record<string,CartLine>>({});
 const [toZone,setToZone]=useState("");
 const [address,setAddress]=useState("");
 const [notes,setNotes]=useState("");
 const [couponCode,setCouponCode]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [orderResult,setOrderResult]=useState<{order_count:number;total:number;discount_total?:number;coupon_code?:string}|null>(null);
 const idempotency=useRef("");
 const groups=useMemo(()=>{const map=new Map<string,{id:string;name:string;zone_id:string|null;products:Product[]}>();for(const p of products){const b=p.business_profiles;if(!map.has(p.business_id))map.set(p.business_id,{id:p.business_id,name:b?.business_name||"منشأة مِرسال",zone_id:b?.zone_id||null,products:[]});map.get(p.business_id)!.products.push(p);}return [...map.values()];},[products]);
 const lines=Object.values(cart);
 const cartGroups=useMemo(()=>groups.map(g=>({...g,lines:lines.filter(l=>l.product.business_id===g.id)})).filter(g=>g.lines.length>0),[groups,lines]);
 const pricedGroups=cartGroups.map(g=>({ ...g,price:g.zone_id&&toZone?deliveryPrices.find(p=>p.from_zone===g.zone_id&&p.to_zone===toZone&&p.active):undefined }));
 const itemsTotal=lines.reduce((sum,l)=>sum+Number(l.product.customer_price)*l.quantity,0);
 const canPriceAll=pricedGroups.length>0&&pricedGroups.every(g=>!!g.zone_id&&!!g.price);
 const deliveryFee=pricedGroups.reduce((sum,g)=>sum+(g.price?Math.max(Number(g.price.price),Number(g.price.minimum_fee)):0),0);
 const total=itemsTotal+deliveryFee;
 function add(product:Product){setError("");setNotice("");setOrderResult(null);const current=cart[product.id]?.quantity||0;if(product.track_inventory&&(Number(product.stock_quantity||0)<=current)){setError("الكمية المتاحة من هذا المنتج غير كافية.");return;}setCart(old=>({...old,[product.id]:{product,quantity:(old[product.id]?.quantity||0)+1}}));}
 function change(productId:string,delta:number){setCart(old=>{const next={...old};const line=next[productId];if(!line)return old;const qty=line.quantity+delta;if(qty<=0)delete next[productId];else next[productId]={...line,quantity:Math.min(50,qty)};return next;});}
 async function submit(){setError("");setNotice("");if(!lines.length)return setError("أضف المنتجات إلى السلة أولاً.");if(!toZone)return setError("اختر منطقة التسليم.");if(!canPriceAll)return setError("لا يوجد سعر توصيل معتمد لكل منشأة في هذه الوجهة، أو لم تحدد الإدارة منطقة أحد المتاجر.");if(address.trim().length<5)return setError("أدخل عنوان توصيل واضحًا.");setBusy(true);try{if(!idempotency.current)idempotency.current=crypto.randomUUID();const result=await createOrder({action:"citizen.create_multi_business_order",idempotency_key:idempotency.current,coupon_code:couponCode.trim().toUpperCase(),orders:pricedGroups.map(g=>({business_id:g.id,to_zone:toZone,delivery_address:address.trim(),notes:notes.trim(),items:g.lines.map(l=>({product_id:l.product.id,quantity:l.quantity}))}))});setOrderResult({order_count:Number(result.order_count||0),total:Number(result.total||0),discount_total:Number(result.discount_total||0),coupon_code:result.coupon_code||""});setNotice("تم إنشاء طلب فرعي مستقل لكل منشأة. يمكنك متابعة كل طلب من صفحة طلباتي.");setCart({});setAddress("");setNotes("");setToZone("");setCouponCode("");idempotency.current="";router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر إرسال الطلب. حاول مرة أخرى.");}finally{setBusy(false);}}
 return <div className="dashboard-stack customer-storefront"><div className="page-intro"><span className="eyebrow">تسوّق مع مِرسال</span><h2>اكتشف المتاجر والمنتجات</h2><p>تسوّق من عدة منشآت في سلة واحدة؛ ينشئ النظام طلبًا فرعيًا مستقلاً لكل منشأة.</p></div>
  {orderResult&&<div className="storefront-success" role="status"><b>تم إنشاء {orderResult.order_count} طلبات فرعية مستقلة</b><span>{orderResult.discount_total?`خصم ${money(orderResult.discount_total)} بالكوبون ${orderResult.coupon_code} • `:""}الإجمالي {money(orderResult.total)} • الدفع نقدًا عند الاستلام</span><a href="/customer/orders">متابعة الطلب</a></div>}
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&!orderResult&&<p className="form-success" role="status">{notice}</p>}
  {groups.length===0?<section className="panel-card"><h3>لا توجد منتجات متاحة حاليًا</h3><p className="muted">ستظهر منتجات المنشآت المعتمدة هنا عند إضافتها وفتح استقبال الطلبات.</p></section>:groups.map(group=><section className="panel-card storefront-business" key={group.id}><div className="storefront-business-head"><div><span className="eyebrow">متجر على مِرسال</span><h3>{group.name}</h3><small>{group.zone_id?"منطقة التوصيل محددة":"بانتظار تحديد منطقة المنشأة من الإدارة"}</small></div><span className="state-pill">{group.products.length} منتج</span></div><div className="storefront-products">{group.products.map(p=><article className="storefront-product" key={p.id}><div className="storefront-product-info"><b>{p.name}</b>{p.category&&<small>{p.category}</small>}{p.description&&<p>{p.description}</p>}<strong>{money(Number(p.customer_price??p.price))}</strong>{Number(p.merchant_markup||0)>0&&<small>يشمل رسوم الخدمة</small>}{p.track_inventory&&<small>{Number(p.stock_quantity||0)>0?"المتوفر: "+p.stock_quantity+" "+(p.unit_label||"قطعة"):"نفد المخزون"}</small>}</div><button className="btn btn-secondary" disabled={!group.zone_id||(p.track_inventory&&Number(p.stock_quantity||0)<=(cart[p.id]?.quantity||0))} onClick={()=>add(p)}>{p.track_inventory&&Number(p.stock_quantity||0)<=(cart[p.id]?.quantity||0)?"غير متاح":"إضافة للسلة"}</button></article>)}</div></section>)}
  <section className="panel-card storefront-checkout"><div className="storefront-business-head"><div><span className="eyebrow">سلة المشتريات</span><h3>مراجعة الطلب وإرساله</h3></div><span className="state-pill">{lines.reduce((n,l)=>n+l.quantity,0)} قطعة</span></div>
   {!lines.length?<p className="muted">سلتك فارغة. اختر المنتجات التي تريد طلبها.</p>:<><div className="storefront-cart-lines">{lines.map(l=><div className="storefront-cart-line" key={l.product.id}><div><b>{l.product.name}</b><small>{money(Number(l.product.customer_price))} للقطعة</small></div><div className="quantity-control"><button type="button" onClick={()=>change(l.product.id,-1)} aria-label="تقليل الكمية">−</button><b>{l.quantity}</b><button type="button" onClick={()=>change(l.product.id,1)} aria-label="زيادة الكمية">+</button></div><strong>{money(Number(l.product.customer_price)*l.quantity)}</strong></div>)}</div>
    <div className="storefront-checkout-grid"><label>منطقة التسليم<select value={toZone} onChange={e=>setToZone(e.target.value)}><option value="">اختر المنطقة</option>{zones.map(z=><option value={z.id} key={z.id}>{z.name}</option>)}</select></label><label>عنوان التوصيل التفصيلي<input value={address} onChange={e=>setAddress(e.target.value)} maxLength={300} placeholder="الشارع، أقرب معلم، رقم المنزل..." /></label><label>ملاحظات للسائق أو المتجر<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} maxLength={500}/></label><label>كود الخصم (اختياري)<input value={couponCode} onChange={e=>setCouponCode(e.target.value.toUpperCase())} maxLength={32} placeholder="أدخل رمز الكوبون"/></label></div>
    <div className="storefront-total"><span>قيمة المنتجات</span><b>{money(itemsTotal)}</b><span>رسوم التوصيل لجميع المنشآت</span><b>{canPriceAll?money(deliveryFee):"تُحسب بعد اختيار المنطقة"}</b><span className="storefront-grand">الإجمالي عند الاستلام</span><strong className="storefront-grand">{canPriceAll?money(total):"—"}</strong></div>
    <div className="storefront-payment-note"><b>طريقة الدفع: نقدًا عند الاستلام</b><small>يمكن تطبيق كوبون خصم صالح عند تأكيد الطلب. لا يتم خصم أي مبلغ من محفظتك عند إنشاء الطلب.</small></div>
    <button className="btn btn-primary storefront-submit" disabled={busy||!canPriceAll||!address.trim()||!lines.length} onClick={()=>void submit()}>{busy?"جارٍ إرسال الطلب...":"تأكيد الطلب"}</button>
   </>}
  </section>
 </div>;
}
