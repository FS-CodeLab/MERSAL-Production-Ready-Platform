"use client";
import {FormEvent,useState} from "react";
import Link from "next/link";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
import {normalizePalestinePhone} from "@/lib/phone";
type Category={id:string;name:string;slug:string};
type DocRecord={document_type:string;storage_path:string;original_file_name:string;mime_type:string;file_size_bytes:number};
export function ProfessionalApplicationForm({categories}:{categories:Category[]}){
 const [type,setType]=useState<"captain"|"business">("business");
 const [name,setName]=useState("");const [phone,setPhone]=useState("");const [password,setPassword]=useState("");const [confirmPassword,setConfirmPassword]=useState("");
 const [city,setCity]=useState("");const [zone,setZone]=useState("");const [address,setAddress]=useState("");
 const [businessName,setBusinessName]=useState("");const [businessType,setBusinessType]=useState(categories[0]?.slug||"");
 const [vehicle,setVehicle]=useState("");const [vehiclePlate,setVehiclePlate]=useState("");const [licenseInfo,setLicenseInfo]=useState("");
 const [contactPhone,setContactPhone]=useState("");const [contactEmail,setContactEmail]=useState("");const [hours,setHours]=useState("");const [deliveryAreas,setDeliveryAreas]=useState("");
 const [files,setFiles]=useState<File[]>([]);const [logoFile,setLogoFile]=useState<File|null>(null);
 const [terms,setTerms]=useState(false);const [needsOtp,setNeedsOtp]=useState(false);const [otp,setOtp]=useState("");
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [success,setSuccess]=useState("");
 const cleanPhone=normalizePalestinePhone(phone);
 function validatePhone(){
  const digits=phone.replace(/\\D/g,"");
  const local=digits.startsWith("970")||digits.startsWith("972")?digits.slice(3):digits;
  if(!/^0?(59|56)\\d{7}$/.test(local))throw new Error("أدخل رقم جوال فلسطيني صحيح يبدأ بـ 059 أو 056.");
 }
 async function completeApplication(userId:string){
  const supabase=createSupabaseBrowserClient();
  const allFiles=[...files,...(type==="business"&&logoFile?[logoFile]:[])];
  if(!files.length)throw new Error(type==="captain"?"ارفع صورة الهوية أو رخصة القيادة على الأقل.":"ارفع وثيقة تجارية أو مستندًا داعمًا واحدًا على الأقل.");
  if(type==="business"&&!logoFile)throw new Error("ارفع شعار المنشأة لإكمال التسجيل.");
  const uploaded:DocRecord[]=[];
  let logoPath:string|null=null;
  for(const file of allFiles){
   if(file.size>10*1024*1024)throw new Error("الحد الأعلى لكل ملف 10 ميجابايت.");
   if(!["application/pdf","image/jpeg","image/png"].includes(file.type))throw new Error("الملفات المقبولة PDF أو JPG أو PNG.");
   const storagePath=userId+"/application/"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
   const upload=await supabase.storage.from("professional-documents").upload(storagePath,file,{contentType:file.type,upsert:false});
   if(upload.error)throw new Error("تعذر رفع "+file.name+": "+upload.error.message);
   const documentType=type==="captain"?"captain_application":"business_application";
   const record={user_id:userId,document_type:documentType,storage_path:storagePath,original_file_name:file.name,mime_type:file.type,file_size_bytes:file.size,status:"pending"};
   const saved=await supabase.from("user_documents").insert(record);
   if(saved.error)throw new Error("تم رفع الملف لكن تعذر تسجيله للمراجعة: "+saved.error.message);
   uploaded.push({document_type:documentType,storage_path:storagePath,original_file_name:file.name,mime_type:file.type,file_size_bytes:file.size});
   if(type==="business"&&logoFile===file)logoPath=storagePath;
  }
  const businessData=type==="business"
   ?{contact_phone:contactPhone.trim(),contact_email:contactEmail.trim(),opening_hours:hours.trim(),delivery_areas:deliveryAreas.trim(),license_information:licenseInfo.trim(),logo_path:logoPath}
   :{vehicle_plate:vehiclePlate.trim(),driving_license_information:licenseInfo.trim()};
  const {data,error}=await supabase.functions.invoke("mersal-api",{body:{action:"professional.submit_application",application_type:type,payload:{
   full_name:name.trim(),phone:cleanPhone,city:city.trim(),work_zone:zone.trim(),address:address.trim(),
   business_name:type==="business"?businessName.trim():null,business_type:type==="business"?businessType:null,
   vehicle_type:type==="captain"?vehicle:null,documents:uploaded,business_data:businessData
  }}});
  if(error)throw new Error(error.message);
  if(data?.error)throw new Error(String(data.error));
  setSuccess("تم استلام طلب انضمامك بنجاح. رقم الطلب: "+String(data?.data?.application_id||"—")+". الحالة: قيد المراجعة. لن تعمل بوابة الكابتن أو المنشأة قبل اعتماد الإدارة.");
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setSuccess("");
  try{
   validatePhone();
   if(password.length<8)throw new Error("كلمة المرور يجب ألا تقل عن 8 أحرف.");
   if(password!==confirmPassword)throw new Error("كلمتا المرور غير متطابقتين.");
   if(!terms)throw new Error("يجب الموافقة على اتفاقية مِرسال قبل المتابعة.");
   if(type==="captain"&&name.trim().split(/\\s+/).length<4)throw new Error("أدخل الاسم الرباعي للكابتن.");\n   if(type==="business"&&name.trim().split(/\\s+/).length<2)throw new Error("أدخل اسم صاحب المنشأة كاملًا.");
   if(!city.trim()||!address.trim())throw new Error("المحافظة/المدينة والعنوان التفصيلي مطلوبان.");
   if(type==="captain"&&!vehicle)throw new Error("حدد وسيلة التوصيل.");
   if(type==="business"&&(!businessName.trim()||!businessType))throw new Error("اسم المنشأة ونوع النشاط مطلوبان.");
   const supabase=createSupabaseBrowserClient();
   const {data:{user:currentUser}}=await supabase.auth.getUser();
   if(currentUser){
    if(currentUser.phone&&currentUser.phone!==cleanPhone)throw new Error("أنت مسجل الدخول برقم جوال مختلف. سجّل الخروج ثم أعد تقديم الطلب بالرقم المطلوب.");
    await completeApplication(currentUser.id);
   }else{
    const {data,error}=await supabase.auth.signUp({phone:cleanPhone,password,options:{data:{full_name:name.trim(),phone:cleanPhone}}});
    if(error)throw error;
    if(data.session&&data.user){await completeApplication(data.user.id);}
    else{setNeedsOtp(true);setSuccess("تم إنشاء طلب التحقق. أدخل رمز SMS المرسل إلى رقمك لإكمال التسجيل وإرسال طلب الانضمام.");}
   }
  }catch(e){
   const message=e instanceof Error?e.message:"تعذر إرسال طلب الانضمام.";
   setError(/phone signups are disabled|phone provider is disabled/i.test(message)
    ?"تسجيل الحسابات برقم الجوال غير مفعّل في إعدادات مِرسال. يجب تفعيل Phone Signups في Supabase وإعداد مزوّد SMS قبل إنشاء الحساب والتحقق."
    :message);
  }
  finally{setBusy(false);}
 }
 async function verifyPhone(){
  setBusy(true);setError("");setSuccess("");
  try{
   const supabase=createSupabaseBrowserClient();
   const {data,error}=await supabase.auth.verifyOtp({phone:cleanPhone,token:otp.trim(),type:"sms"});
   if(error)throw error;
   if(!data.user)throw new Error("لم يتم تأكيد رقم الهاتف. حاول مرة أخرى.");
   await completeApplication(data.user.id);
   setNeedsOtp(false);
  }catch(e){setError(e instanceof Error?e.message:"تعذر التحقق من رقم الجوال.");}
  finally{setBusy(false);}
 }
 return <form className="application-form" onSubmit={submit}>
  <div className="application-intro"><span className="eyebrow">انضم إلى شبكة مِرسال</span><h2>إنشاء حساب كابتن أو منشأة</h2><p>أنشئ حسابك برقم الجوال وكلمة المرور، ثم أرسل بيانات الانضمام. يبقى الحساب المهني قيد المراجعة ولا تُفعّل صلاحيات التشغيل إلا بعد موافقة الإدارة.</p></div>\n  <div className="registration-steps"><b>خطوات التسجيل</b>{type==="captain"?<ol><li>فتح بوابة الكابتن والضغط على «انضم إلى فريق مِرسال».</li><li>إدخال الاسم الرباعي ورقم الجوال.</li><li>إنشاء كلمة المرور وتأكيدها.</li><li>تحديد وسيلة التوصيل.</li><li>تحديد المحافظة والمدينة والمنطقة.</li><li>إدخال بيانات المركبة ورقم اللوحة عند الحاجة.</li><li>رفع صورة الهوية والمستندات المطلوبة.</li><li>رفع رخصة القيادة عند الحاجة.</li><li>إدخال العنوان التفصيلي وبيانات التواصل.</li><li>الموافقة على اتفاقية الكابتن.</li><li>التحقق من رقم الهاتف.</li><li>إرسال طلب الانضمام وانتظار مراجعة الإدارة.</li></ol>:<ol><li>فتح بوابة المنشآت والضغط على «سجّل منشأتك في مِرسال».</li><li>إدخال اسم صاحب المنشأة ورقم الجوال.</li><li>إنشاء كلمة المرور وتأكيدها.</li><li>إدخال الاسم التجاري للمنشأة.</li><li>اختيار نوع النشاط التجاري.</li><li>تحديد المحافظة والمدينة والمنطقة.</li><li>إدخال العنوان التفصيلي.</li><li>إدخال رقم التواصل الخاص بالمنشأة.</li><li>رفع صورة الشعار.</li><li>رفع الوثائق التجارية المطلوبة.</li><li>إدخال ساعات العمل ومناطق التوصيل.</li><li>الموافقة على اتفاقية المنشأة.</li><li>التحقق من رقم الهاتف.</li><li>إرسال طلب التسجيل وانتظار اعتماد الإدارة.</li></ol>}</div>
  <div className="application-type-switch"><button type="button" className={type==="business"?"selected":""} onClick={()=>setType("business")} disabled={busy||needsOtp}>منشأة تجارية</button><button type="button" className={type==="captain"?"selected":""} onClick={()=>setType("captain")} disabled={busy||needsOtp}>كابتن توصيل</button></div>
  <div className="application-section-title">1. بيانات الحساب وتسجيل الدخول</div>
  <div className="application-grid">
   <label>الاسم الرباعي *<input required minLength={4} maxLength={120} value={name} onChange={e=>setName(e.target.value)} disabled={needsOtp}/></label>
   <label>رقم الجوال 059 أو 056 *<input required inputMode="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="059XXXXXXX أو 056XXXXXXX" disabled={needsOtp}/></label>
   <label>كلمة المرور *<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={needsOtp}/></label>
   <label>تأكيد كلمة المرور *<input required type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} disabled={needsOtp}/></label>
  </div>
  <div className="application-section-title">2. العنوان ومعلومات التواصل</div>
  <div className="application-grid">
   <label>المحافظة / المدينة *<input required value={city} onChange={e=>setCity(e.target.value)} placeholder="مثال: غزة" disabled={needsOtp}/></label>
   <label>المنطقة أو الحي *<input required value={zone} onChange={e=>setZone(e.target.value)} placeholder="مثال: الرمال / الشجاعية" disabled={needsOtp}/></label>
   <label className="span-all">العنوان التفصيلي *<input required minLength={5} value={address} onChange={e=>setAddress(e.target.value)} placeholder="اسم الشارع، أقرب معلم، رقم المبنى أو تفاصيل الوصول" disabled={needsOtp}/></label>
  </div>
  {type==="captain"?<>
   <div className="application-section-title">3. بيانات الكابتن ووسيلة التوصيل</div>
   <div className="application-grid">
    <label>وسيلة التوصيل *<select required value={vehicle} onChange={e=>setVehicle(e.target.value)} disabled={needsOtp}><option value="">اختر الوسيلة</option><option>دراجة نارية</option><option>سيارة</option><option>وسيلة أخرى</option></select></label>
    <label>رقم لوحة المركبة<input value={vehiclePlate} onChange={e=>setVehiclePlate(e.target.value)} placeholder="عند توفرها" disabled={needsOtp}/></label>
    <label className="span-all">بيانات رخصة القيادة أو المركبة<textarea rows={2} value={licenseInfo} onChange={e=>setLicenseInfo(e.target.value)} placeholder="رقم الرخصة أو أي بيانات مطلوبة عند الحاجة" disabled={needsOtp}/></label>
   </div>
  </>:<>
   <div className="application-section-title">3. بيانات المنشأة التجارية</div>
   <div className="application-grid">
    <label>الاسم التجاري للمنشأة *<input required value={businessName} onChange={e=>setBusinessName(e.target.value)} disabled={needsOtp}/></label>
    <label>نوع النشاط *<select required value={businessType} onChange={e=>setBusinessType(e.target.value)} disabled={needsOtp}><option value="">اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
    <label>رقم التواصل الخاص بالمنشأة *<input required inputMode="tel" value={contactPhone} onChange={e=>setContactPhone(e.target.value)} disabled={needsOtp}/></label>
    <label>بريد التواصل (اختياري)<input type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} disabled={needsOtp}/></label>
    <label className="span-all">ساعات العمل<textarea rows={2} value={hours} onChange={e=>setHours(e.target.value)} placeholder="مثال: يوميًا من 9 صباحًا حتى 10 مساءً" disabled={needsOtp}/></label>
    <label className="span-all">مناطق التوصيل<textarea rows={2} value={deliveryAreas} onChange={e=>setDeliveryAreas(e.target.value)} placeholder="المناطق التي تغطيها المنشأة" disabled={needsOtp}/></label>
    <label className="span-all">معلومات الوثائق التجارية<textarea rows={2} value={licenseInfo} onChange={e=>setLicenseInfo(e.target.value)} placeholder="رقم الترخيص أو بيانات السجل التجاري إن وجدت" disabled={needsOtp}/></label>
    <label className="span-all">شعار المنشأة *<input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" required={!logoFile} onChange={e=>setLogoFile(e.target.files?.[0]||null)} disabled={needsOtp}/></label>
   </div>
  </>}
  <div className="application-section-title">4. الهوية والوثائق المطلوبة</div>
  <label className="span-all">ارفع الهوية والمستندات الداعمة *<input type="file" multiple required={!files.length} accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e=>setFiles(Array.from(e.target.files||[]))} disabled={needsOtp}/><small className="muted">PDF أو JPG أو PNG، بحد أقصى 10 ميجابايت لكل ملف. للكابتن: الهوية ورخصة القيادة عند الحاجة. للمنشأة: الوثائق التجارية المطلوبة.</small></label>
  <label className="application-terms"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)} disabled={needsOtp}/> أوافق على اتفاقية الانضمام وشروط استخدام مِرسال، وأقر بصحة البيانات والوثائق المقدمة.</label>
  {needsOtp&&<div className="application-otp-step"><b>5. التحقق من رقم الهاتف</b><p>أدخل رمز التحقق الذي وصلك برسالة SMS إلى {cleanPhone}.</p><label>رمز التحقق<input value={otp} onChange={e=>setOtp(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={8} required/></label><button type="button" className="btn btn-primary" disabled={busy||otp.trim().length<4} onClick={()=>void verifyPhone()}>{busy?"جارٍ التحقق... وإرسال الطلب":"تأكيد الهاتف وإرسال الطلب"}</button></div>}
  {error&&<p className="form-error" role="alert">{error}</p>}
  {success&&<div className="application-success" role="status"><b>{needsOtp?"بانتظار التحقق":"تم استلام طلب الانضمام بنجاح"}</b><p>{success}</p>{!needsOtp&&<Link href="/customer/applications">متابعة حالة طلب الانضمام</Link>}</div>}
  {!needsOtp&&!success&&<button className="btn btn-primary" disabled={busy}>{busy?"جارٍ إنشاء الحساب وإرسال الطلب...":"إنشاء الحساب وإرسال طلب الانضمام"}</button>}
  <p className="muted">لن تظهر الطلبات أو الأرباح أو المحفظة المهنية قبل موافقة الإدارة. لا نطلب بريدًا إلكترونيًا لتسجيل الدخول؛ رقم الجوال وكلمة المرور هما بيانات الدخول.</p>
  <p className="muted">لديك حساب مسبقًا؟ <Link href="/portal/login">سجّل الدخول أولًا</Link>.</p>
 </form>;
}
