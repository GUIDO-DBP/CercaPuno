ALTER TABLE offers ADD COLUMN collection VARCHAR(60) NOT NULL DEFAULT '', ADD INDEX store_collection(store_id,collection);
