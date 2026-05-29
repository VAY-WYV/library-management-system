CREATE DATABASE IF NOT EXISTS library_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE library_db;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) DEFAULT '',
  role ENUM('user', 'admin') DEFAULT 'user',
  profile_image TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  author VARCHAR(255) NOT NULL,
  isbn VARCHAR(80) UNIQUE,
  category VARCHAR(120) DEFAULT 'Genel',
  publish_year INT,
  copies_available INT DEFAULT 1,
  total_copies INT DEFAULT 1,
  description TEXT,
  cover_image TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS borrowed_books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  book_id INT NOT NULL,
  borrow_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  due_date DATETIME,
  return_date DATETIME,
  CONSTRAINT fk_borrowed_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_borrowed_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
  INDEX idx_borrowed_user (user_id),
  INDEX idx_borrowed_book (book_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO users (username, email, password, full_name, role)
VALUES
  ('admin', 'admin@kutuphane.com', 'h6quw9w', 'Kütüphane Yöneticisi', 'admin'),
  ('ogrenci', 'ogrenci@okul.edu.tr', 'hywrfq2', 'Ali Öğrenci', 'user')
ON DUPLICATE KEY UPDATE password = VALUES(password);

INSERT IGNORE INTO books (title, author, isbn, category, publish_year, copies_available, total_copies, description)
VALUES
  ('Suç ve Ceza', 'Fyodor Dostoyevski', '978-975-07-1001-2', 'Roman', 1866, 3, 3, 'Rus edebiyatının başyapıtı. Raskolnikov''un işlediği cinayet ve ardından yaşadığı psikolojik çöküşü anlatır.'),
  ('Sefiller', 'Victor Hugo', '978-975-07-1002-9', 'Roman', 1862, 2, 2, 'Jean Valjean''ın adalet, ahlak ve kurtuluş arayışını konu alan görkemli bir eser.'),
  ('1984', 'George Orwell', '978-975-07-1003-6', 'Bilim Kurgu', 1949, 4, 4, 'Distopik bir gelecekte Büyük Birader''in gözetimindeki totaliter bir düzeni anlatır.'),
  ('Kürk Mantolu Madonna', 'Sabahattin Ali', '978-975-07-1004-3', 'Roman', 1943, 5, 5, 'Raif Efendi''nin geçmişte yaşadığı gizemli bir aşk hikayesini konu alır.'),
  ('Fareler ve İnsanlar', 'John Steinbeck', '978-975-07-1005-0', 'Roman', 1937, 2, 2, 'Büyük Buhran döneminde iki gezgin işçinin dostluğunu ve hayallerini anlatır.'),
  ('Simyacı', 'Paulo Coelho', '978-975-07-1006-7', 'Kişisel Gelişim', 1988, 3, 3, 'Endülüslü bir çobanın Mısır''daki hazinesini arama yolculuğu.'),
  ('Hayvan Çiftliği', 'George Orwell', '978-975-07-1007-4', 'Siyaset', 1945, 4, 4, 'Hayvanların yönettiği bir çiftlikte totalitarizmin yükselişini hicveden alegorik roman.'),
  ('Don Kişot', 'Miguel de Cervantes', '978-975-07-1008-1', 'Roman', 1605, 2, 2, 'Yel değirmenlerine savaş açan hayalperest bir şövalyenin maceraları.'),
  ('Yüz Yıllık Yalnızlık', 'Gabriel García Márquez', '978-975-07-1009-8', 'Roman', 1967, 2, 2, 'Macondo kasabasında Buendía ailesinin yedi kuşaklık hikayesi.'),
  ('Küçük Prens', 'Antoine de Saint-Exupéry', '978-975-07-1010-4', 'Çocuk', 1943, 6, 6, 'Bir pilotun çölde tanıştığı küçük bir prensin hikayesi.'),
  ('Savaş ve Barış', 'Lev Tolstoy', '978-975-07-1011-1', 'Tarihi Roman', 1869, 1, 1, 'Napolyon Savaşları sırasında Rus aristokrasisinin destansı hikayesi.'),
  ('Şeker Portakalı', 'José Mauro de Vasconcelos', '978-975-07-1012-8', 'Roman', 1968, 3, 3, 'Brezilyalı küçük Zezé''nin yoksulluk ve hayal gücüyle dolu dokunaklı hikayesi.');

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_read TINYINT(1) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

