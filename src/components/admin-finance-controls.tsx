"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { WalletStatementButton } from "@/components/wallet-statement";

type ManagedUser = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  roles: string[];
  account_status: "active" | "warned" | "suspended";
  account_status_reason: string | null;
  account_status_until: string | null;
  wallet: { id: string; balance: number; currency: string } | null;
  wallets?: Array<{id:string;balance:number;currency:string;wallet_type:string}>;
};

async function invoke(payload: Record<string, unknown>) {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.functions.invoke("mersal-api", { body: payload });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return data?.data;
}

const statusLabel: Record<string,string> = {
  active: "نشط",
  warned: "عليه تحذير",
  suspended: "موقوف",
};
const roleLabel: Record<string,string> = {
  citizen: "مواطن",
  captain: "كابتن",
  business: "مطعم / متجر",
  employee: "موظف",
  admin: "مدير",
};

export function AdminAccountControls({ users }: { users: ManagedUser[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string,{status:string;reason:string}>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const filtered = useMemo(() => users.filter(u =>
    u.roles.some(role=>["citizen","captain","business"].includes(role)) &&
    [u.full_name,u.phone || "",u.email || "",...u.roles.map(r=>roleLabel[r] || r)]
      .join(" ").toLowerCase().includes(query.toLowerCase())
  ), [users,query]);

  function draft(user: ManagedUser) {
    return drafts[user.id] || {
      status: user.account_status || "active",
      reason: user.account_status_reason || "",
    };
  }
  async function save(user: ManagedUser) {
    const value = draft(user);
    if (!value.reason.trim()) { setError("اكتب سبب الإجراء قبل الحفظ."); return; }
    setBusy(user.id); setError(""); setNotice("");
    try {
      await invoke({ action:"admin.set_account_status", user_id:user.id, status:value.status, reason:value.reason.trim() });
      setNotice("تم تحديث حالة الحساب وتسجيل الإجراء في سجل التدقيق.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحديث الحساب.");
    } finally { setBusy(""); }
  }

  return <section className="panel-card">
    <div className="section-heading">
      <div><h3>إدارة حسابات المواطنين والكباتن والمتاجر</h3><p>تحذير أو إيقاف العمليات أو إعادة التفعيل دون حذف الحساب أو سجلاته المالية؛ يبقى السجل متاحًا لصاحب الحساب.</p></div>
      <span className="count-chip">{filtered.length} حساب</span>
    </div>
    <label className="admin-search">بحث بالاسم أو رقم الجوال أو البريد
      <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث عن حساب..."/>
    </label>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="form-success" role="status">{notice}</p>}
    <div className="account-list">
      {filtered.map(user => {
        const value = draft(user);
        return <article className="account-row" key={user.id}>
          <div className="account-summary">
            <b>{user.full_name || "بدون اسم"}</b>
            <small>{user.phone || user.email || user.id}</small>
            <div className="account-tags">
              {user.roles.map(role=><span className="count-chip" key={role}>{roleLabel[role] || role}</span>)}
              <span className={user.account_status==="active"?"ops-state on":user.account_status==="warned"?"ops-state warn":"ops-state off"}>{statusLabel[user.account_status] || "نشط"}</span>
            </div>
            {user.wallet && <small>محفظة المواطن: {new Intl.NumberFormat("ar-PS",{style:"currency",currency:user.wallet.currency || "ILS"}).format(user.wallet.balance)}</small>}
            {!!user.wallets?.length&&<div className="account-statement-links">{user.wallets.map(wallet=><WalletStatementButton key={wallet.id} walletId={wallet.id} userId={user.id} label={wallet.wallet_type==="citizen"?"كشف محفظة المواطن":wallet.wallet_type==="captain"?"كشف محفظة الكابتن":"كشف محفظة المتجر"}/>)}</div>}
          </div>
          <div className="account-controls">
            <select value={value.status} onChange={e=>setDrafts(old=>({...old,[user.id]:{...value,status:e.target.value}}))}>
              <option value="active">تفعيل الحساب</option>
              <option value="warned">تسجيل تحذير وإظهاره للحساب</option>
              <option value="suspended">إيقاف الحساب</option>
            </select>
            <input value={value.reason} onChange={e=>setDrafts(old=>({...old,[user.id]:{...value,reason:e.target.value}}))} placeholder="سبب الإجراء (إلزامي)" maxLength={500}/>
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={()=>save(user)}>{busy===user.id?"جارٍ الحفظ...":"حفظ الإجراء"}</button>
          </div>
        </article>;
      })}
      {!filtered.length && <p className="muted">لا توجد حسابات مطابقة لبحثك.</p>}
    </div>
  </section>;
}

export function AdminWalletReversalPanel({ users }: { users: ManagedUser[] }) {
  const router = useRouter();
  const [amounts,setAmounts] = useState<Record<string,string>>({});
  const [reasons,setReasons] = useState<Record<string,string>>({});
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [requestKeys,setRequestKeys] = useState<Record<string,string>>({});
  const [confirmUser,setConfirmUser] = useState("");
  const citizens = users.filter(u => u.roles.includes("citizen") && u.wallet);
  async function reverse(user:ManagedUser) {
    const amount=Number(amounts[user.id]);
    const reason=(reasons[user.id] || "").trim();
    if (!Number.isFinite(amount) || amount<=0) { setError("أدخل مبلغًا صحيحًا أكبر من صفر."); return; }
    if (!reason) { setError("سبب العملية العكسية إلزامي."); return; }
    const requestKey=requestKeys[user.id]||crypto.randomUUID();
    setRequestKeys(old=>({...old,[user.id]:requestKey}));
    setBusy(user.id); setError(""); setNotice("");
    try {
      const result = await invoke({action:"admin.reverse_citizen_wallet",wallet_id:user.wallet!.id,amount,reason,request_key:requestKey});
      setNotice("تمت العملية العكسية بنجاح، وتم تسجيل الطرفين في كشف الحساب وسجل التدقيق.");
      setAmounts(old=>({...old,[user.id]:""}));
      setReasons(old=>({...old,[user.id]:""}));
      setRequestKeys(old=>{const next={...old};delete next[user.id];return next;});
      setConfirmUser("");
      router.refresh();
      return result;
    } catch(e) {
      setError(e instanceof Error?e.message:"تعذر تنفيذ العملية العكسية.");
    } finally { setBusy(""); }
  }
  return <section className="panel-card">
    <div className="section-heading"><div><h3>العمليات العكسية لمحافظ المواطنين</h3><p>نقل مبلغ من محفظة المواطن إلى حساب مِرسال الرئيسي بقيدين متقابلين.</p></div><span className="count-chip">{citizens.length} محفظة</span></div>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {notice&&<p className="form-success" role="status">{notice}</p>}
    <div className="account-list">
      {citizens.map(user=><article className="account-row" key={user.id}>
        <div className="account-summary"><b>{user.full_name || "مواطن"}</b><small>{user.phone || user.id}</small><strong>{new Intl.NumberFormat("ar-PS",{style:"currency",currency:user.wallet!.currency || "ILS"}).format(user.wallet!.balance)}</strong><WalletStatementButton walletId={user.wallet!.id} userId={user.id} label="كشف حساب"/></div>
        <div className="account-controls">
          <input type="number" min="0.01" step="0.01" max={user.wallet!.balance} value={amounts[user.id]||""} onChange={e=>setAmounts(old=>({...old,[user.id]:e.target.value}))} placeholder="المبلغ"/>
          <input value={reasons[user.id]||""} onChange={e=>setReasons(old=>({...old,[user.id]:e.target.value}))} placeholder="سبب العملية العكسية" maxLength={500}/>
          <button type="button" className="btn btn-primary" disabled={!!busy||user.wallet!.balance<=0} onClick={()=>setConfirmUser(user.id)}>مراجعة العملية العكسية</button>
          {confirmUser===user.id&&<div className="reversal-confirm"><b>تأكيد الخصم المالي</b><p>سيتم خصم {new Intl.NumberFormat("ar-PS",{style:"currency",currency:user.wallet!.currency||"ILS"}).format(Number(amounts[user.id]||0))} من محفظة {user.full_name||"المواطن"} وإضافته إلى حساب مِرسال الرئيسي. لن يمكن التراجع عن القيد إلا بعملية عكسية جديدة.</p><div><button type="button" disabled={!!busy} onClick={()=>reverse(user)}>{busy===user.id?"جارٍ التنفيذ...":"تأكيد نهائي وتنفيذ"}</button><button type="button" disabled={!!busy} onClick={()=>setConfirmUser("")}>إلغاء</button></div></div>}
        </div>
      </article>)}
      {!citizens.length&&<p className="muted">لا توجد محافظ مواطنين متاحة للإدارة.</p>}
    </div>
    <p className="muted">لا يمكن سحب مبلغ يتجاوز الرصيد المتاح. العملية لا تحذف أي حركة سابقة ولا تعدّلها؛ بل تضيف حركة عكسية جديدة.</p>
  </section>;
}
