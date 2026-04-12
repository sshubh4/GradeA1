<?php
/**
 * Create Instructor User Script
 * Creates a local instructor test user for development
 *
 * Email: testinstructor@example.com
 * Password: password
 *
 * Usage: php create_instructor_user.php
 */

require_once __DIR__ . '/../db_connection.php';

$email = 'testinstructor@example.com';
$password = 'password';
$username = 'testinstructor';

// Get database connection
$conn = get_db_connection();
if ($conn === null) {
    die("Error: Database connection failed\n");
}

// Check if users table exists, if not, create it
$result = $conn->query("SHOW TABLES LIKE 'users'");
if ($result->num_rows === 0) {
    echo "Users table does not exist. Creating table...\n";
    $schema_file = __DIR__ . '/../schema/users.sql';
    if (file_exists($schema_file)) {
        $schema = file_get_contents($schema_file);
        if ($conn->multi_query($schema)) {
            do {
                if ($result = $conn->store_result()) {
                    $result->free();
                }
            } while ($conn->next_result());
            echo "Users table created successfully.\n";
        } else {
            die("Error creating users table: " . $conn->error . "\n");
        }
    } else {
        die("Error: Schema file not found at $schema_file\n");
    }
}

// Check if user already exists
$stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
if ($stmt === false) {
    die("Error preparing statement: " . $conn->error . "\n");
}

$stmt->bind_param("s", $email);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows > 0) {
    $user = $result->fetch_assoc();
    $stmt->close();
    $roleCol = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
    $hasRole = $roleCol && $roleCol->num_rows > 0;
    if ($hasRole) {
        $up = $conn->prepare("UPDATE users SET role = 'instructor' WHERE id = ? AND (role IS NULL OR role <> 'instructor')");
        if ($up) {
            $uid = (int) $user['id'];
            $up->bind_param('i', $uid);
            $up->execute();
            if ($up->affected_rows > 0) {
                echo "Updated existing user ID $uid: role set to instructor.\n";
            } else {
                echo "Instructor user with email '$email' already exists (ID: {$user['id']}) with role instructor.\n";
            }
            $up->close();
        }
    } else {
        echo "Instructor user with email '$email' already exists (ID: {$user['id']}). No role column — run migrate_add_role.sql.\n";
    }
    echo "To change the password, delete the user first or reset via forgot-password.\n";
    $conn->close();
    exit(0);
}
$stmt->close();

// Hash password
$password_hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

// Insert new user with instructor role
$role = 'instructor';
$stmt = $conn->prepare("INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)");
if ($stmt === false) {
    die("Error preparing statement (run migrate_add_role.sql if needed): " . $conn->error . "\n");
}

$stmt->bind_param("ssss", $username, $email, $password_hash, $role);

if ($stmt->execute()) {
    $user_id = $conn->insert_id;
    echo "Instructor user created successfully!\n";
    echo "User ID: $user_id\n";
    echo "Username: $username\n";
    echo "Email: $email\n";
    echo "Password: $password\n";
    echo "\nYou can now use these credentials to log in locally.\n";
} else {
    die("Error creating user: " . $stmt->error . "\n");
}

$stmt->close();
$conn->close();
