<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function respond(int $status, array $data): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function textLength(string $value): int
{
    $count = preg_match_all('/./us', $value);
    return $count === false ? 0 : $count;
}

function database(): PDO
{
    static $database;
    if ($database instanceof PDO) {
        return $database;
    }

    $storageDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'bun-bloom-private';
    if (!is_dir($storageDirectory) && !mkdir($storageDirectory, 0700, true) && !is_dir($storageDirectory)) {
        respond(500, ['error' => 'Le service de commande est momentanément indisponible.']);
    }

    try {
        $databaseFile = $storageDirectory . DIRECTORY_SEPARATOR . 'orders.sqlite';
        $database = new PDO('sqlite:' . $databaseFile, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_TIMEOUT => 5,
        ]);
        chmod($databaseFile, 0600);
        $database->exec('PRAGMA foreign_keys = ON');
        $database->exec('PRAGMA busy_timeout = 5000');
        $database->exec(
            'CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                phone TEXT NOT NULL,
                address TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )'
        );
        $database->exec(
            'CREATE TABLE IF NOT EXISTS orders (
                order_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                customer_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                address TEXT NOT NULL,
                notes TEXT NOT NULL,
                subtotal INTEGER NOT NULL,
                delivery_fee INTEGER NOT NULL,
                total INTEGER NOT NULL,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                status TEXT NOT NULL DEFAULT \'pending\'
            )'
        );

        $orderColumns = $database->query('PRAGMA table_info(orders)')->fetchAll(PDO::FETCH_COLUMN, 1);
        if (!in_array('user_id', $orderColumns, true)) {
            $database->exec('ALTER TABLE orders ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL');
        }
        if (!in_array('status', $orderColumns, true)) {
            $database->exec('ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT \'pending\'');
        }

        $database->exec(
            'CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
                product_id TEXT NOT NULL,
                product_name TEXT NOT NULL,
                quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
                unit_price INTEGER NOT NULL
            )'
        );
        $database->exec('CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at)');
        $database->exec('CREATE INDEX IF NOT EXISTS orders_user_id_idx ON orders(user_id)');
    } catch (PDOException $error) {
        respond(500, ['error' => 'Le service de commande est momentanément indisponible.']);
    }

    return $database;
}

function startAppSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function requireSameOrigin(): void
{
    if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
        respond(403, ['error' => 'Requête non autorisée.']);
    }

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return;
    }

    $originParts = parse_url($origin);
    $hostHeader = $_SERVER['HTTP_HOST'] ?? '';
    $expectedScheme = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http';
    $requestParts = parse_url($expectedScheme . '://' . $hostHeader);
    $defaultPort = $expectedScheme === 'https' ? 443 : 80;
    if (
        !is_array($originParts)
        || !is_array($requestParts)
        || strtolower((string)($originParts['host'] ?? '')) !== strtolower((string)($requestParts['host'] ?? ''))
        || ($originParts['port'] ?? $defaultPort) !== ($requestParts['port'] ?? $defaultPort)
        || strtolower((string)($originParts['scheme'] ?? '')) !== $expectedScheme
    ) {
        respond(403, ['error' => 'Requête non autorisée.']);
    }
}

function currentUser(): ?array
{
    startAppSession();
    $userId = $_SESSION['user_id'] ?? null;
    if (!is_int($userId)) {
        return null;
    }

    $statement = database()->prepare('SELECT id, name, email, phone, address FROM users WHERE id = :id');
    $statement->execute([':id' => $userId]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);
    if ($user === false) {
        unset($_SESSION['user_id']);
        return null;
    }

    return $user;
}
