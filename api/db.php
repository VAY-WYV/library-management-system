<?php
declare(strict_types=1);

const DB_HOST = '127.0.0.1';
const DB_NAME = 'library_db';
const DB_USER = 'root';
const DB_PASS = '';
const DB_CHARSET = 'utf8mb4';

function pdo(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

function json_response(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function request_data(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return $_POST;
    }

    $json = json_decode($raw, true);
    return is_array($json) ? $json : $_POST;
}

function app_hash_password(string $password): string
{
    $hash = 5381;
    $length = strlen($password);

    for ($i = 0; $i < $length; $i++) {
        $hash = (($hash << 5) + $hash + ord($password[$i])) & 0xffffffff;
    }

    return 'h' . base_convert((string) $hash, 10, 36);
}

function require_fields(array $data, array $fields): void
{
    foreach ($fields as $field) {
        if (!isset($data[$field]) || trim((string) $data[$field]) === '') {
            json_response(['success' => false, 'message' => 'Eksik alan: ' . $field], 400);
        }
    }
}

function upload_file(string $field, string $subdir = 'books'): string
{
    if (empty($_FILES[$field]) || $_FILES[$field]['error'] !== UPLOAD_ERR_OK) {
        return '';
    }

    $file = $_FILES[$field];
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    $allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

    if (!in_array($ext, $allowed)) {
        json_response(['success' => false, 'message' => 'Geçersiz dosya türü: ' . $ext], 400);
    }

    $uploadDir = __DIR__ . '/../images/' . $subdir . '/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0755, true);
    }

    $filename = uniqid('img_', true) . '.' . $ext;
    $destPath = $uploadDir . $filename;

    if (!move_uploaded_file($file['tmp_name'], $destPath)) {
        json_response(['success' => false, 'message' => 'Dosya yüklenemedi.'], 500);
    }

    return 'images/' . $subdir . '/' . $filename;
}

