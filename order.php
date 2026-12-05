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

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    respond(405, ['error' => 'Méthode non autorisée.']);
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

$nameInput = $input['name'] ?? null;
$phoneInput = $input['phone'] ?? null;
$addressInput = $input['address'] ?? null;
$notesInput = $input['notes'] ?? '';
if (!is_string($nameInput) || !is_string($phoneInput) || !is_string($addressInput) || !is_string($notesInput)) {
    respond(422, ['error' => 'Les informations de commande sont invalides.']);
}

$name = trim($nameInput);
$phone = trim($phoneInput);
$address = trim($addressInput);
$notes = trim($notesInput);
$phoneDigits = preg_replace('/\D+/', '', $phone);

if (textLength($name) < 2 || textLength($name) > 80) {
    respond(422, ['error' => 'Veuillez saisir un nom valide.']);
}
if (strlen($phone) > 20 || !preg_match('/^[0-9+() .-]{7,20}$/', $phone) || strlen((string)$phoneDigits) < 7) {
    respond(422, ['error' => 'Veuillez saisir un numéro de téléphone valide.']);
}
if (textLength($address) < 6 || textLength($address) > 250) {
    respond(422, ['error' => 'Veuillez saisir une adresse de livraison valide.']);
}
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
$storageFile = $storageDirectory . DIRECTORY_SEPARATOR . 'orders.jsonl';
$handle = fopen($storageFile, 'ab');
if ($handle === false) {
    respond(500, ['error' => 'Le service de commande est momentanément indisponible.']);
}

$saved = false;
if (flock($handle, LOCK_EX)) {
    $saved = fwrite($handle, json_encode($order, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL) !== false;
    fflush($handle);
    flock($handle, LOCK_UN);
}
fclose($handle);

if (!$saved) {
    respond(500, ['error' => 'Votre commande n’a pas pu être enregistrée. Veuillez réessayer.']);
}

respond(201, ['orderId' => $orderId, 'total' => $order['total']]);
