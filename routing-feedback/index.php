<?php
declare(strict_types=1);

// die("here is the problem");

header_remove('Content-Disposition');
header('Content-Type: text/html; charset=UTF-8');

require_once __DIR__.'/autoload.php';

$router = new Router(__DIR__);
$router->handle();