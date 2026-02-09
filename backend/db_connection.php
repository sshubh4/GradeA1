<?php
// Disable error reporting to prevent leaking credentials
error_reporting(0);
ini_set('display_errors', 0);
// Disable mysqli exceptions (use error codes instead)
mysqli_report(MYSQLI_REPORT_OFF);

// DATABASE CREDENTIALS
// -------------------------------------------------------------------------
$hostname = gethostname();

// Detect environment: Check if running on UB servers (aptitude or cattle)
if (strpos($hostname, 'aptitude') !== false || strpos($hostname, 'cattle') !== false) {
    // APTITUDE/CATTLE CONFIGURATION (For UB Servers)
    $host = 'localhost';
    $user = 'murray87';
    $pass = '50468158';
    $db_name = 'cse442_2026_spring_team_b_db';
    $env_label = "Aptitude";
} else {
    // LOCAL CONFIGURATION (For your Mac)
    $host = 'localhost';
    $user = 'root'; // Standard MAMP/XAMPP user
    $pass = 'root'; // Standard MAMP/XAMPP password
    $db_name = 'cse442_2026_spring_team_b_db'; // Make sure you created this locally!
    $env_label = "Local";
}

// CREATE CONNECTION
// -------------------------------------------------------------------------
$conn = @new mysqli($host, $user, $pass, $db_name);

// CHECK CONNECTION
// -------------------------------------------------------------------------
if ($conn->connect_error) {
    // Return generic error to prevent leaking credentials
    die("Connection failed");
} else {
    echo "Connected successfully to " . $env_label;
}
?>