-- Stock transfers: edit a saved draft, and record that fewer units arrived than were sent.
--
-- update_branch_transfer_draft() replaces a draft's branches, note and products in ONE transaction. A draft
-- has moved no stock, so nothing else changes.
--
-- set_branch_transfer_received_quantity() is for "3 were sent but only 2 arrived": the 2 go into the
-- receiving branch and the 1 goes back into the sending branch. It also corrects a product already marked
-- received: the extra units come out of the receiving branch (only if it still has them) and go back to the
-- sending branch. The number first sent is kept in sent_quantity, so history and the memo show both.
-- The number can only be lowered.
--
-- Additive: one nullable column, one widened CHECK, two new functions. Apply BEFORE using the new buttons.
-- Requires 20261002000000_add_store_branches.sql and 20261011000000_receive_transfer_items.sql.

ALTER TABLE "public"."branch_stock_transfer_items" ADD COLUMN IF NOT EXISTS "sent_quantity" integer;

-- A line can now end at 0 units received, but only when sent_quantity says what was sent.
ALTER TABLE "public"."branch_stock_transfer_items" DROP CONSTRAINT IF EXISTS "branch_stock_transfer_items_quantity_check";
ALTER TABLE "public"."branch_stock_transfer_items"
  ADD CONSTRAINT "branch_stock_transfer_items_quantity_check"
  CHECK ("quantity" > 0 OR ("quantity" = 0 AND "sent_quantity" IS NOT NULL));

-- p_items: [{"product_id": uuid, "variant_id": uuid|null, "quantity": int > 0, "product_name": text, "variant_name": text|null}]
CREATE OR REPLACE FUNCTION "public"."update_branch_transfer_draft"("p_transfer_id" "uuid", "p_caller_store_id" "uuid", "p_from_branch_id" "uuid", "p_to_branch_id" "uuid", "p_note" "text", "p_items" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  t record;
BEGIN
  -- Locked, so the draft cannot be sent while it is being changed.
  SELECT * INTO t FROM public.branch_stock_transfers
   WHERE id = p_transfer_id AND store_id = p_caller_store_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer not found';
  END IF;
  IF t.status <> 'draft' THEN
    RAISE EXCEPTION 'Only a draft transfer can be edited';
  END IF;
  IF (SELECT count(*) FROM public.store_branches
       WHERE store_id = p_caller_store_id AND id IN (p_from_branch_id, p_to_branch_id)) <> 2 THEN
    RAISE EXCEPTION 'Choose two different branches';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one product';
  END IF;

  DELETE FROM public.branch_stock_transfer_items WHERE transfer_id = t.id;
  INSERT INTO public.branch_stock_transfer_items (transfer_id, product_id, variant_id, quantity, product_name, variant_name)
  SELECT t.id,
         (x ->> 'product_id')::uuid,
         NULLIF(x ->> 'variant_id', '')::uuid,
         (x ->> 'quantity')::integer,
         x ->> 'product_name',
         x ->> 'variant_name'
    FROM jsonb_array_elements(p_items) AS x;

  UPDATE public.branch_stock_transfers
     SET from_branch_id = p_from_branch_id, to_branch_id = p_to_branch_id,
         note = NULLIF(btrim(COALESCE(p_note, '')), ''), updated_at = now()
   WHERE id = t.id;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."set_branch_transfer_received_quantity"("p_item_id" "uuid", "p_quantity" integer, "p_caller_store_id" "uuid", "p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  t record;
  i record;
  v_have integer;
  v_back integer;
  v_pending integer;
BEGIN
  SELECT t2.* INTO t
    FROM public.branch_stock_transfers t2
    JOIN public.branch_stock_transfer_items i2 ON i2.transfer_id = t2.id
   WHERE i2.id = p_item_id AND t2.store_id = p_caller_store_id
     FOR UPDATE OF t2;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer not found';
  END IF;
  -- Read after the lock, so two people cannot return the same units twice.
  SELECT * INTO i FROM public.branch_stock_transfer_items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer item not found';
  END IF;

  IF t.status NOT IN ('sent', 'received') OR (i.received_at IS NULL AND t.status <> 'sent') THEN
    RAISE EXCEPTION 'Only a sent or received transfer can be corrected';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 0 OR p_quantity >= i.quantity THEN
    RAISE EXCEPTION 'Enter a number from 0 to %', i.quantity - 1;
  END IF;
  v_back := i.quantity - p_quantity;

  SELECT quantity_available INTO v_have FROM public.branch_inventory
   WHERE branch_id = t.to_branch_id AND product_id = i.product_id AND variant_id IS NOT DISTINCT FROM i.variant_id
   FOR UPDATE;
  v_have := COALESCE(v_have, 0);

  IF i.received_at IS NULL THEN
    -- Arriving now: only what really came goes into the receiving branch.
    IF p_quantity > 0 THEN
      PERFORM public.branch_inventory_add(t.store_id, t.to_branch_id, i.product_id, i.variant_id, p_quantity, 0);
      INSERT INTO public.stock_movements
        (product_id, variant_id, branch_id, delta, previous_quantity, new_quantity, reason, note, created_by)
      VALUES
        (i.product_id, i.variant_id, t.to_branch_id, p_quantity, v_have, v_have + p_quantity, 'transfer_in', t.transfer_number, p_user_id);
    END IF;
  ELSE
    -- Already received: take the extra units out of the receiving branch again.
    IF v_have < v_back THEN
      RAISE EXCEPTION 'The receiving branch has only % left, so % cannot be sent back', v_have, v_back;
    END IF;
    PERFORM public.branch_inventory_add(t.store_id, t.to_branch_id, i.product_id, i.variant_id, -v_back, 0);
    INSERT INTO public.stock_movements
      (product_id, variant_id, branch_id, delta, previous_quantity, new_quantity, reason, note, created_by)
    VALUES
      (i.product_id, i.variant_id, t.to_branch_id, -v_back, v_have, v_have - v_back, 'transfer_cancel', t.transfer_number, p_user_id);
  END IF;

  SELECT quantity_available INTO v_have FROM public.branch_inventory
   WHERE branch_id = t.from_branch_id AND product_id = i.product_id AND variant_id IS NOT DISTINCT FROM i.variant_id
   FOR UPDATE;
  PERFORM public.branch_inventory_add(t.store_id, t.from_branch_id, i.product_id, i.variant_id, v_back, 0);
  INSERT INTO public.stock_movements
    (product_id, variant_id, branch_id, delta, previous_quantity, new_quantity, reason, note, created_by)
  VALUES
    (i.product_id, i.variant_id, t.from_branch_id, v_back, COALESCE(v_have, 0), COALESCE(v_have, 0) + v_back, 'transfer_cancel', t.transfer_number, p_user_id);

  UPDATE public.branch_stock_transfer_items
     SET sent_quantity = COALESCE(sent_quantity, quantity), quantity = p_quantity, received_at = COALESCE(received_at, now())
   WHERE id = i.id;

  SELECT count(*) INTO v_pending FROM public.branch_stock_transfer_items WHERE transfer_id = t.id AND received_at IS NULL;
  IF v_pending = 0 AND t.status = 'sent' THEN
    UPDATE public.branch_stock_transfers
       SET status = 'received', received_at = now(), received_by = p_user_id, updated_at = now()
     WHERE id = t.id;
  ELSE
    UPDATE public.branch_stock_transfers SET updated_at = now() WHERE id = t.id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION "public"."update_branch_transfer_draft"("uuid", "uuid", "uuid", "uuid", "text", "jsonb") FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."update_branch_transfer_draft"("uuid", "uuid", "uuid", "uuid", "text", "jsonb") TO "service_role";
REVOKE ALL ON FUNCTION "public"."set_branch_transfer_received_quantity"("uuid", integer, "uuid", "uuid") FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."set_branch_transfer_received_quantity"("uuid", integer, "uuid", "uuid") TO "service_role";
