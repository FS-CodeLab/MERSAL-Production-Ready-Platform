(() => {
  const $ = id => document.getElementById(id);
  let modal=null,stream=null,raf=0;
  const digitMap=s=>String(s||"").replace(/[٠-٩۰-۹]/g,c=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(c)%10));
  const setStatus=(el,text,error=false)=>{if(!el)return;el.textContent=text;el.style.color=error?"#d97757":"";};
  function ensureModal(){
    if(modal)return modal;
    modal=document.createElement("div");modal.id="mersalQrModal";
    modal.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(3,12,25,.92);display:none;align-items:center;justify-content:center;padding:18px";
    modal.innerHTML='<div style="width:min(520px,100%);background:#10243d;color:#fff;border:1px solid #bfa66a;border-radius:18px;padding:16px"><div style="display:flex;justify-content:space-between;align-items:center"><b>مسح رمز QR للإيصال</b><button type="button" id="mersalQrClose">إغلاق</button></div><video id="mersalQrVideo" autoplay playsinline muted style="width:100%;max-height:60vh;background:#000;border-radius:12px;margin-top:12px"></video><p id="mersalQrStatus" class="muted">وجّه الكاميرا نحو رمز QR.</p></div>';
    document.body.appendChild(modal);$("mersalQrClose").onclick=stopCamera;return modal;
  }
  async function stopCamera(){
    if(raf)cancelAnimationFrame(raf);raf=0;
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
    if(modal){const v=$("mersalQrVideo");if(v)v.srcObject=null;modal.style.display="none";}
  }
  async function scanCamera(input,status){
    if(!("BarcodeDetector" in window)){setStatus(status,"المتصفح لا يدعم مسح QR بالكاميرا. استخدم استخراج النص من الصورة أو الإدخال اليدوي.",true);return;}
    try{
      ensureModal();modal.style.display="flex";
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      const video=$("mersalQrVideo");video.srcObject=stream;await video.play();
      const detector=new BarcodeDetector({formats:["qr_code"]});
      setStatus($("mersalQrStatus"),"جارٍ البحث عن رمز QR...");
      const loop=async()=>{
        if(!stream)return;
        try{
          const codes=await detector.detect(video);
          if(codes?.length&&codes[0].rawValue){
            const raw=codes[0].rawValue.trim();
            const match=raw.match(/[A-Za-z0-9٠-٩۰-۹][A-Za-z0-9٠-٩۰-۹._/-]{3,}/);
            input.value=digitMap(match?match[0]:raw);input.dispatchEvent(new Event("input",{bubbles:true}));
            Mersal.v4.recordReceiptAttempt("qr",input.value).catch(()=>{});
            setStatus(status,"تمت قراءة الرمز. راجع الرقم قبل الإرسال.");await stopCamera();return;
          }
        }catch(_){}
        raf=requestAnimationFrame(loop);
      };loop();
    }catch(e){await stopCamera();setStatus(status,"تعذر فتح الكاميرا: "+e.message,true);}
  }
  async function loadTesseract(){
    if(window.Tesseract)return;
    await new Promise((resolve,reject)=>{
      const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.onload=resolve;s.onerror=()=>reject(new Error("تعذر تحميل مكتبة قراءة النص"));document.head.appendChild(s);
    });
  }
  async function runOCR(input,fileInput,status){
    const file=fileInput?.files?.[0];if(!file){setStatus(status,"ارفع صورة الإيصال أولاً.",true);return;}
    if(!file.type.startsWith("image/")){setStatus(status,"استخراج النص متاح للصور فقط؛ يمكنك إدخال الرقم يدوياً لملفات PDF.",true);return;}
    try{
      setStatus(status,"جارٍ قراءة الإيصال محلياً... قد يستغرق ذلك بعض الوقت.");
      await loadTesseract();
      const result=await window.Tesseract.recognize(file,"eng");
      const text=digitMap(result?.data?.text||"");
      const candidates=(text.match(/[A-Za-z0-9][A-Za-z0-9._/-]{3,}/g)||[]).sort((a,b)=>b.length-a.length);
      if(!candidates.length)throw new Error("لم يتم العثور على رقم واضح؛ أدخله يدوياً");
      input.value=candidates[0].replace(/[^A-Za-z0-9]/g,"");input.dispatchEvent(new Event("input",{bubbles:true}));
      Mersal.v4.recordReceiptAttempt("ocr",input.value).catch(()=>{});
      setStatus(status,"تم اقتراح رقم من الصورة. راجعه مع الإيصال قبل الإرسال؛ OCR لا يثبت الدفع.");
    }catch(e){setStatus(status,e.message||"تعذر استخراج الرقم.",true);}
  }
  function attach(inputId,fileId,statusId){
    const input=$(inputId),file=$(fileId),status=$(statusId);if(!input||input.dataset.receiptTools==="1")return;
    input.dataset.receiptTools="1";
    const wrap=document.createElement("div");wrap.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0";
    const qr=document.createElement("button");qr.type="button";qr.className="secondary";qr.textContent="مسح QR بالكاميرا";
    const ocr=document.createElement("button");ocr.type="button";ocr.className="secondary";ocr.textContent="استخراج الرقم من الصورة";
    wrap.append(qr,ocr);input.insertAdjacentElement("afterend",wrap);
    qr.addEventListener("click",()=>scanCamera(input,status));
    ocr.addEventListener("click",()=>runOCR(input,file,status));
    input.addEventListener("blur",async()=>{
      const ref=input.value.trim();if(ref.length<4){setStatus(status,"");return;}
      try{const available=await Mersal.v4.checkReceiptReference(ref);Mersal.v4.recordReceiptAttempt("manual",ref).catch(()=>{});setStatus(status,available?"الرقم المرجعي متاح مبدئياً؛ سيُعاد التحقق عند الإرسال.":"هذا الرقم المرجعي مستخدم مسبقاً.",!available);}
      catch(e){setStatus(status,e.message,true);}
    });
  }
  function scan(){
    attach("topupReference","topupReceipt","topupReferenceStatus");
    attach("walletTopupReference","walletTopupReceipt","walletTopupReferenceStatus");
  }
  const observer=new MutationObserver(scan);
  window.addEventListener("DOMContentLoaded",()=>{scan();observer.observe(document.body,{childList:true,subtree:true});});
  window.addEventListener("beforeunload",stopCamera);
})();