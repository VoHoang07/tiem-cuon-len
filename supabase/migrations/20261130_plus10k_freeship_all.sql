-- =============================================================================
-- Migration: +10.000₫ cho toàn bộ sản phẩm & biến thể + Freeship 0₫ mọi đơn
-- Idempotent 100%: Có khoá chống chạy trùng (`tcl_migration_plus10k_freeship_v1`),
-- chạy lại nhiều lần trong Supabase SQL Editor cũng tuyệt đối không cộng trùng +10k!
-- Cách chạy: Supabase Dashboard -> SQL Editor -> Dán toàn bộ và bấm RUN
-- =============================================================================

BEGIN;

DO $$
DECLARE
  already_applied BOOLEAN := FALSE;
  rec             RECORD;
  new_tags        JSONB;
  tag_elem        JSONB;
  tag_str         TEXT;
  meta_prefix     CONSTANT TEXT := '__tcl_variants_v1__:';
  meta_json       JSONB;
  new_colors      JSONB;
  color_item      JSONB;
  color_price     NUMERIC;
  updated_count   INTEGER := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.addresses WHERE id = 'tcl_migration_plus10k_freeship_v1'
  ) INTO already_applied;

  -- Luôn đồng bộ cấu hình Freeship 0₫ mọi đơn (v4 & v3)
  INSERT INTO public.addresses (
    id, "userId", "fullName", phone, city, district, ward, "detailAddress", "isDefault"
  )
  VALUES (
    'tcl_shipping_config_v4',
    '57090d46-4e82-4fa0-93bb-1ff5e46c22c2',
    '__TCL_SHIPPING_CONFIG_V1__',
    '0',
    'SYSTEM',
    'CONFIG',
    'SHIPPING',
    '{"hcmFee":0,"provincialFee":0,"freeshipEnabled":true,"freeshipThreshold":0}',
    false
  )
  ON CONFLICT (id) DO UPDATE
    SET "detailAddress" = EXCLUDED."detailAddress";

  INSERT INTO public.addresses (
    id, "userId", "fullName", phone, city, district, ward, "detailAddress", "isDefault"
  )
  VALUES (
    'tcl_shipping_config_v3',
    '57090d46-4e82-4fa0-93bb-1ff5e46c22c2',
    '__TCL_SHIPPING_CONFIG_V1__',
    '0',
    'SYSTEM',
    'CONFIG',
    'SHIPPING',
    '{"hcmFee":0,"provincialFee":0,"freeshipEnabled":true,"freeshipThreshold":0}',
    false
  )
  ON CONFLICT (id) DO UPDATE
    SET "detailAddress" = EXCLUDED."detailAddress";

  IF already_applied THEN
    RAISE NOTICE 'Migration +10.000đ đã được áp dụng trước đó — bỏ qua bước cộng giá để tránh cộng trùng.';
    RETURN;
  END IF;

  FOR rec IN
    SELECT id, price, tags
    FROM public.products
    WHERE price > 0
  LOOP
    new_tags := rec.tags;

    IF rec.tags IS NOT NULL AND jsonb_typeof(rec.tags) = 'array' THEN
      new_tags := '[]'::jsonb;
      FOR tag_elem IN SELECT elem FROM jsonb_array_elements(rec.tags) AS elem
      LOOP
        IF jsonb_typeof(tag_elem) = 'string' THEN
          tag_str := tag_elem #>> '{}';
          IF left(tag_str, length(meta_prefix)) = meta_prefix THEN
            BEGIN
              meta_json := substring(tag_str FROM length(meta_prefix) + 1)::jsonb;
              IF meta_json ? 'colorOptions' AND jsonb_typeof(meta_json -> 'colorOptions') = 'array' THEN
                new_colors := '[]'::jsonb;
                FOR color_item IN SELECT c FROM jsonb_array_elements(meta_json -> 'colorOptions') AS c
                LOOP
                  IF (color_item ? 'price') AND jsonb_typeof(color_item -> 'price') = 'number' THEN
                    color_price := (color_item ->> 'price')::numeric;
                    IF color_price > 0 THEN
                      color_item := jsonb_set(color_item, '{price}', to_jsonb(color_price + 10000));
                    END IF;
                  END IF;
                  new_colors := new_colors || jsonb_build_array(color_item);
                END LOOP;
                meta_json := jsonb_set(meta_json, '{colorOptions}', new_colors);
              END IF;
              new_tags := new_tags || to_jsonb(meta_prefix || meta_json::text);
            EXCEPTION WHEN OTHERS THEN
              new_tags := new_tags || jsonb_build_array(tag_elem);
            END;
          ELSE
            new_tags := new_tags || jsonb_build_array(tag_elem);
          END IF;
        ELSE
          new_tags := new_tags || jsonb_build_array(tag_elem);
        END IF;
      END LOOP;
    END IF;

    UPDATE public.products
    SET
      price = rec.price + 10000,
      tags  = COALESCE(new_tags, rec.tags)
    WHERE id = rec.id;

    updated_count := updated_count + 1;
  END LOOP;

  -- Ghi khoá idempotency để không bao giờ cộng +10k lần thứ 2
  INSERT INTO public.addresses (
    id, "userId", "fullName", phone, city, district, ward, "detailAddress", "isDefault"
  )
  VALUES (
    'tcl_migration_plus10k_freeship_v1',
    '57090d46-4e82-4fa0-93bb-1ff5e46c22c2',
    '__TCL_MIGRATION_LOCK_V1__',
    '0',
    'SYSTEM',
    'MIGRATION',
    'DONE',
    json_build_object(
      'appliedAt', NOW()::text,
      'updatedProducts', updated_count,
      'deltaVnd', 10000
    )::text,
    false
  );

  RAISE NOTICE 'Hoàn tất: Đã cộng +10.000đ cho % sản phẩm (+ toàn bộ phân loại màu) và bật Freeship 0đ mọi đơn!', updated_count;
END $$;

COMMIT;
