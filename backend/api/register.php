<?php
// backend/api/register.php

// Connect to the database
require_once '../db_connection.php'; 

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type");

// Read the JSON data from the request body
$data = json_decode(file_get_contents("php://input"), true);
$email = $data['email'] ?? null;
$password = $data['password'] ?? null;

// NEW: Incorporate role differentiation (instructor/student)
$role = $data['role'] ?? 'student'; 

// Validate input
if (!$email || !$password) {
    http_response_code(400);
    echo json_encode(["message" => "Email and password are required."]);
    exit;
}

// Ensure the role is valid per project standards
if (!in_array($role, ['student', 'instructor'])) {
    http_response_code(400);
    echo json_encode(["message" => "Invalid role specified."]);
    exit;
}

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

// Hash password and save user with the designated Role
$hashedPassword = password_hash($password, PASSWORD_BCRYPT);
$insertQuery = "INSERT INTO users (email, password, role) VALUES (?, ?, ?)";
$stmt = $conn->prepare($insertQuery);
$stmt->bind_param("sss", $email, $hashedPassword, $role);

if ($stmt->execute()) {
    http_response_code(201);
    echo json_encode([
        "message" => "Registration successful",
        "role" => $role
    ]);
} else {
    http_response_code(500);
    echo json_encode(["message" => "Server error: Unable to create account."]);
}
?>
