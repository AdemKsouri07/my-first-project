<?php
declare(strict_types=1);

require __DIR__ . DIRECTORY_SEPARATOR . 'app.php';

startAppSession();
$method = $_SERVER['REQUEST_METHOD'] ?? '';
$action = $_GET['action'] ?? '';

if ($method === 'GET') {
    $user = currentUser();
    if ($action === 'me') {
        respond(200, ['user' => $user]);
    }
    if ($action === 'orders') {
        if ($user === null) {
            respond(401, ['error' => 'Connectez-vous pour voir vos commandes.']);
        }

        $statement = database()->prepare(
            'SELECT
                orders.order_id, orders.created_at, orders.status, orders.subtotal,
                orders.delivery_fee, orders.total,
                order_items.product_id, order_items.product_name,
                order_items.quantity, order_items.unit_price
            FROM orders
            LEFT JOIN order_items ON order_items.order_id = orders.order_id
            WHERE orders.user_id = :user_id
            ORDER BY orders.created_at DESC, order_items.id'
        );
        $statement->execute([':user_id' => $user['id']]);
        $orders = [];
        while ($row = $statement->fetch(PDO::FETCH_ASSOC)) {
            $id = $row['order_id'];
            if (!isset($orders[$id])) {
                $orders[$id] = [
                    'orderId' => $id,
                    'createdAt' => $row['created_at'],
                    'status' => $row['status'],
                    'subtotal' => (int)$row['subtotal'],
                    'deliveryFee' => (int)$row['delivery_fee'],
                    'total' => (int)$row['total'],
                    'items' => [],
                ];
            }
            if ($row['product_id'] !== null) {
                $orders[$id]['items'][] = [
                    'name' => $row['product_name'],
                    'quantity' => (int)$row['quantity'],
                    'unitPrice' => (int)$row['unit_price'],
                ];
            }
        }
        respond(200, ['orders' => array_values($orders)]);
    }
    respond(404, ['error' => 'Action inconnue.']);
}

if ($method !== 'POST') {
    header('Allow: GET, POST');
    respond(405, ['error' => 'Méthode non autorisée.']);
}

requireSameOrigin();
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
    respond(415, ['error' => 'Format de requête non pris en charge.']);
}
$rawBody = file_get_contents('php://input');
if ($rawBody === false || strlen($rawBody) > 8000) {
    respond(413, ['error' => 'La requête est invalide ou trop volumineuse.']);
}
$input = json_decode($rawBody, true);
if (!is_array($input)) {
    respond(400, ['error' => 'Les informations envoyées sont invalides.']);
}

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $cookie = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $cookie['path'],
            'domain' => $cookie['domain'],
            'secure' => $cookie['secure'],
            'httponly' => $cookie['httponly'],
            'samesite' => 'Lax',
        ]);
    }
    session_destroy();
    respond(200, ['message' => 'Vous êtes déconnecté.']);
}

if ($action === 'register') {
    $name = trim(is_string($input['name'] ?? null) ? $input['name'] : '');
    $email = strtolower(trim(is_string($input['email'] ?? null) ? $input['email'] : ''));
    $phone = trim(is_string($input['phone'] ?? null) ? $input['phone'] : '');
    $address = trim(is_string($input['address'] ?? null) ? $input['address'] : '');
    $password = $input['password'] ?? null;
    $phoneDigits = preg_replace('/\D+/', '', $phone);
    if (
        textLength($name) < 2 || textLength($name) > 80
        || strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)
        || strlen($phone) > 20 || !preg_match('/^[0-9+() .-]{7,20}$/', $phone) || strlen((string)$phoneDigits) < 7
        || textLength($address) < 6 || textLength($address) > 250
        || !is_string($password) || strlen($password) < 10 || strlen($password) > 72
    ) {
        respond(422, ['error' => 'Vérifiez vos informations. Le mot de passe doit contenir au moins 10 caractères.']);
    }

    try {
        $statement = database()->prepare(
            'INSERT INTO users (name, email, phone, address, password_hash, created_at)
            VALUES (:name, :email, :phone, :address, :password_hash, :created_at)'
        );
        $statement->execute([
            ':name' => $name,
            ':email' => $email,
            ':phone' => $phone,
            ':address' => $address,
            ':password_hash' => password_hash($password, PASSWORD_DEFAULT),
            ':created_at' => gmdate(DATE_ATOM),
        ]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            respond(409, ['error' => 'Cette adresse e-mail possède déjà un compte.']);
        }
        respond(500, ['error' => 'La création du compte a échoué. Réessayez plus tard.']);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)database()->lastInsertId();
    respond(201, ['user' => currentUser()]);
}

if ($action === 'login') {
    $email = strtolower(trim(is_string($input['email'] ?? null) ? $input['email'] : ''));
    $password = $input['password'] ?? null;
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL) || !is_string($password)) {
        respond(422, ['error' => 'Adresse e-mail ou mot de passe incorrect.']);
    }
    $statement = database()->prepare('SELECT id, password_hash FROM users WHERE email = :email');
    $statement->execute([':email' => $email]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);
    if ($user === false || !password_verify($password, $user['password_hash'])) {
        respond(401, ['error' => 'Adresse e-mail ou mot de passe incorrect.']);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$user['id'];
    respond(200, ['user' => currentUser()]);
}

respond(404, ['error' => 'Action inconnue.']);
