BEGIN;

DO $$
DECLARE
  already_applied BOOLEAN := FALSE;
  rec             RECORD;
  rescue_rec      RECORD;
  new_tags        JSONB;
  tag_elem        JSONB;
  tag_str         TEXT;
  meta_prefix     CONSTANT TEXT := '__tcl_variants_v1__:';
  meta_json       JSONB;
  rescue_json     JSONB;
  new_colors      JSONB;
  color_item      JSONB;
  color_price     NUMERIC;
  base_price      NUMERIC;
  updated_count   INTEGER := 0;
  rescue_updated  INTEGER := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.addresses
    WHERE id = 'tcl_migration_plus10k_v2_20261203'
  ) INTO already_applied;

  IF already_applied THEN
    RAISE NOTICE 'Da chay +10k (2026-12-03) truoc do, bo qua.';
    RETURN;
  END IF;

  FOR rec IN
    SELECT id, price, tags
    FROM public.products
    WHERE price > 0
  LOOP
    new_tags := rec.tags;

    IF rec.tags IS NOT NULL
       AND jsonb_typeof(rec.tags) = 'array' THEN
      new_tags := '[]'::jsonb;
      FOR tag_elem IN
        SELECT elem FROM jsonb_array_elements(rec.tags) AS elem
      LOOP
        IF jsonb_typeof(tag_elem) = 'string' THEN
          tag_str := tag_elem #>> '{}';
          IF left(tag_str, length(meta_prefix)) = meta_prefix THEN
            BEGIN
              meta_json := substring(
                tag_str FROM length(meta_prefix) + 1
              )::jsonb;
              IF meta_json ? 'colorOptions'
                 AND jsonb_typeof(
                   meta_json -> 'colorOptions'
                 ) = 'array' THEN
                new_colors := '[]'::jsonb;
                FOR color_item IN
                  SELECT c
                  FROM jsonb_array_elements(
                    meta_json -> 'colorOptions'
                  ) AS c
                LOOP
                  IF (color_item ? 'price')
                     AND jsonb_typeof(
                       color_item -> 'price'
                     ) = 'number' THEN
                    color_price := (color_item ->> 'price')::numeric;
                    IF color_price > 0 THEN
                      color_item := jsonb_set(
                        color_item,
                        '{price}',
                        to_jsonb(color_price + 10000)
                      );
                    END IF;
                  END IF;
                  new_colors := new_colors
                    || jsonb_build_array(color_item);
                END LOOP;
                meta_json := jsonb_set(
                  meta_json, '{colorOptions}', new_colors
                );
              END IF;
              new_tags := new_tags
                || to_jsonb(meta_prefix || meta_json::text);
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

  FOR rescue_rec IN
    SELECT id, "detailAddress"
    FROM public.addresses
    WHERE phone = '__TCL_RESCUE_PROD_V1__'
  LOOP
    BEGIN
      rescue_json := rescue_rec."detailAddress"::jsonb;
      IF rescue_json ? 'price'
         AND jsonb_typeof(rescue_json -> 'price') = 'number' THEN
        base_price := (rescue_json ->> 'price')::numeric;
        IF base_price > 0 THEN
          rescue_json := jsonb_set(
            rescue_json, '{price}', to_jsonb(base_price + 10000)
          );
        END IF;
      END IF;
      IF rescue_json ? 'colorOptions'
         AND jsonb_typeof(
           rescue_json -> 'colorOptions'
         ) = 'array' THEN
        new_colors := '[]'::jsonb;
        FOR color_item IN
          SELECT c
          FROM jsonb_array_elements(
            rescue_json -> 'colorOptions'
          ) AS c
        LOOP
          IF (color_item ? 'price')
             AND jsonb_typeof(
               color_item -> 'price'
             ) = 'number' THEN
            color_price := (color_item ->> 'price')::numeric;
            IF color_price > 0 THEN
              color_item := jsonb_set(
                color_item,
                '{price}',
                to_jsonb(color_price + 10000)
              );
            END IF;
          END IF;
          new_colors := new_colors
            || jsonb_build_array(color_item);
        END LOOP;
        rescue_json := jsonb_set(
          rescue_json, '{colorOptions}', new_colors
        );
      END IF;

      UPDATE public.addresses
      SET "detailAddress" = rescue_json::text
      WHERE id = rescue_rec.id;

      rescue_updated := rescue_updated + 1;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;

  INSERT INTO public.addresses (
    id, "userId", "fullName", phone,
    city, district, ward, "detailAddress", "isDefault"
  )
  VALUES (
    'tcl_migration_plus10k_v2_20261203',
    '57090d46-4e82-4fa0-93bb-1ff5e46c22c2',
    '__TCL_MIGRATION_LOCK_V1__',
    '0',
    'SYSTEM',
    'MIGRATION',
    'DONE',
    json_build_object(
      'appliedAt', NOW()::text,
      'updatedProducts', updated_count,
      'updatedRescueRows', rescue_updated,
      'deltaVnd', 10000
    )::text,
    false
  );

  RAISE NOTICE 'OK: +% SP (+% rescue) da cong 10.000d.',
    updated_count, rescue_updated;
END $$;

COMMIT;
