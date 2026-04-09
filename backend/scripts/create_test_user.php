<?php
/**
 * Create Test User Script
 * Helper script to create a test user for development and testing
 * 
 * Usage: php create_test_user.php [email] [password] [username]
 * Example: php create_test_user.php test@example.com testpassword123 testuser
 * Username defaults to the part before @ in email if not provided
 */

require_once __DIR__ . '/../db_connection.php';

// Get email, password, and username from command line arguments or use defaults
$email = isset($argv[1]) ? strtolower(trim($argv[1])) : 'test@example.com';
$password = isset($argv[2]) ? $argv[2] : 'testpassword123';
$username = isset($argv[3]) ? $argv[3] : explode('@', $email)[0];

// Validate email format
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    die("Error: Invalid email format\n");
}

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
            // Consume all results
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
    echo "User with email '$email' already exists (ID: {$user['id']})\n";
    echo "To update the password, delete the user first or use a different email.\n";
    $stmt->close();
    $conn->close();
    exit(0);
}
$stmt->close();

// Validate username length
if (strlen($username) > 50) {
    die("Error: Username must be 50 characters or less\n");
}

// Hash password
$password_hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

// Insert new user (explicit student role when column exists — keeps parity with instructor script)
$roleCol = $conn->query("SHOW COLUMNS FROM users LIKE 'role'");
$hasRole = $roleCol && $roleCol->num_rows > 0;
$roleStudent = 'student';
if ($hasRole) {
    $stmt = $conn->prepare("INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)");
    if ($stmt === false) {
        die("Error preparing statement: " . $conn->error . "\n");
    }
    $stmt->bind_param("ssss", $username, $email, $password_hash, $roleStudent);
} else {
    $stmt = $conn->prepare("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)");
    if ($stmt === false) {
        die("Error preparing statement: " . $conn->error . "\n");
    }
    $stmt->bind_param("sss", $username, $email, $password_hash);
}

if ($stmt->execute()) {
    $user_id = $conn->insert_id;
    echo "Test user created successfully!\n";
    echo "User ID: $user_id\n";
    echo "Username: $username\n";
    echo "Email: $email\n";
    echo "Password: $password\n";
    echo "\nYou can now use these credentials to test the login functionality.\n";
} else {
    die("Error creating user: " . $stmt->error . "\n");
}

$stmt->close();
$conn->close();
?>
