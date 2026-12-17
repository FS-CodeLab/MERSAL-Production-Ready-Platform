-- Normalize Palestinian phone identities and protect wallet transfers from phone-format mismatches.
CREATE OR REPLACE FUNCTION public.mersal_normalize_phone(p_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  WITH cleaned AS (
    SELECT regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') AS digits
  )
  SELECT CASE
    WHEN digits = '' THEN NULL
    WHEN left(digits, 3) IN ('970', '972') THEN '+970' || substr(digits, 4)
    WHEN left(digits, 1) = '0' THEN '+970' || substr(digits, 2)
    ELSE '+' || digits
  END
  FROM cleaned;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_normalized_uidx
ON public.profiles (public.mersal_normalize_phone(phone))
WHERE phone IS NOT NULL AND btrim(phone) <> '';

CREATE OR REPLACE FUNCTION public.transfer_wallet_by_phone_confirmed(
  p_recipient_phone text,
  p_amount numeric,
  p_note text,
  p_expected_recipient_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recipient uuid;
  v_stored_phone text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يلزم تسجيل الدخول';
  END IF;
  IF p_expected_recipient_id IS NULL THEN
    RAISE EXCEPTION 'يجب تأكيد اسم المستلم قبل التحويل';
  END IF;
  SELECT id, phone INTO v_recipient, v_stored_phone
  FROM public.profiles
  WHERE public.mersal_normalize_phone(phone) = public.mersal_normalize_phone(p_recipient_phone)
    AND id <> auth.uid()
  FOR UPDATE;
  IF NOT FOUND OR v_recipient <> p_expected_recipient_id THEN
    RAISE EXCEPTION 'بيانات المستلم تغيرت. أعد التحقق من الاسم الكامل.';
  END IF;
  RETURN public.transfer_wallet_by_phone(v_stored_phone, p_amount, p_note);
END;
$$;

REVOKE ALL ON FUNCTION public.mersal_normalize_phone(text) FROM PUBLIC, anon, authenticated;
