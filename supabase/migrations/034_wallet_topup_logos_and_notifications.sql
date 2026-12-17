-- Mersal manual wallet top-up: payment logos, private receipt review and realtime notifications.
ALTER TABLE public.payment_methods
  ADD COLUMN IF NOT EXISTS logo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('payment-method-logos','payment-method-logos',true,2097152,ARRAY['image/png','image/jpeg','image/webp','image/svg+xml'])
ON CONFLICT (id) DO UPDATE SET public=true, file_size_limit=2097152,
  allowed_mime_types=ARRAY['image/png','image/jpeg','image/webp','image/svg+xml'];

DROP POLICY IF EXISTS payment_method_logos_public_read ON storage.objects;
CREATE POLICY payment_method_logos_public_read ON storage.objects
FOR SELECT TO public USING (bucket_id='payment-method-logos');

DROP POLICY IF EXISTS payment_method_logos_admin_insert ON storage.objects;
CREATE POLICY payment_method_logos_admin_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id='payment-method-logos' AND (public.is_admin() OR public.has_employee_permission('payments.manage')));

DROP POLICY IF EXISTS payment_method_logos_admin_update ON storage.objects;
CREATE POLICY payment_method_logos_admin_update ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id='payment-method-logos' AND (public.is_admin() OR public.has_employee_permission('payments.manage')))
WITH CHECK (bucket_id='payment-method-logos' AND (public.is_admin() OR public.has_employee_permission('payments.manage')));

DROP POLICY IF EXISTS payment_method_logos_admin_delete ON storage.objects;
CREATE POLICY payment_method_logos_admin_delete ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id='payment-method-logos' AND (public.is_admin() OR public.has_employee_permission('payments.manage')));

DROP POLICY IF EXISTS topup_receipts_read_own ON storage.objects;
CREATE POLICY topup_receipts_read_own ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id='topup-receipts'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_admin()
    OR public.has_employee_permission('finance.approve')
  )
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname='supabase_realtime'
         AND schemaname='public'
         AND tablename='user_notifications'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
  END IF;
END $$;
