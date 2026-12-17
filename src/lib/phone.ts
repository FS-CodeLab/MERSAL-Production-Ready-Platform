export function normalizePalestinePhone(value:string):string {
  const raw=value.trim();
  let digits=raw.replace(/[^0-9+]/g,"");
  if(digits.startsWith("00"))digits="+"+digits.slice(2);
  if(digits.startsWith("+"))return "+"+digits.slice(1).replace(/\D/g,"");
  digits=digits.replace(/\D/g,"");
  if(digits.startsWith("970")||digits.startsWith("972"))return "+"+digits;
  if(digits.startsWith("0"))return "+970"+digits.slice(1);
  return "+970"+digits;
}
