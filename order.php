<?php
declare(strict_types=1);

require __DIR__ . DIRECTORY_SEPARATOR . 'app.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    respond(405, ['error' => 'Méthode non autorisée.']);
}

requireSameOrigin();
$user = currentUser();
if ($user === null) {
    respond(401, ['error' => 'Connectez-vous pour passer une commande.']);
}

$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== 0) {
    respond(415, ['error' => 'Format de requête non pris en charge.']);
}

$rawBody = file_get_contents('php://input');
if ($rawBody === false || strlen($rawBody) > 16000) {
    respond(413, ['error' => 'La requête est invalide ou trop volumineuse.']);
}

$input = json_decode($rawBody, true);
if (!is_array($input)) {
    respond(400, ['error' => 'Les informations de commande sont invalides.']);
}

if (!empty($input['website'])) {
    respond(400, ['error' => 'La commande n’a pas pu être envoyée.']);
}

$notesInput = $input['notes'] ?? '';
if (!is_string($notesInput)) {
    respond(422, ['error' => 'Les informations de commande sont invalides.']);
}

$name = $user['name'];
$phone = $user['phone'];
$address = $user['address'];
$notes = trim($notesInput);

if (textLength($notes) > 300) {
    respond(422, ['error' => 'Les instructions sont trop longues.']);
}

$catalog = [
    'espresso' => ['name' => 'Espresso maison', 'price' => 6],
    'latte' => ['name' => 'Latte vanille', 'price' => 11],
    'coldbrew' => ['name' => 'Cold brew orange', 'price' => 13],
    'cookie' => ['name' => 'Cookie chocolat', 'price' => 8],
    'cappuccino' => ['name' => 'Cappuccino', 'price' => 10],
    'brownie' => ['name' => 'Brownie noisette', 'price' => 9],
];

$submittedItems = $input['items'] ?? null;
if (!is_array($submittedItems) || count($submittedItems) < 1 || count($submittedItems) > count($catalog)) {
    respond(422, ['error' => 'Votre panier est vide ou invalide.']);
}

$items = [];
$subtotal = 0;
$seen = [];
foreach ($submittedItems as $submittedItem) {
    if (!is_array($submittedItem)) {
        respond(422, ['error' => 'Un article de votre panier est invalide.']);
    }
    $id = (string)($submittedItem['id'] ?? '');
    $quantity = filter_var($submittedItem['quantity'] ?? null, FILTER_VALIDATE_INT);
    if (!isset($catalog[$id]) || isset($seen[$id]) || $quantity === false || $quantity < 1 || $quantity > 20) {
        respond(422, ['error' => 'Un article de votre panier est invalide.']);
    }
    $seen[$id] = true;
    $item = $catalog[$id];
    $items[] = ['id' => $id, 'name' => $item['name'], 'quantity' => $quantity, 'unitPrice' => $item['price']];
    $subtotal += $item['price'] * $quantity;
}

$orderId = 'BB-' . strtoupper(bin2hex(random_bytes(3)));
$order = [
    'orderId' => $orderId,
    'createdAt' => gmdate(DATE_ATOM),
    'customer' => ['name' => $name, 'phone' => $phone, 'address' => $address, 'notes' => $notes],
    'items' => $items,
    'subtotal' => $subtotal,
    'deliveryFee' => $subtotal >= 45 ? 0 : 5,
    'total' => $subtotal + ($subtotal >= 45 ? 0 : 5),
];

$storageDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'bun-bloom-private';
if (!is_dir($storageDirectory) && !mkdir($storageDirectory, 0700, true) && !is_dir($storageDirectory)) {
    respond(500, ['error' => 'Le service de commande est momentanément indisponible.']);
}

try {
    $database = database();
    $database->beginTransaction();
    $insertOrder = $database->prepare(
        'INSERT INTO orders (
            order_id, created_at, customer_name, phone, address, notes, subtotal, delivery_fee, total, user_id
        ) VALUES (
            :order_id, :created_at, :customer_name, :phone, :address, :notes, :subtotal, :delivery_fee, :total, :user_id
        )'
    );
    $insertOrder->execute([
        ':order_id' => $order['orderId'],
        ':created_at' => $order['createdAt'],
        ':customer_name' => $name,
        ':phone' => $phone,
        ':address' => $address,
        ':notes' => $notes,
        ':subtotal' => $order['subtotal'],
        ':delivery_fee' => $order['deliveryFee'],
        ':total' => $order['total'],
        ':user_id' => $user['id'],
    ]);

    $insertItem = $database->prepare(
        'INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price)
        VALUES (:order_id, :product_id, :product_name, :quantity, :unit_price)'
    );
    foreach ($items as $item) {
        $insertItem->execute([
            ':order_id' => $order['orderId'],
            ':product_id' => $item['id'],
            ':product_name' => $item['name'],
            ':quantity' => $item['quantity'],
            ':unit_price' => $item['unitPrice'],
        ]);
    }
    $database->commit();
} catch (PDOException $error) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    respond(500, ['error' => 'Votre commande n’a pas pu être enregistrée. Veuillez réessayer.']);
}

respond(201, ['orderId' => $orderId, 'total' => $order['total']]);
