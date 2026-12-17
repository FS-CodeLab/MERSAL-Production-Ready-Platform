"use client";
import { useMemo,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
type Zone={id:string;name:string};
type Price={from_zone:string;to_zone:string;price:number;minimum_fee:number;active:boolean};
type Product={id:string;business_id:string;name:string;description:string|null;category:string|null;price:number;customer_price:number;merchant_markup:number;business_profiles:{business_name:string;zone_id:string|null}};
type CartLine={product:Product;quantity:number};
const money=(n:number)=>new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(n);
async function createOrder(payload:Record<string,unknown>){const supabase=createSupabaseBrowserClient();const {data,error}=await supabase.functions.invoke("mersal-api",{body:payload});if(error)throw new Error(error.message);if(data?.error)throw new Error(String(data.error));return data?.data;}
export function CustomerStorefront({products,zones,deliveryPrices}:{products:Product[];zones:Zone[];deliveryPrices:Price[]}){
 const router=useRouter();
 const [cart,setCart]=useState<Record<string,CartLine>>({});
 const [toZone,setToZone]=useState("");
 const [address,setAddress]=useState("");
 const [notes,setNotes]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [orderResult,setOrderResult]=useState<{order_number:string;total:number}|null>(null);
 const idempotency=useRef("");
 const groups=useMemo(()=>{const map=new Map<string,{id:string;name:string;zone_id:string|null;products:Product[]}>();for(const p of products){const b=p.business_profiles;if(!map.has(p.business_id))map.set(p.business_id,{id:p.business_id,name:b?.business_name||"منشأة مِرسال",zone_id:b?.zone_id||null,products:[]});map.get(p.business_id)!.products.push(p);}return [...map.values()];},[products]);
 const selectedBusiness=Object.values(cart)[0]?.product.business_id||"";
 const business=groups.find(g=>g.id===selectedBusiness);
 const lines=Object.values(cart);
 const itemsTotal=lines.reduce((sum,l)=>sum+Number(l.product.customer_price)*l.quantity,0);
 const selectedPrice=business&&toZone?deliveryPrices.find(p=>p.from_zone===business.zone_id&&p.to_zone===toZone&&p.active):undefined;
 const deliveryFee=selectedPrice?Math.max(Number(selectedPrice.price),Number(selectedPrice.minimum_fee)):0;
 const total=itemsTotal+deliveryFee;
 function add(product:Product){setError("");setNotice("");setOrderResult(null);if(selectedBusiness&&selectedBusiness!==product.business_id){setError("يمكنك إتمام طلب من منشأة واحدة في كل مرة. أفرغ السلة للانتقال إلى منشأة أخرى.");return;}setCart(old=>({...old,[product.id]:{product,quantity:(old[product.id]?.quantity||0)+1}}));}
 function change(productId:string,delta:number){setCart(old=>{const next={...old};const line=next[productId];if(!line)return old;const qty=line.quantity+delta;if(qty<=0)delete next[productId];else next[productId]={...line,quantity:Math.min(50,qty)};return next;});}
 async function submit(){setError("");setNotice("");if(!business||!lines.length)return setError("أضف المنتجات إلى السلة أولاً.");if(!business.zone_id)return setError("لم تحدد الإدارة منطقة المنشأة بعد؛ لا يمكن حساب التوصيل بدقة.");if(!toZone)return setError("اختر منطقة التسليم.");if(!selectedPrice)return setError("لا يوجد سعر توصيل معتمد لهذه الوجهة.");if(address.trim().length<5)return setError("أدخل عنوان توصيل واضحًا.");setBusy(true);try{if(!idempotency.current)idempotency.current=crypto.randomUUID();const result=await createOrder({action:"citizen.create_order",business_id:business.id,to_zone:toZone,delivery_address:address.trim(),notes:notes.trim(),idempotency_key:idempotency.current,items:lines.map(l=>({product_id:l.product.id,quantity:l.quantity}))});setOrderResult({order_number:result.order_number,total:Number(result.total)});setNotice("تم تسجيل طلبك بنجاح. ستظهر حالته في صفحة طلباتي.");setCart({});setAddress("");setNotes("");setToZone("");idempotency.current="";router.refresh();}catch(e){setError(e instanceof Error?e.message:"تعذر إرسال الطلب. حاول مرة أخرى.");}finally{setBusy(false);}}
 return <div className="dashboard-stack customer-storefront"><div className="page-intro"><span className="eyebrow">تسوّق مع مِرسال</span><h2>اكتشف المتاجر والمنتجات</h2><p>اختر منتجاتك من منشأة واحدة، وحدد منطقة التسليم لعرض سعر التوصيل المعتمد.</p></div>
  {orderResult&&<div className="storefront-success" role="status"><b>تم استلام طلبك {orderResult.order_number}</b><span>الإجمالي {money(orderResult.total)} • الدفع نقدًا عند الاستلام</span><a href="/customer/orders">متابعة الطلب</a></div>}
  {error&&<p className="form-error" role="alert">{error}</p>}{notice&&!orderResult&&<p className="form-success" role="status">{notice}</p>}
  {groups.length===0?<section className="panel-card"><h3>لا توجد منتجات متاحة حاليًا</h3><p className="muted">ستظهر منتجات المنشآت المعتمدة هنا عند إضافتها وفتح استقبال الطلبات.</p></section>:groups.map(group=><section className="panel-card storefront-business" key={group.id}><div className="storefront-business-head"><div><span className="eyebrow">متجر على مِرسال</span><h3>{group.name}</h3><small>{group.zone_id?"منطقة التوصيل محددة":"بانتظار تحديد منطقة المنشأة من الإدارة"}</small></div><span className="state-pill">{group.products.length} منتج</span></div><div className="storefront-products">{group.products.map(p=><article className="storefront-product" key={p.id}><div className="storefront-product-info"><b>{p.name}</b>{p.category&&<small>{p.category}</small>}{p.description&&<p>{p.description}</p>}<strong>{money(Number(p.customer_price??p.price))}</strong>{Number(p.merchant_markup||0)>0&&<small>يشمل رسوم الخدمة</small>}</div><button className="btn btn-secondary" disabled={!group.zone_id||!!selectedBusiness&&selectedBusiness!==group.id} onClick={()=>add(p)}>إضافة للسلة</button></article>)}</div></section>)}
  <section className="panel-card storefront-checkout"><div className="storefront-business-head"><div><span className="eyebrow">سلة المشتريات</span><h3>مراجعة الطلب وإرساله</h3></div><span className="state-pill">{lines.reduce((n,l)=>n+l.quantity,0)} قطعة</span></div>
   {!lines.length?<p className="muted">سلتك فارغة. اختر المنتجات التي تريد طلبها.</p>:<><div className="storefront-cart-lines">{lines.map(l=><div className="storefront-cart-line" key={l.product.id}><div><b>{l.product.name}</b><small>{money(Number(l.product.customer_price))} للقطعة</small></div><div className="quantity-control"><button type="button" onClick={()=>change(l.product.id,-1)} aria-label="تقليل الكمية">−</button><b>{l.quantity}</b><button type="button" onClick={()=>change(l.product.id,1)} aria-label="زيادة الكمية">+</button></div><strong>{money(Number(l.product.customer_price)*l.quantity)}</strong></div>)}</div>
    <div className="storefront-checkout-grid"><label>منطقة التسليم<select value={toZone} onChange={e=>setToZone(e.target.value)}><option value="">اختر المنطقة</option>{zones.map(z=><option value={z.id} key={z.id}>{z.name}</option>)}</select></label><label>عنوان التوصيل التفصيلي<input value={address} onChange={e=>setAddress(e.target.value)} maxLength={300} placeholder="الشارع، أقرب معلم، رقم المنزل..." /></label><label>ملاحظات للسائق أو المتجر<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} maxLength={500}/></label></div>
    <div className="storefront-total"><span>قيمة المنتجات</span><b>{money(itemsTotal)}</b><span>رسوم التوصيل</span><b>{selectedPrice?money(deliveryFee):"تُحسب بعد اختيار المنطقة"}</b><span className="storefront-grand">الإجمالي عند الاستلام</span><strong className="storefront-grand">{selectedPrice?money(total):"—"}</strong></div>
    <div className="storefront-payment-note"><b>طريقة الدفع: نقدًا عند الاستلام</b><small>لا يتم خصم أي مبلغ من محفظتك عند إنشاء الطلب.</small></div>
    <button className="btn btn-primary storefront-submit" disabled={busy||!selectedPrice||!address.trim()||!lines.length} onClick={()=>void submit()}>{busy?"جارٍ إرسال الطلب...":"تأكيد الطلب"}</button>
   </>}
  </section>
 </div>;
}
