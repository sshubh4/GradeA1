<?php
// backend/api/register.php
require_once '../db_connection.php';

// Connect to the database
require_once '../db_connection.php'; 

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");

$data = json_decode(file_get_contents("php://input"), true);

$email = $data['email'] ?? null;
$password = $data['password'] ?? null;
// Role differentiation for Alex/Anish's requirement
$role = $data['role'] ?? 'student'; 


// Read the JSON data from the request body
$data = json_decode(file_get_contents("php://input"), true);
$email = $data['email'] ?? null;
$password = $data['password'] ?? null;

// Validate input
if (!$email || !$password) {
    http_response_code(400);
    echo json_encode(["message" => "Email and password are required."]);
    exit;
}

// Check if user exists
// Check for existing user
$checkQuery = "SELECT id FROM users WHERE email = ?";
$stmt = $conn->prepare($checkQuery);
$stmt->bind_param("s", $email);
$stmt->execute();
if ($stmt->get_result()->num_rows > 0) {
    http_response_code(409);
    echo json_encode(["message" => "Email already exists."]);
    exit;
}

// Hash and Insert with Role
$hashedPassword = password_hash($password, PASSWORD_BCRYPT);
$insertQuery = "INSERT INTO users (email, password, role) VALUES (?, ?, ?)";
$stmt = $conn->prepare($insertQuery);
$stmt->bind_param("sss", $email, $hashedPassword, $role);

if ($stmt->execute()) {
    http_response_code(201);
    echo json_encode(["message" => "Registration successful", "role" => $role]);
} else {
    http_response_code(500);
    echo json_encode(["message" => "Server error: Unable to create account."]);
}
// Hash password and save user
$hashedPassword = password_hash($password, PASSWORD_BCRYPT);
$insertQuery = "INSERT INTO users (email, password) VALUES (?, ?)";
$stmt = $conn->prepare($insertQuery);
$stmt->bind_param("ss", $email, $hashedPassword);

if ($stmt->execute()) {
    http_response_code(201);
    echo json_encode(["message" => "Registration successful"]);
} else {
    http_response_code(500);
    echo json_encode(["message" => "Server error"]);
}
?>
