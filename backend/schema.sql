-- Veloura Stay: MySQL schema
CREATE DATABASE IF NOT EXISTS hotel_db;
USE hotel_db;

-- Rooms master table
CREATE TABLE IF NOT EXISTS room (
    room_number INT PRIMARY KEY,
    room_type   VARCHAR(30) NOT NULL,
    price_night DECIMAL(10,2) NOT NULL
);

INSERT INTO room (room_number, room_type, price_night) VALUES
(101,'Standard',1800),(102,'Standard',1800),(103,'Standard',1800),
(201,'Deluxe',2800),(202,'Deluxe',2800),(203,'Deluxe',2800),
(301,'Suite',4500),(302,'Suite',4500),
(401,'Presidential',8000),(402,'Presidential',8000)
ON DUPLICATE KEY UPDATE room_type = VALUES(room_type), price_night = VALUES(price_night);

-- Your original table, extended with an id and stay dates
CREATE TABLE IF NOT EXISTS reservation (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    guest_name       VARCHAR(255) NOT NULL,
    room_number      INT NOT NULL,
    contact_number   VARCHAR(10) NOT NULL,
    check_in         DATE NOT NULL,
    check_out        DATE NOT NULL,
    reservation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_number) REFERENCES room(room_number)
);

-- Upgrade the earlier classroom-project table in place when it has no booking ID or stay dates.
SET @add_reservation_id = (
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE reservation ADD COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST',
        'SELECT 1')
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reservation' AND COLUMN_NAME = 'id'
);
PREPARE reservation_id_migration FROM @add_reservation_id;
EXECUTE reservation_id_migration;
DEALLOCATE PREPARE reservation_id_migration;

SET @add_check_in = (
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE reservation ADD COLUMN check_in DATE NULL AFTER contact_number',
        'SELECT 1')
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reservation' AND COLUMN_NAME = 'check_in'
);
PREPARE check_in_migration FROM @add_check_in;
EXECUTE check_in_migration;
DEALLOCATE PREPARE check_in_migration;

SET @add_check_out = (
    SELECT IF(COUNT(*) = 0,
        'ALTER TABLE reservation ADD COLUMN check_out DATE NULL AFTER check_in',
        'SELECT 1')
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reservation' AND COLUMN_NAME = 'check_out'
);
PREPARE check_out_migration FROM @add_check_out;
EXECUTE check_out_migration;
DEALLOCATE PREPARE check_out_migration;

-- Reservations are created and managed by the Express API.
