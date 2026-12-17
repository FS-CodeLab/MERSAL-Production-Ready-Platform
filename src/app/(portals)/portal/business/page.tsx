import { callMersalApi } from "@/lib/api";
import { BusinessWorkspace } from "@/components/business-workspace";
type Dashboard={profile:{id:string};business:{business_name:string}|null;orders:Array<{id:string;order_number:string|null;status:string;total:number;merchant_due:number|null;items_total:number;created_at:string;delivery_address:string|null;notes:string|null}>;products:Array<{id:string;name:string;price:number;active:boolean;category:string|null}>};
type Operations={hours:Array<{day_of_week:number;opens_at:string|null;closes_at:string|null;is_closed:boolean;delivery_enabled:boolean;pickup_enabled:boolean}>;staff:Array<{id:string;full_name:string;phone:string;staff_role:string;shift_start:string|null;shift_end:string|null;work_days:number[];active:boolean}>;analytics:{today_orders:number;today_revenue:number;average_order:number;orders_30_days:number};conversations:Array<{id:string;customer_id:string;customer_name:string;order_id:string|null;subject:string|null;status:string;last_message_at:string}>};
type Inbox={messages:Array<{id:string;conversation_id:string;sender_id:string;sender_role:string;message:string;created_at:string;read_at:string|null}>};
export default async function BusinessPage(){
 try{
  const [dashboard,operations,inbox]=await Promise.all([
   callMersalApi<Dashboard>({action:"dashboard"}),
   callMersalApi<Operations>({action:"business.get_operations"}),
   callMersalApi<Inbox>({action:"business.list_messages"})
  ]);
  return <BusinessWorkspace businessId={dashboard.profile.id} businessName={dashboard.business?.business_name||"إدارة المنشأة"} initialOrders={dashboard.orders||[]} products={dashboard.products||[]} initialHours={operations.hours||[]} initialStaff={operations.staff||[]} analytics={operations.analytics} initialConversations={operations.conversations||[]} initialMessages={inbox.messages||[]}/>;
 }catch(e){return <div className="notice notice-error"><div><b>تعذر تحميل لوحة المنشأة</b><p>{e instanceof Error?e.message:"حدث خطأ غير متوقع."}</p></div></div>}
}
