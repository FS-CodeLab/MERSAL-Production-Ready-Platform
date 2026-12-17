import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function callMersalApi<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("انتهت الجلسة. سجّل الدخول مجددًا.");
  const { data, error } = await supabase.functions.invoke("mersal-api", { body: payload });
  if (error) throw new Error(error.message || "تعذر الاتصال بخدمات مِرسال.");
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}
