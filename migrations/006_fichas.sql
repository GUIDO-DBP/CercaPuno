CREATE TABLE IF NOT EXISTS families (
 id INT AUTO_INCREMENT PRIMARY KEY, category_id INT NOT NULL, name VARCHAR(90) NOT NULL,
 UNIQUE(category_id,name), FOREIGN KEY(category_id) REFERENCES categories(id)
);
CREATE TABLE IF NOT EXISTS attributes (
 id INT AUTO_INCREMENT PRIMARY KEY, family_id INT NOT NULL, code VARCHAR(40) NOT NULL,
 label VARCHAR(80) NOT NULL, kind ENUM('text','number','select','boolean') NOT NULL,
 unit VARCHAR(16) NOT NULL DEFAULT '', choices JSON NOT NULL,
 priority ENUM('required','recommended','optional') NOT NULL,
 UNIQUE(family_id,code), UNIQUE(id,family_id), FOREIGN KEY(family_id) REFERENCES families(id)
);
CREATE TABLE IF NOT EXISTS product_profiles (
 product_id INT PRIMARY KEY, family_id INT NOT NULL, UNIQUE(product_id,family_id),
 INDEX(family_id,product_id),
 FOREIGN KEY(product_id) REFERENCES products(id), FOREIGN KEY(family_id) REFERENCES families(id)
);
CREATE TABLE IF NOT EXISTS product_values (
 product_id INT NOT NULL, family_id INT NOT NULL, attribute_id INT NOT NULL,
 display_value VARCHAR(160) NOT NULL, numeric_value DECIMAL(14,4), bool_value BOOLEAN,
 normalized VARCHAR(220) NOT NULL,
 PRIMARY KEY(product_id,attribute_id), INDEX(attribute_id,normalized,product_id),
 INDEX(attribute_id,numeric_value), INDEX(normalized,product_id),
 FOREIGN KEY(product_id,family_id) REFERENCES product_profiles(product_id,family_id) ON DELETE CASCADE,
 FOREIGN KEY(attribute_id,family_id) REFERENCES attributes(id,family_id),
 CHECK (numeric_value IS NULL OR numeric_value>0), CHECK (bool_value IS NULL OR bool_value IN (0,1))
);
CREATE TABLE IF NOT EXISTS product_drafts (
 id INT AUTO_INCREMENT PRIMARY KEY, merchant_id INT NOT NULL, payload JSON NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(merchant_id) REFERENCES merchants(id)
);
CREATE TABLE IF NOT EXISTS corrections (
 id INT AUTO_INCREMENT PRIMARY KEY, product_id INT NOT NULL, user_id INT NOT NULL, note VARCHAR(500) NOT NULL,
 state ENUM('Pendiente','Aplicada','Rechazada') NOT NULL DEFAULT 'Pendiente',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(product_id) REFERENCES products(id), FOREIGN KEY(user_id) REFERENCES users(id), INDEX(state,product_id)
);
CREATE TABLE IF NOT EXISTS profile_history (
 id INT AUTO_INCREMENT PRIMARY KEY, product_id INT NOT NULL, user_id INT NOT NULL,
 previous_data JSON NOT NULL, new_data JSON NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(product_id) REFERENCES products(id), FOREIGN KEY(user_id) REFERENCES users(id)
);
