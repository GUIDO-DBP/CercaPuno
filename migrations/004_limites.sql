CREATE OR REPLACE VIEW allowed_stores AS
SELECT ranked.id,ranked.merchant_id,ranked.capacity FROM (
 SELECT s.id,s.merchant_id,p.capacity,p.branches,
 ROW_NUMBER() OVER(PARTITION BY s.merchant_id ORDER BY s.id) position_no
 FROM stores s JOIN plans p ON p.id=COALESCE((
 SELECT b.plan_id FROM subscriptions b WHERE b.merchant_id=s.merchant_id AND b.state='Activa'
 AND (b.expires IS NULL OR b.expires>UTC_TIMESTAMP()) ORDER BY b.id DESC LIMIT 1
 ),1)
) ranked WHERE ranked.position_no<=ranked.branches;
CREATE OR REPLACE VIEW allowed_offers AS
SELECT ranked.id FROM (
 SELECT o.id,s.capacity,ROW_NUMBER() OVER(PARTITION BY s.merchant_id ORDER BY o.id) position_no
 FROM offers o JOIN allowed_stores s ON s.id=o.store_id WHERE o.archived=0
) ranked WHERE ranked.position_no<=ranked.capacity;
