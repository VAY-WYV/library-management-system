<?php
declare(strict_types=1);

require __DIR__ . '/db.php';

try {
    $db = pdo();
    $action = $_GET['action'] ?? '';
    $data = request_data();

    switch ($action) {
        case 'status':
            json_response(['success' => true, 'message' => 'API hazır.']);

        case 'login':
            require_fields($data, ['username', 'password']);
            $stmt = $db->prepare('
                SELECT id, username, email, full_name, role, profile_image, created_at
                FROM users
                WHERE username = ? AND password = ?
            ');
            $stmt->execute([$data['username'], app_hash_password((string) $data['password'])]);
            $user = $stmt->fetch();
            json_response($user
                ? ['success' => true, 'message' => 'Giriş başarılı!', 'user' => $user]
                : ['success' => false, 'message' => 'Kullanıcı adı veya şifre hatalı!']);

        case 'register':
            require_fields($data, ['username', 'email', 'password', 'full_name']);
            $stmt = $db->prepare('SELECT id FROM users WHERE username = ? OR email = ?');
            $stmt->execute([$data['username'], $data['email']]);
            if ($stmt->fetch()) {
                json_response(['success' => false, 'message' => 'Bu kullanıcı adı veya e-posta zaten kayıtlı!']);
            }

            $profileImage = 'https://picsum.photos/seed/' . rawurlencode((string) $data['username']) . '/200/200';
            $stmt = $db->prepare('
                INSERT INTO users (username, email, password, full_name, profile_image)
                VALUES (?, ?, ?, ?, ?)
            ');
            $stmt->execute([
                $data['username'],
                $data['email'],
                app_hash_password((string) $data['password']),
                $data['full_name'],
                $profileImage,
            ]);
            json_response(['success' => true, 'message' => 'Kayıt başarılı! Giriş yapabilirsiniz.']);

        case 'user':
            require_fields($_GET, ['id']);
            $stmt = $db->prepare('SELECT id, username, email, full_name, role, profile_image, created_at FROM users WHERE id = ?');
            $stmt->execute([(int) $_GET['id']]);
            json_response(['success' => true, 'data' => $stmt->fetch() ?: null]);

        case 'update_username':
            require_fields($data, ['id', 'username']);
            $stmt = $db->prepare('SELECT id FROM users WHERE username = ? AND id != ?');
            $stmt->execute([$data['username'], (int) $data['id']]);
            if ($stmt->fetch()) {
                json_response(['success' => false, 'message' => 'Bu kullanıcı adı zaten alınmış!']);
            }
            $stmt = $db->prepare('UPDATE users SET username = ? WHERE id = ?');
            $stmt->execute([$data['username'], (int) $data['id']]);
            json_response(['success' => true, 'message' => 'Kullanıcı adı güncellendi!']);

        case 'update_email':
            require_fields($data, ['id', 'email']);
            $stmt = $db->prepare('SELECT id FROM users WHERE email = ? AND id != ?');
            $stmt->execute([$data['email'], (int) $data['id']]);
            if ($stmt->fetch()) {
                json_response(['success' => false, 'message' => 'Bu e-posta zaten kullanılıyor!']);
            }
            $stmt = $db->prepare('UPDATE users SET email = ? WHERE id = ?');
            $stmt->execute([$data['email'], (int) $data['id']]);
            json_response(['success' => true, 'message' => 'E-posta güncellendi!']);

        case 'update_password':
            require_fields($data, ['id', 'old_password', 'new_password']);
            $stmt = $db->prepare('SELECT password FROM users WHERE id = ?');
            $stmt->execute([(int) $data['id']]);
            $user = $stmt->fetch();
            if (!$user) {
                json_response(['success' => false, 'message' => 'Kullanıcı bulunamadı!']);
            }
            if ($user['password'] !== app_hash_password((string) $data['old_password'])) {
                json_response(['success' => false, 'message' => 'Eski şifre yanlış!']);
            }
            $stmt = $db->prepare('UPDATE users SET password = ? WHERE id = ?');
            $stmt->execute([app_hash_password((string) $data['new_password']), (int) $data['id']]);
            json_response(['success' => true, 'message' => 'Şifre güncellendi!']);

        case 'update_profile_image':
            require_fields($data, ['id']);
            $db->exec("ALTER TABLE users MODIFY profile_image LONGTEXT");
            $stmt = $db->prepare('UPDATE users SET profile_image = ? WHERE id = ?');
            $stmt->execute([(string) ($data['profile_image'] ?? ''), (int) $data['id']]);
            json_response(['success' => true, 'message' => 'Profil resmi güncellendi!']);

        case 'books':
            $params = [];
            $sql = 'SELECT * FROM books';
            $where = [];
            if (isset($_GET['id'])) {
                $where[] = 'id = ?';
                $params[] = (int) $_GET['id'];
            }
            if (isset($_GET['category']) && trim((string) $_GET['category']) !== '') {
                $where[] = 'category = ?';
                $params[] = $_GET['category'];
            }
            if (isset($_GET['search']) && trim((string) $_GET['search']) !== '') {
                $where[] = isset($_GET['category'])
                    ? '(title LIKE ? OR author LIKE ?)'
                    : '(title LIKE ? OR author LIKE ? OR category LIKE ?)';
                $term = '%' . trim((string) $_GET['search']) . '%';
                $params[] = $term;
                $params[] = $term;
                if (!isset($_GET['category'])) {
                    $params[] = $term;
                }
            }
            if ($where) {
                $sql .= ' WHERE ' . implode(' AND ', $where);
            }
            $sql .= ' ORDER BY title ASC';
            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            $rows = $stmt->fetchAll();
            json_response(['success' => true, 'data' => isset($_GET['id']) ? ($rows[0] ?? null) : $rows]);

        case 'add_book':
            require_fields($data, ['title', 'author']);
            $copies = max(1, (int) ($data['copies'] ?? 1));
            $db->exec("ALTER TABLE books MODIFY cover_image LONGTEXT");
            $stmt = $db->prepare('
                INSERT INTO books (title, author, category, publish_year, copies_available, total_copies, description, cover_image)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ');
            $stmt->execute([
                $data['title'],
                $data['author'],
                $data['category'] ?? 'Genel',
                $data['publish_year'] ?? null,
                $copies,
                $copies,
                $data['description'] ?? '',
                $data['cover_image'] ?? null,
            ]);
            json_response(['success' => true, 'message' => 'Kitap başarıyla eklendi!']);

        case 'update_book':
            require_fields($data, ['id', 'title', 'author']);
            $db->exec("ALTER TABLE books MODIFY cover_image LONGTEXT");
            $stmt = $db->prepare('
                UPDATE books SET title = ?, author = ?, category = ?,
                    publish_year = ?, description = ?, cover_image = ?
                WHERE id = ?
            ');
            $stmt->execute([
                $data['title'],
                $data['author'],
                $data['category'] ?? 'Genel',
                $data['publish_year'] ? (int) $data['publish_year'] : null,
                $data['description'] ?? '',
                $data['cover_image'] ?? null,
                (int) $data['id']
            ]);
            json_response(['success' => true, 'message' => 'Kitap güncellendi!']);

        case 'delete_book':
            require_fields($data, ['id']);
            $stmt = $db->prepare('DELETE FROM books WHERE id = ?');
            $stmt->execute([(int) $data['id']]);
            json_response(['success' => true, 'message' => 'Kitap silindi.']);

        case 'counts':
            $counts = [
                'books' => (int) $db->query('SELECT COUNT(*) FROM books')->fetchColumn(),
                'users' => (int) $db->query('SELECT COUNT(*) FROM users')->fetchColumn(),
                'borrowed' => (int) $db->query('SELECT COUNT(*) FROM borrowed_books WHERE return_date IS NULL')->fetchColumn(),
                'total_borrowed' => (int) $db->query('SELECT COUNT(*) FROM borrowed_books')->fetchColumn(),
            ];
            json_response(['success' => true, 'data' => $counts]);

        case 'categories':
            $rows = $db->query("
                SELECT category, COUNT(*) AS count
                FROM books
                WHERE category != ''
                GROUP BY category
                ORDER BY category ASC
            ")->fetchAll();
            json_response(['success' => true, 'data' => $rows]);

        case 'borrow':
            require_fields($data, ['user_id', 'book_id']);
            $userId = (int) $data['user_id'];
            $bookId = (int) $data['book_id'];
            $db->beginTransaction();

            $stmt = $db->prepare('SELECT * FROM books WHERE id = ? FOR UPDATE');
            $stmt->execute([$bookId]);
            $book = $stmt->fetch();
            if (!$book) {
                $db->rollBack();
                json_response(['success' => false, 'message' => 'Kitap bulunamadı!']);
            }
            if ((int) $book['copies_available'] <= 0) {
                $db->rollBack();
                json_response(['success' => false, 'message' => 'Kitap şu an ödünç verilemiyor!']);
            }

            $stmt = $db->prepare('SELECT COUNT(*) FROM borrowed_books WHERE user_id = ? AND return_date IS NULL');
            $stmt->execute([$userId]);
            if ((int) $stmt->fetchColumn() >= 4) {
                $db->rollBack();
                json_response(['success' => false, 'message' => 'En fazla 4 kitap ödünç alabilirsiniz!']);
            }

            $stmt = $db->prepare('SELECT id FROM borrowed_books WHERE user_id = ? AND book_id = ? AND return_date IS NULL');
            $stmt->execute([$userId, $bookId]);
            if ($stmt->fetch()) {
                $db->rollBack();
                json_response(['success' => false, 'message' => 'Bu kitabı zaten ödünç almışsınız!']);
            }

            $dueDate = (new DateTimeImmutable('+14 days'))->format('Y-m-d H:i:s');
            $stmt = $db->prepare('INSERT INTO borrowed_books (user_id, book_id, due_date) VALUES (?, ?, ?)');
            $stmt->execute([$userId, $bookId, $dueDate]);
            $stmt = $db->prepare('UPDATE books SET copies_available = copies_available - 1 WHERE id = ?');
            $stmt->execute([$bookId]);
            $db->commit();
            json_response(['success' => true, 'message' => 'Kitap başarıyla ödünç alındı! Teslim tarihi: ' . date('d.m.Y', strtotime($dueDate))]);

        case 'return':
            require_fields($data, ['borrowed_id']);
            $borrowedId = (int) $data['borrowed_id'];
            $db->beginTransaction();
            $stmt = $db->prepare('SELECT book_id, return_date FROM borrowed_books WHERE id = ? FOR UPDATE');
            $stmt->execute([$borrowedId]);
            $record = $stmt->fetch();
            if (!$record) {
                $db->rollBack();
                json_response(['success' => false, 'message' => 'Ödünç kaydı bulunamadı!']);
            }
            if (!$record['return_date']) {
                $stmt = $db->prepare('UPDATE borrowed_books SET return_date = CURRENT_TIMESTAMP WHERE id = ?');
                $stmt->execute([$borrowedId]);
                $stmt = $db->prepare('UPDATE books SET copies_available = copies_available + 1 WHERE id = ?');
                $stmt->execute([(int) $record['book_id']]);
            }
            $db->commit();
            json_response(['success' => true, 'message' => 'Kitap başarıyla iade edildi!']);

        case 'borrowed_user':
            require_fields($_GET, ['user_id']);
            $stmt = $db->prepare('
                SELECT bb.id AS borrowed_id, bb.borrow_date, bb.due_date, bb.return_date,
                        b.id AS book_id, b.title, b.author, b.cover_image
                FROM borrowed_books bb
                JOIN books b ON bb.book_id = b.id
                WHERE bb.user_id = ?
                ORDER BY bb.borrow_date DESC
            ');
            $stmt->execute([(int) $_GET['user_id']]);
            json_response(['success' => true, 'data' => $stmt->fetchAll()]);

        case 'active_user':
            require_fields($_GET, ['user_id']);
            $stmt = $db->prepare('
                SELECT bb.id AS borrowed_id, bb.borrow_date, bb.due_date,
                        b.id AS book_id, b.title, b.author
                FROM borrowed_books bb
                JOIN books b ON bb.book_id = b.id
                WHERE bb.user_id = ? AND bb.return_date IS NULL
                ORDER BY bb.due_date ASC
            ');
            $stmt->execute([(int) $_GET['user_id']]);
            json_response(['success' => true, 'data' => $stmt->fetchAll()]);

        case 'all_borrowed':
            $rows = $db->query('
                SELECT bb.id AS borrowed_id, bb.borrow_date, bb.due_date, bb.return_date,
                       b.id AS book_id, b.title, b.author,
                       u.id AS user_id, u.username, u.full_name
                FROM borrowed_books bb
                JOIN books b ON bb.book_id = b.id
                JOIN users u ON bb.user_id = u.id
                ORDER BY bb.borrow_date DESC
            ')->fetchAll();
            json_response(['success' => true, 'data' => $rows]);

        case 'users':
            $rows = $db->query('
                SELECT id, username, email, full_name, role, created_at
                FROM users
                ORDER BY created_at DESC
            ')->fetchAll();
            json_response(['success' => true, 'data' => $rows]);

        case 'send_message':
            require_fields($data, ['name', 'email', 'subject', 'message']);
            $stmt = $db->prepare('
                INSERT INTO contact_messages (name, email, subject, message)
                VALUES (?, ?, ?, ?)
            ');
            $stmt->execute([
                $data['name'],
                $data['email'],
                $data['subject'],
                $data['message']
            ]);
            json_response(['success' => true, 'message' => 'Mesajınız alındı!']);

        case 'get_messages':
            $rows = $db->query('
                SELECT id, name, email, subject, message, created_at, is_read
                FROM contact_messages
                ORDER BY created_at DESC
            ')->fetchAll();
            json_response(['success' => true, 'data' => $rows]);

        case 'mark_message_read':
            require_fields($data, ['id']);
            $stmt = $db->prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?');
            $stmt->execute([(int) $data['id']]);
            json_response(['success' => true, 'message' => 'Okundu olarak işaretlendi.']);

        default:
            json_response(['success' => false, 'message' => 'Bilinmeyen işlem.'], 404);
    }
} catch (Throwable $e) {
    json_response(['success' => false, 'message' => 'Sunucu hatası: ' . $e->getMessage()], 500);
}

