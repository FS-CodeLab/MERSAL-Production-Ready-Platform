import { callMersalApi } from "@/lib/api";
import { CircleAlert } from "lucide-react";
import { ProductForm,ProductVariantForm,WalletTransferForm,WithdrawalForm,OrderStatusForm,AdminReviewQueue } from "@/components/portal-actions";
import { OperationalSettingsPanel,MerchantOperationsPanel } from "@/components/operational-settings";
import { AdminAccountControls,AdminWalletReversalPanel } from "@/components/admin-finance-controls";
import { WalletStatementButton,TreasuryStatementButton } from "@/components/wallet-statement";
import { PushNotificationControl,LocationShareControl } from "@/components/device-permissions";
import { PaymentProvidersAdmin } from "@/components/payment-providers-admin";
import { CustomerStorefront } from "@/components/customer-storefront";
import { AdminOrderAssignmentPanel } from "@/components/admin-order-assignment";
import { CaptainCashRemittanceAdmin } from "@/components/captain-cash-remittance-admin";
import { BusinessCategoryAdmin } from "@/components/business-category-admin";
import { AdminCouponWorkspace,AdminDocumentReviewWorkspace,EmployeePermissionWorkspace,AdminSupportWorkspace } from "@/components/admin-workspaces";
import { CustomerWalletTopup,AdminTopupReviewWorkspace } from "@/components/wallet-topup-workspace";

type Row = Record<string, unknown> & { business_profiles?: { business_name?: string } };
type StorefrontProduct = {id:string;business_id:string;name:string;description:string|null;category:string|null;price:number;customer_price:number;merchant_markup:number;business_profiles:{business_name:string;zone_id:string|null}};
type DeliveryPrice = {from_zone:string;to_zone:string;price:number;minimum_fee:number;active:boolean};
type AssignmentOrder = {id:string;order_number:string|null;status:string;total:number;created_at:string;delivery_address:string|null;captain_id:string|null};
type ManagedUser = {
 id:string;full_name:string;phone:string|null;email:string|null;roles:string[];
 account_status:"active"|"warned"|"suspended";account_status_reason:string|null;account_status_until:string|null;
 wallet:{id:string;balance:number;currency:string}|null;
 wallets?:Array<{id:string;balance:number;currency:string;wallet_type:string}>;
};
type Zone = {id:string;name:string;active:boolean;parent_id:string|null;zone_level:"city"|"area"|"neighborhood"|"street";accepting_orders:boolean;service_paused:boolean;pause_reason?:string|null};
type Business = {user_id:string;business_name:string;business_type:string;city:string|null;zone_id:string|null;accepting_orders:boolean;service_paused:boolean;pause_reason:string|null};
type DashboardData = {
 profile?:{account_status?:string;account_status_reason?:string|null};
 roles?:string[];
 employee_permissions?:string[];
 wallet?:{id:string;balance:number;currency:string}|null;
 transactions?:Row[];orders?:Row[];products?:Row[];applications?:Row[];
 topups?:Row[];withdrawals?:Row[];admin_payment_methods?:Row[];payment_methods?:Array<{id:string;name:string;account_name:string|null;account_number:string|null;instructions:string|null;logo_path?:string|null}>;
 operational_settings?:Record<string,unknown>;zones?:Zone[];businesses?:Business[];users?:ManagedUser[];
 [key:string]:unknown;
};
const configs:Record<string,{title:string;description:string;headers:string[]}>={
 orders:{title:"إدارة الطلبات",description:"الطلبات المرتبطة بحسابك وصلاحياتك.",headers:["رقم الطلب","الحالة","الإجمالي","تاريخ الإنشاء"]},
 products:{title:"المنتجات والمخزون",description:"إدارة كتالوج المنشأة والمنتجات النشطة.",headers:["اسم المنتج","التصنيف","السعر","الحالة"]},
 wallet:{title:"المحفظة والحركات",description:"عرض الرصيد والحركات المسجلة في محفظتك.",headers:["الوصف","نوع الحركة","المبلغ","التاريخ"]},
 discover:{title:"اكتشف المتاجر",description:"المنشآت والمنتجات المتاحة للطلب.",headers:["المنتج","المنشأة","التصنيف","السعر"]},
 addresses:{title:"عناويني",description:"إدارة عناوين التوصيل المحفوظة.",headers:[]},
 business:{title:"إدارة المنشأة",description:"بيانات نشاطك ومنتجاتك وطلباتك.",headers:[]},
 captain:{title:"مهام التوصيل",description:"طلبات التوصيل المسندة إلى حسابك.",headers:[]},
 subscriptions:{title:"الاشتراكات",description:"إدارة باقة المنشأة وحالة الاشتراك.",headers:[]},
 users:{title:"المستخدمون",description:"إدارة الحسابات والأدوار وفق صلاحيات الإدارة.",headers:[]},
 businesses:{title:"المنشآت والكباتن",description:"مراجعة حسابات مقدمي الخدمات وطلبات الانضمام.",headers:[]},
 accounting:{title:"المحاسبة والتسويات",description:"وحدة المحاسبة المزدوجة والتسويات المالية.",headers:[]},
 payments:{title:"مزودو الدفع",description:"إعدادات الدفع وعمليات المزودين وسجلات المطابقة.",headers:[]},
 coupons:{title:"الكوبونات والعروض",description:"إدارة رموز الخصم وقواعد استخدامها.",headers:[]},
 support:{title:"الدعم الفني",description:"متابعة طلبات الدعم وملاحظات المستخدمين.",headers:[]},
 security:{title:"الصلاحيات وسجل التدقيق",description:"مراجعة أدوار المستخدمين والأحداث الحساسة.",headers:[]},
 settings:{title:"إعدادات المنصة",description:"إعدادات التشغيل العامة والمناطق والتسعير.",headers:[]}
};
export async function ModulePage({module}:{module:string}){
 const c=configs[module]||{title:"الخدمة",description:"",headers:[]};
 let data:DashboardData;
 try{data=await callMersalApi<DashboardData>({action:"dashboard"});}
 catch(e){return <div className="notice notice-error"><CircleAlert/><div><b>تعذر تحميل بيانات الخدمة</b><p>{e instanceof Error?e.message:"حدث خطأ."}</p></div></div>}
 const listKey=module==="orders"?"orders":module==="products"||module==="discover"?"products":module==="wallet"?"transactions":module==="businesses"?"applications":"";
 const rows=(listKey?(data[listKey]||[]):[]) as Row[];
 return <div className="dashboard-stack">
 <PushNotificationControl/>
 {data.profile?.account_status==="warned"&&<div className="account-notice account-notice-warning"><b>تنبيه من إدارة مِرسال</b><span>{data.profile.account_status_reason||"يرجى مراجعة الدعم."}</span></div>}
 {data.profile?.account_status==="suspended"&&<div className="account-notice account-notice-danger"><b>حسابك موقوف مؤقتًا</b><span>{data.profile.account_status_reason||"تم تعليق العمليات على حسابك."}</span></div>}
 <div className="page-intro"><span className="eyebrow">خدمات مِرسال</span><h2>{c.title}</h2><p>{c.description}</p></div>
 {module==="addresses"&&<LocationShareControl/>}
 {module==="settings"&&data.roles?.includes("admin")&&<><OperationalSettingsPanel settings={data.operational_settings||{}} zones={data.zones||[]}/><MerchantOperationsPanel businesses={data.businesses||[]} zones={data.zones||[]}/></>}
 {module==="discover"&&data.roles?.includes("citizen")&&<CustomerStorefront products={(data.products||[]) as unknown as StorefrontProduct[]} zones={data.zones||[]} deliveryPrices={(data.delivery_prices||[]) as unknown as DeliveryPrice[]}/>}
 {module==="users"&&data.roles?.includes("admin")&&<AdminAccountControls users={data.users||[]}/>}
 {module==="accounting"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("finance.read")||data.employee_permissions?.includes("finance.reverse"))&&<>{(data.roles?.includes("admin")||data.employee_permissions?.includes("finance.read"))&&<TreasuryStatementButton/>}{(data.roles?.includes("admin")||data.employee_permissions?.includes("finance.reverse"))&&<AdminWalletReversalPanel users={data.users||[]}/>}</>}
 {module==="products"&&data.roles?.includes("business")&&<><ProductForm/><ProductVariantForm products={(data.products||[]).map(p=>({id:String(p.id),name:String(p.name)}))}/></>}
 {module==="wallet"&&data.roles?.includes("citizen")&&<CustomerWalletTopup wallet={data.wallet||null} paymentMethods={data.payment_methods||[]}/>}
 {module==="wallet"&&!data.roles?.includes("citizen")&&<><div className="metric-card"><span className="metric-label">الرصيد المتاح</span><strong>{data.wallet?new Intl.NumberFormat("ar-PS",{style:"currency",currency:data.wallet.currency||"ILS"}).format(data.wallet.balance):"لا توجد محفظة مرتبطة بهذا الدور"}</strong></div>{data.wallet&&<WalletStatementButton walletId={data.wallet.id} label="تنزيل كشف حساب المحفظة"/>}<WalletTransferForm/>{(data.roles||[]).some(r=>["captain","business"].includes(r))&&<WithdrawalForm/>}</>}
 {module==="orders"&&data.roles?.some(r=>["admin","employee"].includes(r))&&<AdminOrderAssignmentPanel orders={(data.orders||[]) as unknown as AssignmentOrder[]} captains={(data.users||[]).filter(u=>u.roles.includes("captain")&&u.account_status==="active").map(u=>({id:u.id,full_name:u.full_name,phone:u.phone}))}/>}{module==="orders"&&data.roles?.includes("captain")&&<OrderStatusForm/>}
 {module==="businesses"&&<><BusinessCategoryAdmin/><AdminReviewQueue items={data.applications||[]} kind="application"/></>}
 {module==="coupons"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("coupons.manage"))&&<AdminCouponWorkspace/>}
 {module==="security"&&data.roles?.includes("admin")&&<EmployeePermissionWorkspace/>}
 {module==="documents"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("documents.review"))&&<AdminDocumentReviewWorkspace/>}
 {module==="support"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("support.manage"))&&<AdminSupportWorkspace/>}
 {module==="accounting"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("finance.approve"))&&<CaptainCashRemittanceAdmin/>}
 {module==="payments"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("payments.manage"))&&<PaymentProvidersAdmin initialMethods={(data.admin_payment_methods||[]) as Array<{id:string;name:string;account_name:string;account_number:string;instructions:string;active:boolean}>}/>}
 {module==="payments"&&(data.roles?.includes("admin")||data.employee_permissions?.includes("finance.approve"))&&<><AdminTopupReviewWorkspace items={(data.topups||[]) as unknown as Array<{id:string;user_id:string;amount:number;method_id:string|null;receipt_path:string;reference:string|null;status:string;created_at:string}>} paymentMethods={(data.admin_payment_methods||[]) as unknown as Array<{id:string;name:string;account_name:string|null;account_number:string|null;instructions:string|null;logo_path?:string|null}>}/><div className="panel-card"><h3>طلبات السحب</h3><AdminReviewQueue items={data.withdrawals||[]} kind="withdrawal"/></div></>}
 {module!=="discover"&&rows.length>0?<div className="table-wrap"><table><thead><tr>{c.headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={String(r.id||i)}>{module==="discover"?<><td>{String(r.name||"—")}</td><td>{String(r.business_profiles?.business_name||"—")}</td><td>{String(r.category||"—")}</td><td><b>{new Intl.NumberFormat("ar-PS",{style:"currency",currency:"ILS"}).format(Number(r.customer_price??r.price??0))}</b>{Number(r.merchant_markup||0)>0&&<small className="catalog-price-note">سعر المتجر {Number(r.price).toFixed(2)} + رسوم مِرسال {Number(r.merchant_markup).toFixed(2)}</small>}</td></>:<><td>{String(r.name||r.description||r.id||"—")}</td><td>{String(r.status||r.category||r.kind||"—")}</td><td>{String(r.total??r.price??r.amount??"—")}</td><td>{String(r.created_at||r.active||"—")}</td></>}</tr>)}</tbody></table></div>:module==="discover"?null:<div className="panel-card"><h3>بيانات الوحدة</h3><p className="muted">{module==="products"?"أضف منتجاتك من النموذج أعلاه.":module==="wallet"?"تظهر الحركات هنا عند توفرها في حسابك.":"لا توجد سجلات لعرضها حاليًا، أو أن الوحدة تحتاج استكمال الربط بعد تدقيق قاعدة البيانات."}</p></div>}
 </div>;
}
