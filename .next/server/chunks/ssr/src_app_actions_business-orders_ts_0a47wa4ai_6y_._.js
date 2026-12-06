module.exports=[10086,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(13095);let i=["individual","business","cooperative","government","ngo","other"],j=["internal","whatsapp","mitra","website","pos"];function k(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function l(a){return a.trim().replace(/\s+/g," ")}function m(a,b,c){let d=new URLSearchParams({result:a});return b&&k(b)&&d.set("order_id",b),`${"pos"===c?"/app/pos":"/app/bidang/usaha/pesanan"}?${d.toString()}`}function n(a){(0,g._)(a,"field:usaha:business:write")||(0,d.redirect)("/app")}function o(a,b){console.warn(`[${a}] Operation failed`,b instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(b.name)?b.name:"UnknownError")}function p(){(0,c.revalidatePath)("/app/bidang/usaha"),(0,c.revalidatePath)("/app/bidang/usaha/data"),(0,c.revalidatePath)("/app/bidang/usaha/pesanan"),(0,c.revalidatePath)("/app/bidang/usaha/persediaan"),(0,c.revalidatePath)("/app/pos")}async function q(a){let b,c=await (0,f.H)("field:usaha:activity:write");n(c);let g=l(String(a.get("customer_name")??"")),h=String(a.get("customer_type")??"individual").trim(),j=l(String(a.get("contact_name")??"")),k=String(a.get("phone")??"").trim(),q=String(a.get("email")??"").trim().toLowerCase(),r=String(a.get("address")??"").trim(),s=String(a.get("notes")??"").trim();(g.length<2||g.length>240||!i.includes(h)||j.length>160||k.length>60||q.length>254||q&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q)||r.length>1e3||s.length>3e3)&&(0,d.redirect)(m("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_customers (
          organization_id, field_key, customer_type, customer_name,
          contact_name, phone, email, address, notes, status, created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          ${h},
          ${g},
          NULLIF(${j}, ''),
          NULLIF(${k}, ''),
          NULLIF(${q}, ''),
          NULLIF(${r}, ''),
          NULLIF(${s}, ''),
          'active',
          ${c.userId},
          ${c.userId}
        FROM v9.field_applications AS application
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
        RETURNING id, organization_id, field_key, reference_no, customer_name, customer_type, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_customer.created',
          'business_customer', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'customer_name', customer_name, 'customer_type', customer_type, 'status', status))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){o("business-customer-create",a),(0,d.redirect)(m("error"))}b||(0,d.redirect)(m("field-unavailable")),p(),(0,d.redirect)(m("customer-created"))}async function r(a){let b,c,h=await (0,f.H)(),i=String(a.get("order_channel")??"internal").trim();"pos"===i?(0,g._)(h,"pos:sell")||(0,d.redirect)("/app"):((0,g._)(h,"field:usaha:activity:write")||(0,d.redirect)("/app"),n(h));let l=String(a.get("customer_id")??"").trim(),q=String(a.get("warehouse_id")??"").trim(),r=String(a.get("delivery_fee")??"").trim(),s=""===r?0:Number(r),t=String(a.get("delivery_note")??"").trim(),u=String(a.get("customer_note")??"").trim(),v=String(a.get("internal_note")??"").trim(),w=String(a.get("items_json")??"[]");try{let a=JSON.parse(w);if(!Array.isArray(a))throw Error("Order items must be an array");b=a}catch{(0,d.redirect)(m("invalid-items",void 0,i))}(!k(l)||q&&!k(q)||!j.includes(i)||!Number.isFinite(s)||s<0||s>1e12||t.length>1e3||u.length>3e3||v.length>3e3||b.length<1||b.length>20||w.length>12e3||b.some(a=>!a||!k(String(a.product_id??""))||!Number.isFinite(a.quantity)||a.quantity<=0||a.quantity>1e6||Math.round(1e3*a.quantity)!==1e3*a.quantity)||new Set(b.map(a=>a.product_id)).size!==b.length)&&(0,d.redirect)(m("invalid-items",void 0,i));try{let a=(0,e.y)(),b=await a`
      WITH input AS MATERIALIZED (
        SELECT item.product_id, item.quantity
        FROM jsonb_to_recordset(${w}::jsonb)
          AS item(product_id uuid, quantity numeric)
      ),
      selected_products AS MATERIALIZED (
        SELECT
          input.product_id,
          input.quantity,
          product.sku,
          product.product_name,
          product.unit_label,
          product.selling_price,
          product.product_kind,
          product.track_stock,
          product.publication_status
        FROM input
        INNER JOIN v9.business_products AS product
          ON product.id = input.product_id
          AND product.organization_id = ${h.organizationId}
          AND product.field_key = 'usaha'
          AND product.status = 'active'
      ),
      order_context AS MATERIALIZED (
        SELECT
          application.organization_id,
          application.field_key,
          customer.id AS customer_id,
          customer.customer_name,
          customer.contact_name,
          customer.phone,
          customer.email,
          warehouse.id AS warehouse_id
        FROM v9.field_applications AS application
        INNER JOIN v9.business_customers AS customer
          ON customer.id = ${l}
          AND customer.organization_id = application.organization_id
          AND customer.field_key = application.field_key
          AND customer.status = 'active'
        LEFT JOIN v9.business_warehouses AS warehouse
          ON warehouse.id = NULLIF(${q}, '')::uuid
          AND warehouse.organization_id = application.organization_id
          AND warehouse.field_key = application.field_key
          AND warehouse.status = 'active'
        WHERE application.organization_id = ${h.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
          AND (NULLIF(${q}, '') IS NULL OR warehouse.id IS NOT NULL)
          AND (SELECT count(*) FROM selected_products) = (SELECT count(*) FROM input)
          AND (
            NOT EXISTS (SELECT 1 FROM selected_products product WHERE product.track_stock = true)
            OR warehouse.id IS NOT NULL
          )
          AND (
            ${i} <> 'website'
            OR NOT EXISTS (
              SELECT 1 FROM selected_products product
              WHERE product.publication_status <> 'published'
            )
          )
      ),
      inserted_order AS (
        INSERT INTO v9.business_orders (
          organization_id, field_key, customer_id,
          customer_name_snapshot, customer_contact_snapshot,
          customer_phone_snapshot, customer_email_snapshot, warehouse_id,
          order_channel, order_date, status, currency_code,
          subtotal, delivery_fee, total_amount,
          delivery_note, customer_note, internal_note,
          created_by, updated_by
        )
        SELECT
          context.organization_id,
          context.field_key,
          context.customer_id,
          context.customer_name,
          NULLIF(context.contact_name, ''),
          NULLIF(context.phone, ''),
          NULLIF(context.email, ''),
          context.warehouse_id,
          ${i},
          current_date,
          'draft',
          'IDR',
          0,
          ${s},
          ${s},
          NULLIF(${t}, ''),
          NULLIF(${u}, ''),
          NULLIF(${v}, ''),
          ${h.userId},
          ${h.userId}
        FROM order_context AS context
        RETURNING id, organization_id, field_key, reference_no, customer_id, status
      ),
      inserted_items AS (
        INSERT INTO v9.business_order_items (
          organization_id, field_key, order_id, product_id,
          sku_snapshot, product_name_snapshot, unit_snapshot,
          quantity, unit_price, line_total, stock_reserved
        )
        SELECT
          order_row.organization_id,
          order_row.field_key,
          order_row.id,
          product.product_id,
          product.sku,
          product.product_name,
          product.unit_label,
          product.quantity,
          product.selling_price,
          round(product.quantity * product.selling_price, 2),
          0
        FROM inserted_order AS order_row
        CROSS JOIN selected_products AS product
        RETURNING id, order_id, line_total
      ),
      totals AS (
        UPDATE v9.business_orders AS order_row
        SET
          subtotal = COALESCE(lines.subtotal, 0),
          total_amount = COALESCE(lines.subtotal, 0) + order_row.delivery_fee,
          updated_at = now()
        FROM (
          SELECT order_id, sum(line_total)::numeric(18,2) AS subtotal, count(*)::int AS line_count
          FROM inserted_items
          GROUP BY order_id
        ) AS lines
        WHERE order_row.id = lines.order_id
          AND lines.line_count = (SELECT count(*) FROM input)
        RETURNING order_row.id, order_row.organization_id, order_row.field_key,
          order_row.reference_no, order_row.customer_id, order_row.status,
          order_row.subtotal, order_row.total_amount
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${h.userId},
          'business_order.created',
          'business_order',
          id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'customer_id', customer_id, 'status', status,
            'subtotal', subtotal, 'total_amount', total_amount))
        FROM totals
        RETURNING id
      )
      SELECT totals.id::text AS id, totals.reference_no
      FROM totals
      INNER JOIN audit ON true
    `;c=(0,e._)(b)[0]}catch(a){o("business-order-create",a),(0,d.redirect)(m("error",void 0,i))}c||(0,d.redirect)(m("customer-product-or-warehouse-unavailable",void 0,i)),p(),(0,d.redirect)(m("order-created",c.id,i))}async function s(a){let b=await (0,f.H)("field:usaha:activity:write");n(b);let c=String(a.get("order_id")??"").trim();k(c)||(0,d.redirect)(m("invalid"));let g=!1;try{let a=(0,e.y)(),d=await a`
      WITH locked_order AS MATERIALIZED (
        SELECT order_row.id, order_row.organization_id, order_row.field_key,
          order_row.warehouse_id
        FROM v9.business_orders AS order_row
        WHERE order_row.id = ${c}
          AND order_row.organization_id = ${b.organizationId}
          AND order_row.field_key = 'usaha'
          AND order_row.status = 'draft'
        FOR UPDATE
      ),
      requirements AS MATERIALIZED (
        SELECT
          item.id AS item_id,
          item.product_id,
          item.quantity,
          item.stock_reserved,
          product.track_stock,
          product.status AS product_status,
          order_row.id AS order_id,
          order_row.organization_id,
          order_row.field_key,
          order_row.warehouse_id
        FROM locked_order AS order_row
        INNER JOIN v9.business_order_items AS item
          ON item.order_id = order_row.id
          AND item.organization_id = order_row.organization_id
          AND item.field_key = order_row.field_key
        INNER JOIN v9.business_products AS product
          ON product.id = item.product_id
          AND product.organization_id = item.organization_id
          AND product.field_key = item.field_key
      ),
      locked_stock AS MATERIALIZED (
        SELECT
          stock.product_id,
          stock.warehouse_id,
          stock.organization_id,
          stock.field_key,
          stock.on_hand,
          stock.reserved
        FROM v9.business_product_stock AS stock
        INNER JOIN requirements AS requirement
          ON requirement.product_id = stock.product_id
          AND requirement.warehouse_id = stock.warehouse_id
          AND requirement.organization_id = stock.organization_id
          AND requirement.field_key = stock.field_key
        WHERE requirement.track_stock = true
        ORDER BY stock.product_id, stock.warehouse_id
        FOR UPDATE OF stock
      ),
      validation AS MATERIALIZED (
        SELECT
          order_row.id,
          count(requirement.item_id)::int AS item_count,
          count(requirement.item_id) FILTER (WHERE requirement.track_stock = true)::int AS tracked_count,
          count(stock.product_id)::int AS locked_stock_count,
          bool_and(
            requirement.product_status = 'active'
            AND (
              requirement.track_stock = false
              OR (
                stock.product_id IS NOT NULL
                AND stock.on_hand - stock.reserved >= requirement.quantity
              )
            )
          ) AS stock_is_available
        FROM locked_order AS order_row
        INNER JOIN requirements AS requirement ON requirement.order_id = order_row.id
        LEFT JOIN locked_stock AS stock
          ON stock.product_id = requirement.product_id
          AND stock.warehouse_id = requirement.warehouse_id
          AND stock.organization_id = requirement.organization_id
          AND stock.field_key = requirement.field_key
        GROUP BY order_row.id
      ),
      reserved_stock AS (
        UPDATE v9.business_product_stock AS stock
        SET
          reserved = stock.reserved + requirement.quantity,
          updated_by = ${b.userId},
          updated_at = now()
        FROM requirements AS requirement
        INNER JOIN validation AS valid
          ON valid.id = requirement.order_id
          AND valid.item_count > 0
          AND valid.tracked_count = valid.locked_stock_count
          AND COALESCE(valid.stock_is_available,false) = true
        INNER JOIN locked_stock AS locked
          ON locked.product_id = requirement.product_id
          AND locked.warehouse_id = requirement.warehouse_id
          AND locked.organization_id = requirement.organization_id
          AND locked.field_key = requirement.field_key
        WHERE requirement.track_stock = true
          AND stock.product_id = requirement.product_id
          AND stock.warehouse_id = requirement.warehouse_id
          AND stock.organization_id = requirement.organization_id
          AND stock.field_key = requirement.field_key
          AND locked.on_hand - locked.reserved >= requirement.quantity
        RETURNING stock.product_id, stock.warehouse_id, stock.organization_id, stock.field_key
      ),
      updated_items AS (
        UPDATE v9.business_order_items AS item
        SET stock_reserved = CASE WHEN requirement.track_stock THEN requirement.quantity ELSE 0 END,
          updated_at = now()
        FROM requirements AS requirement
        WHERE item.id = requirement.item_id
          AND (
            requirement.track_stock = false
            OR EXISTS (
              SELECT 1 FROM reserved_stock reserved
              WHERE reserved.product_id = requirement.product_id
                AND reserved.warehouse_id = requirement.warehouse_id
                AND reserved.organization_id = requirement.organization_id
                AND reserved.field_key = requirement.field_key
            )
          )
        RETURNING item.id
      ),
      changed AS (
        UPDATE v9.business_orders AS order_row
        SET
          status = 'confirmed',
          confirmed_by = ${b.userId},
          confirmed_at = now(),
          updated_by = ${b.userId},
          updated_at = now()
        FROM validation
        WHERE order_row.id = validation.id
          AND order_row.organization_id = ${b.organizationId}
          AND order_row.status = 'draft'
          AND validation.item_count > 0
          AND validation.tracked_count = validation.locked_stock_count
          AND COALESCE(validation.stock_is_available, false) = true
          AND (SELECT count(*) FROM updated_items) = validation.item_count
        RETURNING order_row.id, order_row.organization_id, order_row.field_key,
          order_row.reference_no, order_row.customer_id, order_row.status, order_row.total_amount
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_order.confirmed',
          'business_order', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'customer_id', customer_id, 'status', status, 'total_amount', total_amount))
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed INNER JOIN audit ON true
    `;g=1===(0,e._)(d).length}catch(a){o("business-order-confirm",a),(0,d.redirect)(m("error",c))}g||(0,d.redirect)(m("reservation-unavailable",c)),p(),(0,d.redirect)(m("order-confirmed",c))}async function t(a){let b=await (0,f.H)("field:usaha:activity:write");n(b);let c=String(a.get("order_id")??"").trim(),g=String(a.get("next_status")??"").trim();k(c)&&["processing","ready"].includes(g)||(0,d.redirect)(m("invalid",c));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH updated AS (
        UPDATE v9.business_orders
        SET
          status = ${g},
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND (
            (status = 'confirmed' AND ${g} = 'processing')
            OR (status = 'processing' AND ${g} = 'ready')
          )
        RETURNING id, organization_id, field_key, reference_no, customer_id, status, total_amount
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_order.status.' || status,
          'business_order', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'customer_id', customer_id, 'status', status, 'total_amount', total_amount))
        FROM updated RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(a){o("business-order-advance",a),(0,d.redirect)(m("error",c))}h||(0,d.redirect)(m("transition-blocked",c)),p(),(0,d.redirect)(m("order-updated",c))}async function u(a){let b=await (0,f.H)("field:usaha:activity:write");n(b);let c=String(a.get("order_id")??"").trim();k(c)||(0,d.redirect)(m("invalid"));let g=!1;try{let a=(0,e.y)(),d=await a`
      WITH locked_order AS MATERIALIZED (
        SELECT order_row.id, order_row.organization_id, order_row.field_key,
          order_row.reference_no, order_row.warehouse_id
        FROM v9.business_orders AS order_row
        WHERE order_row.id = ${c}
          AND order_row.organization_id = ${b.organizationId}
          AND order_row.field_key = 'usaha'
          AND order_row.status = 'ready'
        FOR UPDATE
      ),
      requirements AS MATERIALIZED (
        SELECT
          item.id AS item_id, item.product_id, item.quantity,
          item.stock_reserved, product.track_stock,
          order_row.id AS order_id, order_row.organization_id,
          order_row.field_key, order_row.warehouse_id
        FROM locked_order AS order_row
        INNER JOIN v9.business_order_items AS item
          ON item.order_id = order_row.id
          AND item.organization_id = order_row.organization_id
          AND item.field_key = order_row.field_key
        INNER JOIN v9.business_products AS product
          ON product.id = item.product_id
          AND product.organization_id = item.organization_id
          AND product.field_key = item.field_key
      ),
      locked_stock AS MATERIALIZED (
        SELECT stock.product_id,stock.warehouse_id,stock.organization_id,
          stock.field_key,stock.on_hand,stock.reserved
        FROM v9.business_product_stock AS stock
        INNER JOIN requirements AS requirement
          ON requirement.product_id = stock.product_id
          AND requirement.warehouse_id = stock.warehouse_id
          AND requirement.organization_id = stock.organization_id
          AND requirement.field_key = stock.field_key
        WHERE requirement.track_stock = true AND requirement.stock_reserved > 0
        ORDER BY stock.product_id, stock.warehouse_id
        FOR UPDATE OF stock
      ),
      validation AS MATERIALIZED (
        SELECT
          order_row.id,
          count(requirement.item_id)::int AS item_count,
          count(requirement.item_id) FILTER (WHERE requirement.track_stock = true)::int AS tracked_count,
          count(stock.product_id)::int AS locked_stock_count,
          bool_and(
            requirement.track_stock = false
            OR (
              requirement.stock_reserved = requirement.quantity
              AND stock.product_id IS NOT NULL
              AND stock.on_hand >= requirement.stock_reserved
              AND stock.reserved >= requirement.stock_reserved
            )
          ) AS stock_is_available
        FROM locked_order AS order_row
        INNER JOIN requirements AS requirement ON requirement.order_id = order_row.id
        LEFT JOIN locked_stock AS stock
          ON stock.product_id = requirement.product_id
          AND stock.warehouse_id = requirement.warehouse_id
          AND stock.organization_id = requirement.organization_id
          AND stock.field_key = requirement.field_key
        GROUP BY order_row.id
      ),
      changed_stock AS (
        UPDATE v9.business_product_stock AS stock
        SET
          on_hand = stock.on_hand - requirement.stock_reserved,
          reserved = stock.reserved - requirement.stock_reserved,
          updated_by = ${b.userId},
          updated_at = now()
        FROM requirements AS requirement
        INNER JOIN validation AS valid
          ON valid.id = requirement.order_id
          AND valid.item_count > 0
          AND valid.tracked_count = valid.locked_stock_count
          AND COALESCE(valid.stock_is_available,false) = true
        INNER JOIN locked_stock AS locked
          ON locked.product_id = requirement.product_id
          AND locked.warehouse_id = requirement.warehouse_id
          AND locked.organization_id = requirement.organization_id
          AND locked.field_key = requirement.field_key
        WHERE requirement.track_stock = true
          AND requirement.stock_reserved > 0
          AND stock.product_id = requirement.product_id
          AND stock.warehouse_id = requirement.warehouse_id
          AND stock.organization_id = requirement.organization_id
          AND stock.field_key = requirement.field_key
          AND stock.on_hand >= requirement.stock_reserved
          AND stock.reserved >= requirement.stock_reserved
        RETURNING stock.product_id,stock.warehouse_id,stock.organization_id,
          stock.field_key,stock.on_hand,stock.reserved
      ),
      movements AS (
        INSERT INTO v9.business_inventory_movements (
          organization_id,field_key,product_id,warehouse_id,movement_type,
          quantity,on_hand_before,on_hand_delta,on_hand_after,
          source_reference,note,recorded_by
        )
        SELECT
          requirement.organization_id,
          requirement.field_key,
          requirement.product_id,
          requirement.warehouse_id,
          'sale',
          requirement.stock_reserved,
          locked.on_hand,
          -requirement.stock_reserved,
          updated.on_hand,
          (SELECT reference_no FROM locked_order),
          'Pemenuhan pesanan ' || (SELECT id::text FROM locked_order),
          ${b.userId}
        FROM requirements AS requirement
        INNER JOIN locked_stock AS locked
          ON locked.product_id = requirement.product_id
          AND locked.warehouse_id = requirement.warehouse_id
          AND locked.organization_id = requirement.organization_id
          AND locked.field_key = requirement.field_key
        INNER JOIN changed_stock AS updated
          ON updated.product_id = requirement.product_id
          AND updated.warehouse_id = requirement.warehouse_id
          AND updated.organization_id = requirement.organization_id
          AND updated.field_key = requirement.field_key
        WHERE requirement.stock_reserved > 0
        RETURNING id,organization_id,field_key,reference_no,product_id,warehouse_id,
          movement_type,quantity,on_hand_after
      ),
      item_release AS (
        UPDATE v9.business_order_items AS item
        SET stock_reserved = 0, updated_at = now()
        FROM requirements AS requirement
        WHERE item.id = requirement.item_id
          AND (
            requirement.track_stock = false
            OR EXISTS (
              SELECT 1 FROM changed_stock updated
              WHERE updated.product_id = requirement.product_id
                AND updated.warehouse_id = requirement.warehouse_id
            )
          )
        RETURNING item.id
      ),
      changed_order AS (
        UPDATE v9.business_orders AS order_row
        SET
          status = 'fulfilled',
          fulfilled_by = ${b.userId},
          fulfilled_at = now(),
          updated_by = ${b.userId},
          updated_at = now()
        FROM validation
        WHERE order_row.id = validation.id
          AND order_row.organization_id = ${b.organizationId}
          AND order_row.status = 'ready'
          AND validation.item_count > 0
          AND validation.tracked_count = validation.locked_stock_count
          AND COALESCE(validation.stock_is_available,false) = true
          AND (SELECT count(*) FROM item_release) = validation.item_count
          AND (SELECT count(*) FROM movements) = validation.tracked_count
        RETURNING order_row.id,order_row.organization_id,order_row.field_key,
          order_row.reference_no,order_row.customer_id,order_row.status,order_row.total_amount
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,actor_user_id,action,entity_type,entity_id,after_state
        )
        SELECT organization_id,${b.userId},'business_order.fulfilled',
          'business_order',id::text,
          jsonb_build_object('field_key',field_key,'reference_no',reference_no,
            'customer_id',customer_id,'status',status,'total_amount',total_amount))
        FROM changed_order RETURNING id
      )
      SELECT changed_order.id::text AS id FROM changed_order INNER JOIN audit ON true
    `;g=1===(0,e._)(d).length}catch(a){o("business-order-fulfill",a),(0,d.redirect)(m("error",c))}g||(0,d.redirect)(m("fulfillment-stock-blocked",c)),p(),(0,d.redirect)(m("order-fulfilled",c))}async function v(a){let b=await (0,f.H)("field:usaha:activity:write");n(b);let c=String(a.get("order_id")??"").trim(),g=String(a.get("reason")??"").trim();(!k(c)||g.length>1e3)&&(0,d.redirect)(m("invalid",c));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH locked_order AS MATERIALIZED (
        SELECT order_row.id,order_row.organization_id,order_row.field_key,
          order_row.warehouse_id,order_row.status
        FROM v9.business_orders AS order_row
        WHERE order_row.id = ${c}
          AND order_row.organization_id = ${b.organizationId}
          AND order_row.field_key = 'usaha'
          AND order_row.status IN ('draft','confirmed','processing','ready')
        FOR UPDATE
      ),
      requirements AS MATERIALIZED (
        SELECT item.id AS item_id,item.product_id,item.stock_reserved,
          order_row.id AS order_id,order_row.organization_id,
          order_row.field_key,order_row.warehouse_id
        FROM locked_order AS order_row
        INNER JOIN v9.business_order_items AS item
          ON item.order_id = order_row.id
          AND item.organization_id = order_row.organization_id
          AND item.field_key = order_row.field_key
        WHERE item.stock_reserved > 0
      ),
      locked_stock AS MATERIALIZED (
        SELECT stock.product_id,stock.warehouse_id,stock.organization_id,
          stock.field_key,stock.on_hand,stock.reserved
        FROM v9.business_product_stock AS stock
        INNER JOIN requirements AS requirement
          ON requirement.product_id = stock.product_id
          AND requirement.warehouse_id = stock.warehouse_id
          AND requirement.organization_id = stock.organization_id
          AND requirement.field_key = stock.field_key
        ORDER BY stock.product_id, stock.warehouse_id
        FOR UPDATE OF stock
      ),
      validation AS MATERIALIZED (
        SELECT
          order_row.id,
          count(requirement.item_id)::int AS requirement_count,
          count(stock.product_id)::int AS locked_stock_count,
          bool_and(
            stock.product_id IS NOT NULL
            AND stock.reserved >= requirement.stock_reserved
          ) AS reservation_is_valid
        FROM locked_order AS order_row
        LEFT JOIN requirements AS requirement ON requirement.order_id = order_row.id
        LEFT JOIN locked_stock AS stock
          ON stock.product_id = requirement.product_id
          AND stock.warehouse_id = requirement.warehouse_id
          AND stock.organization_id = requirement.organization_id
          AND stock.field_key = requirement.field_key
        GROUP BY order_row.id
      ),
      released_stock AS (
        UPDATE v9.business_product_stock AS stock
        SET reserved = stock.reserved - requirement.stock_reserved,
          updated_by = ${b.userId},
          updated_at = now()
        FROM requirements AS requirement
        INNER JOIN validation AS valid
          ON valid.id = requirement.order_id
          AND valid.requirement_count = valid.locked_stock_count
          AND COALESCE(valid.reservation_is_valid,true) = true
        INNER JOIN locked_stock AS locked
          ON locked.product_id = requirement.product_id
          AND locked.warehouse_id = requirement.warehouse_id
          AND locked.organization_id = requirement.organization_id
          AND locked.field_key = requirement.field_key
        WHERE stock.product_id = requirement.product_id
          AND stock.warehouse_id = requirement.warehouse_id
          AND stock.organization_id = requirement.organization_id
          AND stock.field_key = requirement.field_key
          AND stock.reserved >= requirement.stock_reserved
        RETURNING stock.product_id,stock.warehouse_id,stock.organization_id,stock.field_key
      ),
      released_items AS (
        UPDATE v9.business_order_items AS item
        SET stock_reserved = 0,updated_at = now()
        FROM requirements AS requirement
        WHERE item.id = requirement.item_id
          AND EXISTS (
            SELECT 1 FROM released_stock released
            WHERE released.product_id = requirement.product_id
              AND released.warehouse_id = requirement.warehouse_id
              AND released.organization_id = requirement.organization_id
              AND released.field_key = requirement.field_key
          )
        RETURNING item.id
      ),
      changed AS (
        UPDATE v9.business_orders AS order_row
        SET
          status = 'cancelled',
          cancelled_by = ${b.userId},
          cancelled_at = now(),
          internal_note = concat_ws(E'\n',NULLIF(order_row.internal_note,''),NULLIF(${g},'')),
          updated_by = ${b.userId},
          updated_at = now()
        FROM locked_order AS locked
        WHERE order_row.id = locked.id
          AND order_row.organization_id = ${b.organizationId}
          AND (
            (SELECT count(*) FROM requirements) = (SELECT count(*) FROM released_items)
          )
        RETURNING order_row.id,order_row.organization_id,order_row.field_key,
          order_row.reference_no,order_row.customer_id,order_row.status,order_row.total_amount
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,actor_user_id,action,entity_type,entity_id,after_state
        )
        SELECT organization_id,${b.userId},'business_order.cancelled',
          'business_order',id::text,
          jsonb_build_object('field_key',field_key,'reference_no',reference_no,
            'customer_id',customer_id,'status',status,'total_amount',total_amount,'reason',${g}::text))
        FROM changed RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(a){o("business-order-cancel",a),(0,d.redirect)(m("error",c))}h||(0,d.redirect)(m("cancellation-stock-blocked",c)),p(),(0,d.redirect)(m("order-cancelled",c))}async function w(a){let b,c=await (0,f.H)(),h=(0,g._)(c,"pos:sell")&&!((0,g._)(c,"field:usaha:activity:write")&&(0,g._)(c,"field:usaha:business:write"));h||((0,g._)(c,"field:usaha:activity:write")||(0,d.redirect)("/app"),n(c));let i=String(a.get("order_id")??"").trim(),j=String(a.get("cash_account_id")??"").trim(),q=String(a.get("idempotency_key")??"").trim(),r=Number(String(a.get("amount")??"").trim()),s=l(String(a.get("payment_reference")??"")),t=String(a.get("note")??"").trim();(!k(i)||!k(j)||!k(q)||!Number.isFinite(r)||r<=0||Math.round(100*r)!==100*r||r>1e16||s.length>160||t.length>1e3)&&(0,d.redirect)(m("payment-invalid",i,"pos"));try{let a=(0,e.y)(),d=await a`
      WITH order_context AS MATERIALIZED (
        SELECT
          order_row.id,
          order_row.organization_id,
          order_row.field_key,
          order_row.reference_no,
          order_row.created_by,
          order_row.total_amount
        FROM v9.business_orders AS order_row
        WHERE order_row.id = ${i}
          AND order_row.organization_id = ${c.organizationId}
          AND order_row.field_key = 'usaha'
          AND order_row.order_channel = 'pos'
          AND order_row.status = 'fulfilled'
          AND (${h} = false OR order_row.created_by = ${c.userId})
        FOR UPDATE
      ),
      register_context AS MATERIALIZED (
        SELECT cash_account.id
        FROM v9.finance_cash_accounts AS cash_account
        WHERE cash_account.id = ${j}
          AND cash_account.organization_id = ${c.organizationId}
          AND cash_account.status = 'active'
          AND cash_account.currency_code = 'IDR'
      ),
      paid AS MATERIALIZED (
        SELECT COALESCE(sum(payment.amount), 0)::numeric(18,2) AS paid_total
        FROM v9.business_order_payments AS payment
        INNER JOIN order_context AS order_row
          ON order_row.id = payment.order_id
          AND order_row.organization_id = payment.organization_id
      ),
      inserted AS (
        INSERT INTO v9.business_order_payments (
          organization_id, field_key, order_id, cash_account_id,
          payment_date, amount, payment_reference, note,
          received_by, idempotency_key
        )
        SELECT
          order_row.organization_id,
          order_row.field_key,
          order_row.id,
          register.id,
          current_date,
          ${r},
          NULLIF(${s}, ''),
          NULLIF(${t}, ''),
          ${c.userId},
          ${q}::uuid
        FROM order_context AS order_row
        CROSS JOIN register_context AS register
        CROSS JOIN paid
        WHERE paid.paid_total + ${r} <= order_row.total_amount
        RETURNING id, organization_id, field_key, order_id, reference_no,
          amount, cash_account_id, payment_date
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${c.userId},
          'business_order_payment.recorded',
          'business_order_payment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'order_id', order_id,
            'reference_no', reference_no,
            'amount', amount,
            'cash_account_id', cash_account_id,
            'payment_date', payment_date
          ))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(b){o("business-order-payment-record",b);let a=b instanceof Error?b.message.toLowerCase():"";(a.includes("business_order_payments_org_idempotency_key")||a.includes("business_order_payments_organization_id_idempotency_key"))&&(0,d.redirect)(m("payment-duplicate",i,"pos")),a.includes("cannot exceed the order total")&&(0,d.redirect)(m("payment-exceeds-balance",i,"pos")),a.includes("active idr cash")&&(0,d.redirect)(m("payment-register-unavailable",i,"pos")),(0,d.redirect)(m("payment-blocked",i,"pos"))}b||(0,d.redirect)(m("payment-order-or-register-unavailable",i,"pos")),p(),(0,d.redirect)(m("payment-recorded",i,"pos"))}(0,h.ensureServerEntryExports)([q,r,s,t,u,v,w]),(0,b.registerServerReference)(q,"40c6960572a61f24329bfd607d72f5c942f2f87627",null),(0,b.registerServerReference)(r,"404d053d076184f96cfb7119abbcc5ed6bb8a53049",null),(0,b.registerServerReference)(s,"4048d6c44843cfe805c2d7b1b9bbcba463c0255011",null),(0,b.registerServerReference)(t,"40faee8837812595c515769965fc833ae95a9b9575",null),(0,b.registerServerReference)(u,"4064312be028bc87e37bc39d506922fc483cf188aa",null),(0,b.registerServerReference)(v,"40e6a7d1bde69d11d1a8e67ebd5f9a41a39d98057d",null),(0,b.registerServerReference)(w,"40269ebc0f1b2899a61be546ef9250119ab6f14405",null),a.s(["L",0,t,"r",0,v,"Z",0,s,"l",0,q,"c",0,r,"T",0,u,"s",0,w])}];

//# sourceMappingURL=src_app_actions_business-orders_ts_0a47wa4ai_6y_._.js.map