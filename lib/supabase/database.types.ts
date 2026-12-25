export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_user_id: string
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_user_id?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      order_status_events: {
        Row: {
          created_at: string
          event_at: string
          event_description: string
          event_type: string
          from_status: string | null
          id: string
          order_id: string
          to_status: string
        }
        Insert: {
          created_at?: string
          event_at?: string
          event_description?: string
          event_type: string
          from_status?: string | null
          id?: string
          order_id: string
          to_status: string
        }
        Update: {
          created_at?: string
          event_at?: string
          event_description?: string
          event_type?: string
          from_status?: string | null
          id?: string
          order_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      cashfree_gateway_events: {
        Row: {
          amount_paise: number | null
          cashfree_order_id: string | null
          cashfree_payment_id: string | null
          currency: string | null
          event_key: string
          event_type: string
          id: string
          payload_sha256: string | null
          payment_status: string | null
          processed_at: string | null
          processing_result: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paise?: number | null
          cashfree_order_id?: string | null
          cashfree_payment_id?: string | null
          currency?: string | null
          event_key: string
          event_type: string
          id?: string
          payload_sha256?: string | null
          payment_status?: string | null
          processed_at?: string | null
          processing_result?: string
          received_at?: string
        }
        Update: {
          amount_paise?: number | null
          cashfree_order_id?: string | null
          cashfree_payment_id?: string | null
          currency?: string | null
          event_key?: string
          event_type?: string
          id?: string
          payload_sha256?: string | null
          payment_status?: string | null
          processed_at?: string | null
          processing_result?: string
          received_at?: string
        }
        Relationships: []
      }
      checkout_rate_limits: {
        Row: {
          rate_key_hash: string
          request_count: number
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          rate_key_hash: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          rate_key_hash?: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      checkout_requests: {
        Row: {
          created_at: string
          id: string
          idempotency_key: string
          order_id: string | null
          request_fingerprint: string
          request_state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idempotency_key: string
          order_id?: string | null
          request_fingerprint: string
          request_state?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          idempotency_key?: string
          order_id?: string | null
          request_fingerprint?: string
          request_state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      customisation_rate_limits: {
        Row: {
          request_count: number
          source_ip_hash: string
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          request_count?: number
          source_ip_hash: string
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          request_count?: number
          source_ip_hash?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      customisation_requests: {
        Row: {
          admin_notes: string | null
          brief: string
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          design_direction: string
          estimated_lead_days: number | null
          id: string
          privacy_consent: boolean
          privacy_notice_version: string
          quoted_price_paise: number | null
          reference_file_path: string | null
          request_code: string
          request_type: string
          source_ip_hash: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          brief: string
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone?: string | null
          design_direction: string
          estimated_lead_days?: number | null
          id?: string
          privacy_consent: boolean
          privacy_notice_version: string
          quoted_price_paise?: number | null
          reference_file_path?: string | null
          request_code: string
          request_type: string
          source_ip_hash: string
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          brief?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string | null
          design_direction?: string
          estimated_lead_days?: number | null
          id?: string
          privacy_consent?: boolean
          privacy_notice_version?: string
          quoted_price_paise?: number | null
          reference_file_path?: string | null
          request_code?: string
          request_type?: string
          source_ip_hash?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          actor_user_id: string | null
          created_at: string
          id: string
          quantity_after: number
          quantity_before: number
          quantity_delta: number
          reason: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          quantity_after: number
          quantity_before: number
          quantity_delta: number
          reason: string
          variant_id: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          quantity_after?: number
          quantity_before?: number
          quantity_delta?: number
          reason?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_reservations: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          order_id: string
          quantity: number
          released_at: string | null
          reservation_status: string
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          order_id: string
          quantity: number
          released_at?: string | null
          reservation_status?: string
          updated_at?: string
          variant_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string
          quantity?: number
          released_at?: string | null
          reservation_status?: string
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_reservations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_documents: {
        Row: {
          buyer_snapshot: NonNullable<Json>
          created_at: string
          document_type: string
          generated_at: string | null
          generation_error: string | null
          id: string
          invoice_number: string
          issued_at: string
          items_snapshot: NonNullable<Json>
          order_id: string
          pdf_sha256: string | null
          pdf_storage_path: string | null
          seller_snapshot: NonNullable<Json>
          status: string
          totals_snapshot: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_snapshot: NonNullable<Json>
          created_at?: string
          document_type: string
          generated_at?: string | null
          generation_error?: string | null
          id?: string
          invoice_number: string
          issued_at: string
          items_snapshot: NonNullable<Json>
          order_id: string
          pdf_sha256?: string | null
          pdf_storage_path?: string | null
          seller_snapshot: NonNullable<Json>
          status?: string
          totals_snapshot: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          buyer_snapshot?: NonNullable<Json>
          created_at?: string
          document_type?: string
          generated_at?: string | null
          generation_error?: string | null
          id?: string
          invoice_number?: string
          issued_at?: string
          items_snapshot?: NonNullable<Json>
          order_id?: string
          pdf_sha256?: string | null
          pdf_storage_path?: string | null
          seller_snapshot?: NonNullable<Json>
          status?: string
          totals_snapshot?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_documents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_settings: {
        Row: {
          auto_issue_enabled: boolean
          created_at: string
          document_type: string
          e_invoice_required: boolean
          e_invoice_status: string
          gst_invoice_prefix: string
          gst_registration_type: string
          invoice_prefix: string
          reverse_charge_applicable: boolean | null
          seller_address: string
          seller_email: string | null
          seller_gstin: string | null
          seller_gstin_portal_verified: boolean
          seller_legal_name: string
          seller_phone: string | null
          seller_state_code: string | null
          seller_trade_name: string
          shipping_cess_rate: number
          shipping_gst_rate: number | null
          shipping_hsn_code: string | null
          shipping_price_tax_mode: string
          shipping_tax_treatment: string
          singleton_key: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_issue_enabled?: boolean
          created_at?: string
          document_type?: string
          e_invoice_required?: boolean
          e_invoice_status?: string
          gst_invoice_prefix?: string
          gst_registration_type?: string
          invoice_prefix?: string
          reverse_charge_applicable?: boolean | null
          seller_address?: string
          seller_email?: string | null
          seller_gstin?: string | null
          seller_gstin_portal_verified?: boolean
          seller_legal_name?: string
          seller_phone?: string | null
          seller_state_code?: string | null
          seller_trade_name?: string
          shipping_cess_rate?: number
          shipping_gst_rate?: number | null
          shipping_hsn_code?: string | null
          shipping_price_tax_mode?: string
          shipping_tax_treatment?: string
          singleton_key?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_issue_enabled?: boolean
          created_at?: string
          document_type?: string
          e_invoice_required?: boolean
          e_invoice_status?: string
          gst_invoice_prefix?: string
          gst_registration_type?: string
          invoice_prefix?: string
          reverse_charge_applicable?: boolean | null
          seller_address?: string
          seller_email?: string | null
          seller_gstin?: string | null
          seller_gstin_portal_verified?: boolean
          seller_legal_name?: string
          seller_phone?: string | null
          seller_state_code?: string | null
          seller_trade_name?: string
          shipping_cess_rate?: number
          shipping_gst_rate?: number | null
          shipping_hsn_code?: string | null
          shipping_price_tax_mode?: string
          shipping_tax_treatment?: string
          singleton_key?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notification_outbox: {
        Row: {
          attempt_count: number
          body_variables: NonNullable<Json>
          created_at: string
          dedupe_key: string
          event_type: string
          id: string
          last_error: string | null
          next_attempt_at: string
          order_id: string
          processing_started_at: string | null
          provider_message_id: string | null
          recipient_e164: string
          shipment_id: string | null
          state: string
          template_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          body_variables?: NonNullable<Json>
          created_at?: string
          dedupe_key: string
          event_type: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          order_id: string
          processing_started_at?: string | null
          provider_message_id?: string | null
          recipient_e164: string
          shipment_id?: string | null
          state?: string
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          body_variables?: NonNullable<Json>
          created_at?: string
          dedupe_key?: string
          event_type?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          order_id?: string
          processing_started_at?: string | null
          provider_message_id?: string | null
          recipient_e164?: string
          shipment_id?: string | null
          state?: string
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_outbox_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_outbox_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "notification_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_provider_events: {
        Row: {
          created_at: string
          error_code: string | null
          error_message: string | null
          event_at: string
          event_status: string
          id: string
          provider_event_key: string
          provider_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          event_at: string
          event_status: string
          id?: string
          provider_event_key: string
          provider_message_id?: string | null
        }
        Update: {
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          event_at?: string
          event_status?: string
          id?: string
          provider_event_key?: string
          provider_message_id?: string | null
        }
        Relationships: []
      }
      notification_templates: {
        Row: {
          category: string
          components: NonNullable<Json>
          event_type: string | null
          id: string
          is_enabled: boolean
          language: string
          last_synced_at: string
          provider_status: string
          provider_template_id: string
          template_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          components?: NonNullable<Json>
          event_type?: string | null
          id?: string
          is_enabled?: boolean
          language: string
          last_synced_at?: string
          provider_status: string
          provider_template_id: string
          template_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          components?: NonNullable<Json>
          event_type?: string | null
          id?: string
          is_enabled?: boolean
          language?: string
          last_synced_at?: string
          provider_status?: string
          provider_template_id?: string
          template_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          cess_paise: number
          cess_rate_snapshot: number
          cgst_paise: number
          colour_snapshot: string | null
          created_at: string
          design_snapshot: string | null
          gst_rate_snapshot: number | null
          hsn_code_snapshot: string | null
          id: string
          igst_paise: number
          line_total_paise: number
          order_id: string
          price_tax_mode_snapshot: string
          product_id: string | null
          product_name_snapshot: string
          product_slug_snapshot: string
          quantity: number
          sgst_paise: number
          sku_snapshot: string | null
          taxable_value_paise: number
          unit_price_paise: number
          uqc_code_snapshot: string
          variant_id: string | null
          variant_label_snapshot: string
        }
        ComputedFields: never
        Insert: {
          cess_paise?: number
          cess_rate_snapshot?: number
          cgst_paise?: number
          colour_snapshot?: string | null
          created_at?: string
          design_snapshot?: string | null
          gst_rate_snapshot?: number | null
          hsn_code_snapshot?: string | null
          id?: string
          igst_paise?: number
          line_total_paise: number
          order_id: string
          price_tax_mode_snapshot?: string
          product_id?: string | null
          product_name_snapshot: string
          product_slug_snapshot: string
          quantity: number
          sgst_paise?: number
          sku_snapshot?: string | null
          taxable_value_paise?: number
          unit_price_paise: number
          uqc_code_snapshot?: string
          variant_id?: string | null
          variant_label_snapshot: string
        }
        Update: {
          cess_paise?: number
          cess_rate_snapshot?: number
          cgst_paise?: number
          colour_snapshot?: string | null
          created_at?: string
          design_snapshot?: string | null
          gst_rate_snapshot?: number | null
          hsn_code_snapshot?: string | null
          id?: string
          igst_paise?: number
          line_total_paise?: number
          order_id?: string
          price_tax_mode_snapshot?: string
          product_id?: string | null
          product_name_snapshot?: string
          product_slug_snapshot?: string
          quantity?: number
          sgst_paise?: number
          sku_snapshot?: string | null
          taxable_value_paise?: number
          unit_price_paise?: number
          uqc_code_snapshot?: string
          variant_id?: string | null
          variant_label_snapshot?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          billing_address: NonNullable<Json>
          buyer_gstin: string | null
          cess_paise: number
          cgst_paise: number
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string
          customer_note: string | null
          customer_phone: string
          discount_paise: number
          id: string
          igst_paise: number
          order_number: string
          order_status: string
          payment_status: string
          place_of_supply_state_code: string | null
          public_tracking_token_expires_at: string | null
          public_tracking_token_hash: string
          public_tracking_token_issued_at: string | null
          public_tracking_token_revoked_at: string | null
          public_tracking_token_version: number
          seller_tax_snapshot: NonNullable<Json>
          sgst_paise: number
          shipping_address: NonNullable<Json>
          shipping_cess_paise: number
          shipping_cgst_paise: number
          shipping_igst_paise: number
          shipping_paise: number
          shipping_pincode: string
          shipping_sgst_paise: number
          shipping_taxable_value_paise: number
          subtotal_paise: number
          tax_engine_version: string | null
          tax_snapshot: NonNullable<Json>
          tax_total_paise: number
          taxable_value_paise: number
          total_paise: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_address?: NonNullable<Json>
          buyer_gstin?: string | null
          cess_paise?: number
          cgst_paise?: number
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name: string
          customer_note?: string | null
          customer_phone: string
          discount_paise?: number
          id?: string
          igst_paise?: number
          order_number: string
          order_status?: string
          payment_status?: string
          place_of_supply_state_code?: string | null
          public_tracking_token_expires_at?: string | null
          public_tracking_token_hash: string
          public_tracking_token_issued_at?: string | null
          public_tracking_token_revoked_at?: string | null
          public_tracking_token_version?: number
          seller_tax_snapshot?: NonNullable<Json>
          sgst_paise?: number
          shipping_address: NonNullable<Json>
          shipping_cess_paise?: number
          shipping_cgst_paise?: number
          shipping_igst_paise?: number
          shipping_paise?: number
          shipping_pincode: string
          shipping_sgst_paise?: number
          shipping_taxable_value_paise?: number
          subtotal_paise: number
          tax_engine_version?: string | null
          tax_snapshot?: NonNullable<Json>
          tax_total_paise?: number
          taxable_value_paise?: number
          total_paise: number
          updated_at?: string
        }
        Update: {
          billing_address?: NonNullable<Json>
          buyer_gstin?: string | null
          cess_paise?: number
          cgst_paise?: number
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string
          customer_note?: string | null
          customer_phone?: string
          discount_paise?: number
          id?: string
          igst_paise?: number
          order_number?: string
          order_status?: string
          payment_status?: string
          place_of_supply_state_code?: string | null
          public_tracking_token_expires_at?: string | null
          public_tracking_token_hash?: string
          public_tracking_token_issued_at?: string | null
          public_tracking_token_revoked_at?: string | null
          public_tracking_token_version?: number
          seller_tax_snapshot?: NonNullable<Json>
          sgst_paise?: number
          shipping_address?: NonNullable<Json>
          shipping_cess_paise?: number
          shipping_cgst_paise?: number
          shipping_igst_paise?: number
          shipping_paise?: number
          shipping_pincode?: string
          shipping_sgst_paise?: number
          shipping_taxable_value_paise?: number
          subtotal_paise?: number
          tax_engine_version?: string | null
          tax_snapshot?: NonNullable<Json>
          tax_total_paise?: number
          taxable_value_paise?: number
          total_paise?: number
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_paise: number
          cashfree_cf_order_id: string | null
          cashfree_idempotency_key: string
          cashfree_last_checked_at: string | null
          cashfree_mode: string | null
          cashfree_order_id: string | null
          cashfree_order_status: string | null
          cashfree_paid_at: string | null
          cashfree_payment_id: string | null
          cashfree_payment_session_id: string | null
          cashfree_payment_status: string | null
          created_at: string
          customer_utr: string | null
          gateway_review_reason: string | null
          gateway_review_required: boolean
          id: string
          method: string
          order_id: string
          payment_status: string
          proof_storage_path: string | null
          razorpay_last_checked_at: string | null
          razorpay_mode: string | null
          razorpay_order_id: string | null
          razorpay_order_status: string | null
          razorpay_paid_at: string | null
          razorpay_payment_id: string | null
          razorpay_payment_status: string | null
          reference: string | null
          reference_scope: string | null
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          cashfree_cf_order_id?: string | null
          cashfree_idempotency_key?: string
          cashfree_last_checked_at?: string | null
          cashfree_mode?: string | null
          cashfree_order_id?: string | null
          cashfree_order_status?: string | null
          cashfree_paid_at?: string | null
          cashfree_payment_id?: string | null
          cashfree_payment_session_id?: string | null
          cashfree_payment_status?: string | null
          created_at?: string
          customer_utr?: string | null
          gateway_review_reason?: string | null
          gateway_review_required?: boolean
          id?: string
          method?: string
          order_id: string
          payment_status?: string
          proof_storage_path?: string | null
          razorpay_last_checked_at?: string | null
          razorpay_mode?: string | null
          razorpay_order_id?: string | null
          razorpay_order_status?: string | null
          razorpay_paid_at?: string | null
          razorpay_payment_id?: string | null
          razorpay_payment_status?: string | null
          reference?: string | null
          reference_scope?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount_paise?: number
          cashfree_cf_order_id?: string | null
          cashfree_idempotency_key?: string
          cashfree_last_checked_at?: string | null
          cashfree_mode?: string | null
          cashfree_order_id?: string | null
          cashfree_order_status?: string | null
          cashfree_paid_at?: string | null
          cashfree_payment_id?: string | null
          cashfree_payment_session_id?: string | null
          cashfree_payment_status?: string | null
          created_at?: string
          customer_utr?: string | null
          gateway_review_reason?: string | null
          gateway_review_required?: boolean
          id?: string
          method?: string
          order_id?: string
          payment_status?: string
          proof_storage_path?: string | null
          razorpay_last_checked_at?: string | null
          razorpay_mode?: string | null
          razorpay_order_id?: string | null
          razorpay_order_status?: string | null
          razorpay_paid_at?: string | null
          razorpay_payment_id?: string | null
          razorpay_payment_status?: string | null
          reference?: string | null
          reference_scope?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_collections: {
        Row: {
          category_id: string
          created_at: string
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          product_id: string
          sort_order?: number
        }
        Update: {
          category_id?: string
          created_at?: string
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_collections_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_collections_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_media: {
        Row: {
          alt_text: string
          created_at: string
          id: string
          media_kind: string
          product_id: string
          sort_order: number
          storage_path: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          alt_text: string
          created_at?: string
          id?: string
          media_kind?: string
          product_id: string
          sort_order?: number
          storage_path: string
          variant_id?: string | null
        }
        Update: {
          alt_text?: string
          created_at?: string
          id?: string
          media_kind?: string
          product_id?: string
          sort_order?: number
          storage_path?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_variant_product_fk"
            columns: ["variant_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id", "product_id"]
          },
        ]
      }
      product_variants: {
        Row: {
          cess_rate: number
          colour: string | null
          compare_at_price_paise: number | null
          created_at: string
          design: string | null
          gst_rate: number | null
          hsn_code: string | null
          id: string
          inventory_mode: string
          inventory_quantity: number
          is_active: boolean
          label: string
          low_stock_threshold: number
          price_paise: number | null
          price_tax_mode: string
          product_id: string
          sku: string | null
          updated_at: string
          uqc_code: string
        }
        ComputedFields: never
        Insert: {
          cess_rate?: number
          colour?: string | null
          compare_at_price_paise?: number | null
          created_at?: string
          design?: string | null
          gst_rate?: number | null
          hsn_code?: string | null
          id?: string
          inventory_mode?: string
          inventory_quantity?: number
          is_active?: boolean
          label: string
          low_stock_threshold?: number
          price_paise?: number | null
          price_tax_mode?: string
          product_id: string
          sku?: string | null
          updated_at?: string
          uqc_code?: string
        }
        Update: {
          cess_rate?: number
          colour?: string | null
          compare_at_price_paise?: number | null
          created_at?: string
          design?: string | null
          gst_rate?: number | null
          hsn_code?: string | null
          id?: string
          inventory_mode?: string
          inventory_quantity?: number
          is_active?: boolean
          label?: string
          low_stock_threshold?: number
          price_paise?: number | null
          price_tax_mode?: string
          product_id?: string
          sku?: string | null
          updated_at?: string
          uqc_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
        ]
      }
      razorpay_gateway_events: {
        Row: {
          amount_paise: number | null
          currency: string | null
          event_key: string
          event_type: string
          id: string
          payload_sha256: string | null
          payment_status: string | null
          processed_at: string | null
          processing_result: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paise?: number | null
          currency?: string | null
          event_key: string
          event_type: string
          id?: string
          payload_sha256?: string | null
          payment_status?: string | null
          processed_at?: string | null
          processing_result?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          received_at?: string
        }
        Update: {
          amount_paise?: number | null
          currency?: string | null
          event_key?: string
          event_type?: string
          id?: string
          payload_sha256?: string | null
          payment_status?: string | null
          processed_at?: string | null
          processing_result?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          received_at?: string
        }
        Relationships: []
      }
      shipment_events: {
        Row: {
          created_at: string
          event_at: string
          event_description: string
          event_status: string
          id: string
          provider_event_code: string | null
          provider_event_key: string | null
          provider_payload: NonNullable<Json>
          shipment_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_at: string
          event_description?: string
          event_status: string
          id?: string
          provider_event_code?: string | null
          provider_event_key?: string | null
          provider_payload?: NonNullable<Json>
          shipment_id: string
        }
        Update: {
          created_at?: string
          event_at?: string
          event_description?: string
          event_status?: string
          id?: string
          provider_event_code?: string | null
          provider_event_key?: string | null
          provider_payload?: NonNullable<Json>
          shipment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_events_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          awb: string | null
          cancellation_requested_at: string | null
          carrier: string
          created_at: string
          creation_status: string
          estimated_shipping_paise: number | null
          id: string
          label_storage_path: string | null
          last_error: string | null
          last_synced_at: string | null
          order_id: string
          provider_metadata: NonNullable<Json>
          provider_reference: string | null
          shipment_status: string
          shipment_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          awb?: string | null
          cancellation_requested_at?: string | null
          carrier?: string
          created_at?: string
          creation_status?: string
          estimated_shipping_paise?: number | null
          id?: string
          label_storage_path?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          order_id: string
          provider_metadata?: NonNullable<Json>
          provider_reference?: string | null
          shipment_status?: string
          shipment_type?: string
          updated_at?: string
        }
        Update: {
          awb?: string | null
          cancellation_requested_at?: string | null
          carrier?: string
          created_at?: string
          creation_status?: string
          estimated_shipping_paise?: number | null
          id?: string
          label_storage_path?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          order_id?: string
          provider_metadata?: NonNullable<Json>
          provider_reference?: string | null
          shipment_status?: string
          shipment_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_serviceability_rules: {
        Row: {
          created_at: string
          effective_from: string | null
          effective_until: string | null
          free_shipping_min_order_paise: number | null
          is_active: boolean
          is_serviceable: boolean
          pincode: string
          shipping_fee_paise: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effective_from?: string | null
          effective_until?: string | null
          free_shipping_min_order_paise?: number | null
          is_active?: boolean
          is_serviceable?: boolean
          pincode: string
          shipping_fee_paise: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          effective_from?: string | null
          effective_until?: string | null
          free_shipping_min_order_paise?: number | null
          is_active?: boolean
          is_serviceable?: boolean
          pincode?: string
          shipping_fee_paise?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      shipping_settings: {
        Row: {
          created_at: string
          enabled: boolean
          environment: string
          origin_city: string
          origin_pincode: string
          origin_state: string
          package_height_cm: number
          package_length_cm: number
          package_weight_grams: number
          package_width_cm: number
          pickup_location_name: string
          seller_address: string
          seller_name: string
          seller_phone: string
          shipping_mode: string
          singleton_key: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          environment?: string
          origin_city?: string
          origin_pincode?: string
          origin_state?: string
          package_height_cm?: number
          package_length_cm?: number
          package_weight_grams?: number
          package_width_cm?: number
          pickup_location_name?: string
          seller_address?: string
          seller_name?: string
          seller_phone?: string
          shipping_mode?: string
          singleton_key?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          environment?: string
          origin_city?: string
          origin_pincode?: string
          origin_state?: string
          package_height_cm?: number
          package_length_cm?: number
          package_weight_grams?: number
          package_width_cm?: number
          pickup_location_name?: string
          seller_address?: string
          seller_name?: string
          seller_phone?: string
          shipping_mode?: string
          singleton_key?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      store_admins: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      store_categories: {
        Row: {
          category_kind: string
          classification_note: string | null
          created_at: string
          description: string
          id: string
          is_active: boolean
          menu_description: string
          slug: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_kind?: string
          classification_note?: string | null
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          menu_description?: string
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          category_kind?: string
          classification_note?: string | null
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          menu_description?: string
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      store_products: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          publication_status: string
          seo_description: string | null
          seo_title: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          publication_status?: string
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          publication_status?: string
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          is_public: boolean
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          is_public?: boolean
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          is_public?: boolean
          setting_key?: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      upi_payment_profiles: {
        Row: {
          created_at: string
          customer_instructions: string
          is_enabled: boolean
          payee_name: string
          qr_storage_path: string
          singleton_key: boolean
          updated_at: string
          updated_by: string | null
          upi_id: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_instructions?: string
          is_enabled?: boolean
          payee_name: string
          qr_storage_path: string
          singleton_key?: boolean
          updated_at?: string
          updated_by?: string | null
          upi_id: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          created_at?: string
          customer_instructions?: string
          is_enabled?: boolean
          payee_name?: string
          qr_storage_path?: string
          singleton_key?: boolean
          updated_at?: string
          updated_by?: string | null
          upi_id?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      whatsapp_consents: {
        Row: {
          consent_version: string
          consented_at: string
          created_at: string
          id: string
          order_id: string
          phone_e164: string
          revoked_at: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          consent_version?: string
          consented_at?: string
          created_at?: string
          id?: string
          order_id: string
          phone_e164: string
          revoked_at?: string | null
          source?: string
        }
        Update: {
          consent_version?: string
          consented_at?: string
          created_at?: string
          id?: string
          order_id?: string
          phone_e164?: string
          revoked_at?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_consents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_contact_preferences: {
        Row: {
          consent_source: string
          created_at: string
          last_order_id: string | null
          opted_in: boolean
          opted_in_at: string | null
          opted_out_at: string | null
          phone_e164: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consent_source?: string
          created_at?: string
          last_order_id?: string | null
          opted_in?: boolean
          opted_in_at?: string | null
          opted_out_at?: string | null
          phone_e164: string
          updated_at?: string
        }
        Update: {
          consent_source?: string
          created_at?: string
          last_order_id?: string | null
          opted_in?: boolean
          opted_in_at?: string | null
          opted_out_at?: string | null
          phone_e164?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_contact_preferences_last_order_id_fkey"
            columns: ["last_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_adjust_inventory: {
        Args: {
          p_quantity_delta: number
          p_reason: string
          p_variant_id: string
        }
        Returns: Json
      }
      admin_issue_invoice: { Args: { p_order_id: string }; Returns: Json }
      admin_reorder_product_media: {
        Args: { p_media_ids: string[]; p_product_id: string }
        Returns: undefined
      }
      admin_review_payment: {
        Args: { p_approved: boolean; p_payment_id: string; p_reason?: string }
        Returns: Json
      }
      admin_transition_order: {
        Args: { p_next_status: string; p_note?: string; p_order_id: string }
        Returns: Json
      }
      admin_update_customisation_request: {
        Args: {
          p_admin_notes: string
          p_estimated_lead_days: number
          p_quoted_price_paise: number
          p_request_id: string
          p_status: string
        }
        Returns: undefined
      }
      claim_notification_outbox: {
        Args: { p_limit?: number }
        Returns: {
          attempt_count: number
          body_variables: NonNullable<Json>
          created_at: string
          dedupe_key: string
          event_type: string
          id: string
          last_error: string | null
          next_attempt_at: string
          order_id: string
          processing_started_at: string | null
          provider_message_id: string | null
          recipient_e164: string
          shipment_id: string | null
          state: string
          template_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notification_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_notification_outbox: {
        Args: { p_outbox_id: string; p_provider_message_id: string }
        Returns: undefined
      }
      confirm_cashfree_payment: {
        Args: {
          p_amount_paise: number
          p_cashfree_order_id: string
          p_cf_payment_id: string
          p_currency: string
          p_event_key: string
          p_event_type: string
          p_gateway_status: string
          p_payload_sha256?: string
        }
        Returns: Json
      }
      confirm_razorpay_payment: {
        Args: {
          p_amount_paise: number
          p_currency: string
          p_event_key: string
          p_event_type: string
          p_gateway_status: string
          p_payload_sha256?: string
          p_razorpay_order_id: string
          p_razorpay_payment_id: string
        }
        Returns: Json
      }
      create_checkout_order: {
        Args: {
          p_customer_email: string
          p_customer_name: string
          p_customer_note: string
          p_customer_phone: string
          p_idempotency_key: string
          p_items: Json
          p_order_number: string
          p_payment_reference: string
          p_rate_key_hash: string
          p_request_fingerprint: string
          p_shipping_address: Json
          p_shipping_pincode: string
          p_tracking_token_hash: string
          p_whatsapp_opt_in?: boolean
        }
        Returns: Json
      }
      create_checkout_order_gst: {
        Args: {
          p_billing_address: Json
          p_buyer_gstin: string
          p_customer_email: string
          p_customer_name: string
          p_customer_note: string
          p_customer_phone: string
          p_idempotency_key: string
          p_items: Json
          p_order_number: string
          p_payment_reference: string
          p_place_of_supply_state_code: string
          p_rate_key_hash: string
          p_request_fingerprint: string
          p_shipping_address: Json
          p_shipping_pincode: string
          p_tracking_token_hash: string
          p_whatsapp_opt_in?: boolean
        }
        Returns: Json
      }
      fail_notification_outbox: {
        Args: { p_error: string; p_outbox_id: string; p_retryable?: boolean }
        Returns: undefined
      }
      get_invoice_download_by_tracking_token: {
        Args: { p_tracking_token_hash: string }
        Returns: Json
      }
      get_invoice_status_by_tracking_token: {
        Args: { p_tracking_token_hash: string }
        Returns: Json
      }
      get_order_status_by_token: {
        Args: { p_tracking_token_hash: string }
        Returns: Json
      }
      revoke_whatsapp_consent: {
        Args: { p_phone_e164: string }
        Returns: boolean
      }
      submit_customisation_request: {
        Args: {
          p_brief: string
          p_customer_email: string
          p_customer_name: string
          p_customer_phone: string
          p_design_direction: string
          p_privacy_notice_version: string
          p_reference_file_path: string
          p_request_code: string
          p_request_type: string
          p_source_ip_hash: string
        }
        Returns: {
          id: string
          request_code: string
        }[]
      }
      submit_payment_reference: {
        Args: { p_customer_utr: string; p_tracking_token_hash: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
