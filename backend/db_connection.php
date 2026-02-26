<?php
// Disable error reporting to prevent leaking credentials
error_reporting(0);
ini_set('display_errors', 0);
mysqli_report(MYSQLI_REPORT_OFF);

/**
 * Get database connection
 * Returns mysqli connection object or null on failure
 * 
 * @return mysqli|null Database connection object or null on failure
 */
function get_db_connection() {
    $hostname = gethostname();
    
    // Detect environment: Check if running on UB servers (aptitude or cattle)
    if (strpos($hostname, 'aptitude') !== false || strpos($hostname, 'cattle') !== false) {
        // APTITUDE/CATTLE CONFIGURATION (For UB Servers)
        $host = 'localhost';
        $user = 'murray87';
        $db_name = 'cse442_2026_spring_team_b_db';
        $pass = '';
        // Password = 8-digit person number. Use config.local.php (gitignored) or env DB_PASSWORD.
        if (file_exists(__DIR__ . '/config.local.php')) {
            include __DIR__ . '/config.local.php';
            if (!empty($db_password)) {
                $pass = $db_password;
            }
        }
        if ($pass === '' && getenv('DB_PASSWORD') !== false) {
            $pass = getenv('DB_PASSWORD');
        }
    } else {
        // LOCAL CONFIGURATION (For Mac)
        $host = 'localhost';
        $user = 'root'; // Standard MAMP/XAMPP user
        $pass = 'root'; // Standard MAMP/XAMPP password
        $db_name = 'cse442_2026_spring_team_b_db';
    }
    
    // Create connection
    $conn = @new mysqli($host, $user, $pass, $db_name);
    
    // Check connection
    if ($conn->connect_error) {
        return null;
    }
    
    return $conn;
}

// For backward compatibility: if script is run directly, test connection
if (basename($_SERVER['PHP_SELF']) === 'db_connection.php') {
    $hostname = gethostname();
    $env_label = (strpos($hostname, 'aptitude') !== false || strpos($hostname, 'cattle') !== false) ? "Aptitude" : "Local";
    
    $conn = get_db_connection();
    if ($conn === null) {
        die("Connection failed");
    } else {
        echo "Connected successfully to " . $env_label;
        $conn->close();
    }
}
?>