-- Phase 8 worker safety: never automatically resend an ambiguous in-flight Meta request.
CREATE OR REPLACE FUNCTION public.claim_notification_outbox(p_limit integer DEFAULT 10)
RETURNS SETOF public.notification_outbox
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  UPDATE public.notification_outbox SET state='failed',
    last_error='Worker lease expired. Check Meta delivery status before retrying to avoid a duplicate message.',
    processing_started_at=NULL,updated_at=now()
  WHERE state='processing' AND processing_started_at<now()-interval '10 minutes';
  UPDATE public.notification_outbox outbox SET state='suppressed',
    last_error='Customer opted out or consent was revoked.',updated_at=now()
  WHERE outbox.state IN ('pending','retrying') AND NOT EXISTS (
    SELECT 1 FROM public.whatsapp_consents consent
    JOIN public.whatsapp_contact_preferences pref ON pref.phone_e164=consent.phone_e164
    WHERE consent.order_id=outbox.order_id AND consent.phone_e164=outbox.recipient_e164
      AND consent.revoked_at IS NULL AND pref.opted_in=true
  );
  UPDATE public.notification_outbox outbox SET state='blocked',
    last_error='Template is no longer approved or enabled.',updated_at=now()
  WHERE outbox.state IN ('pending','retrying') AND NOT EXISTS (
    SELECT 1 FROM public.notification_templates t WHERE t.id=outbox.template_id
      AND t.is_enabled=true AND t.provider_status='APPROVED' AND t.category='UTILITY'
  );
  RETURN QUERY
  WITH candidates AS (
    SELECT outbox.id FROM public.notification_outbox outbox
    WHERE outbox.state IN ('pending','retrying') AND outbox.next_attempt_at<=now()
      AND EXISTS (
        SELECT 1 FROM public.whatsapp_consents consent
        JOIN public.whatsapp_contact_preferences pref ON pref.phone_e164=consent.phone_e164
        WHERE consent.order_id=outbox.order_id AND consent.phone_e164=outbox.recipient_e164
          AND consent.revoked_at IS NULL AND pref.opted_in=true
      )
      AND EXISTS (
        SELECT 1 FROM public.notification_templates t WHERE t.id=outbox.template_id
          AND t.is_enabled=true AND t.provider_status='APPROVED' AND t.category='UTILITY'
      )
    ORDER BY outbox.created_at FOR UPDATE SKIP LOCKED
    LIMIT greatest(1,least(coalesce(p_limit,10),50))
  )
  UPDATE public.notification_outbox outbox SET state='processing',
    attempt_count=outbox.attempt_count+1,processing_started_at=now(),
    last_error=NULL,updated_at=now()
  FROM candidates WHERE outbox.id=candidates.id RETURNING outbox.*;
END;
$function$;
REVOKE ALL ON FUNCTION public.claim_notification_outbox(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notification_outbox(integer) TO service_role;
