import Link from "next/link";
import { CareersApplication } from "@/components/careers-application";
export const metadata={title:"فرص العمل | مِرسال",description:"قدّم طلبك للانضمام إلى فريق مِرسال عبر خمس خطوات."};
export default function CareersPage(){return <main className="careers-page"><header className="careers-header"><Link href="/">مِرسال</Link><span>مِرسال… طريقك الأسرع للوصول</span></header><CareersApplication/></main>}
