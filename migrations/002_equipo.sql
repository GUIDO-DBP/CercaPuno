ALTER TABLE members ADD INDEX member_by_user(user_id);
ALTER TABLE members DROP INDEX user_id, ADD UNIQUE KEY membership(merchant_id,user_id);
