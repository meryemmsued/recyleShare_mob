CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(200) NOT NULL,
    role VARCHAR(20) CHECK (role IN ('user','collector','admin'))
);
CREATE TABLE items (
    item_id SERIAL PRIMARY KEY,
    owner_id INT REFERENCES users(user_id) ON DELETE RESTRICT,
    type VARCHAR(50),
    description TEXT,
    weight_kg NUMERIC CHECK(weight_kg > 0),
    status VARCHAR(20) DEFAULT 'available',
    created_at TIMESTAMP DEFAULT NOW(),
    CHECK (LOWER(type) IN ('paper','glass','electronics','plastics')),
    CHECK (LOWER(status) IN ('available','reserved','taken'))
);


CREATE TABLE reservations (
    res_id SERIAL PRIMARY KEY,
    item_id INT REFERENCES items(item_id) ON DELETE CASCADE,
    collector_id INT REFERENCES users(user_id),
	giver_id INT REFERENCES users(user_id),
    res_date TIMESTAMP DEFAULT NOW()
);
CREATE TABLE monthly_stats (
    stat_id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(user_id),
    month DATE NOT NULL,
    total_weight NUMERIC DEFAULT 0,
    UNIQUE(user_id, month)
);


CREATE INDEX idx_item_type ON items(type);

CREATE VIEW user_item_details AS
SELECT u.name, i.type, i.weight_kg, i.status, i.created_at
FROM items i
JOIN users u ON i.owner_id = u.user_id;


CREATE OR REPLACE FUNCTION get_user_items(uid INT)
RETURNS TABLE(item_id INT, type VARCHAR, weight NUMERIC) AS $$
    SELECT item_id, type, weight_kg
    FROM items
    WHERE owner_id = uid;
$$ LANGUAGE SQL;

CREATE OR REPLACE FUNCTION get_user_summary(uid INT)
RETURNS RECORD AS $$
DECLARE
    result RECORD;
BEGIN
    SELECT u.name AS username,
           COUNT(i.item_id) AS item_count,
           COALESCE(SUM(i.weight_kg), 0) AS total_weight
    INTO result
    FROM users u
    LEFT JOIN items i ON u.user_id = i.owner_id
    WHERE u.user_id = uid
    GROUP BY u.name;

    RETURN result;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION list_all_users()
RETURNS TABLE(user_id INT, name VARCHAR) AS $$
DECLARE
    cur CURSOR FOR SELECT user_id, name FROM users;
    rec RECORD;
BEGIN
    OPEN cur;
    LOOP
        FETCH cur INTO rec;
        EXIT WHEN NOT FOUND;
        user_id := rec.user_id;
        name := rec.name;
        RETURN NEXT;
    END LOOP;
    CLOSE cur;
END;
$$ LANGUAGE plpgsql;


CREATE OR REPLACE FUNCTION set_reserved()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE items
    SET status = 'reserved'
    WHERE item_id = NEW.item_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_set_reserved
AFTER INSERT ON reservations
FOR EACH ROW
EXECUTE FUNCTION set_reserved();


CREATE OR REPLACE FUNCTION update_monthly_stats()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO monthly_stats (user_id, month, total_weight)
    VALUES (NEW.owner_id, date_trunc('month', NEW.created_at), NEW.weight_kg)
    ON CONFLICT (user_id, month)
    DO UPDATE SET total_weight = monthly_stats.total_weight + NEW.weight_kg;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_monthly_stats
AFTER INSERT ON items
FOR EACH ROW
EXECUTE FUNCTION update_monthly_stats();


INSERT INTO users (name, email, password, role) VALUES
('Admin One', 'admin1@mail.com', '1234', 'admin'),
('Collector John', 'collector1@mail.com', '1234', 'collector'),
('Collector Emma', 'collector2@mail.com', '1234', 'collector'),
('User Adam', 'user1@mail.com', '1234', 'user'),
('User Bella', 'user2@mail.com', '1234', 'user'),
('User Chris', 'user3@mail.com', '1234', 'user'),
('User Diana', 'user4@mail.com', '1234', 'user'),
('User Ethan', 'user5@mail.com', '1234', 'user'),
('User Fiona', 'user6@mail.com', '1234', 'user'),
('User George', 'user7@mail.com', '1234', 'user');

SELECT * FROM users;


INSERT INTO items (owner_id, type, description, weight_kg) VALUES
(4, 'paper', 'Old magazines', 3.2),
(5, 'glass', 'Glass bottles', 5.0),
(6, 'electronics', 'Broken keyboard', 1.4),
(7, 'plastics', 'Plastic containers', 2.0),
(8, 'paper', 'Used notebooks', 4.1),
(9, 'glass', 'Jar set', 2.3),
(10, 'electronics', 'Old smartphone', 0.5),
(4, 'plastics', 'Water bottles', 1.8),
(5, 'paper', 'Cardboard box', 3.0),
(6, 'electronics', 'Worn-out mouse', 0.3);


INSERT INTO reservations (item_id, collector_id, giver_id) VALUES
(1, 2, 4),
(2, 3, 5),
(3, 2, 6),
(4, 3, 7),
(5, 2, 8),
(6, 3, 9),
(7, 2, 10),
(8, 3, 4),
(9, 2, 5),
(10, 3, 6);

-- EXCEPT QUERY (required by project):
-- Lists items that have never been reserved
-- SELECT item_id FROM items
-- EXCEPT
-- SELECT item_id FROM reservations;

-- AGGREGATE + HAVING QUERY (required by project):
-- Shows collectors who collected more than 20 kg total
-- SELECT r.collector_id, SUM(i.weight_kg) AS total_collected
-- FROM reservations r
-- JOIN items i ON r.item_id = i.item_id
-- GROUP BY r.collector_id
-- HAVING SUM(i.weight_kg) > 20;


SELECT count(*) FROM users;
SELECT count(*) FROM items;
SELECT * FROM reservations;
SELECT * FROM monthly_stats;



