<?php

namespace Harbour\Tests;

use Harbour\Db;
use Harbour\Payments;
use PHPUnit\Framework\TestCase;

abstract class DatabaseTestCase extends TestCase
{
    protected Db $db;
    protected Payments $payments;

    protected function setUp(): void
    {
        $pdo = new \PDO('sqlite::memory:', null, null, [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION]);
        $pdo->exec((string) file_get_contents(__DIR__ . '/../schema.sql'));
        $this->db = new Db($pdo);
        $this->payments = $this->createStub(Payments::class);
    }

    protected function insertBooking(int $id, int $memberId, string $coupon): void
    {
        $this->db->run("INSERT INTO locations (id, name) VALUES (1, 'North')");
        $this->db->run("INSERT INTO rooms (id, location_id, name, capacity) VALUES (1, 1, 'Blue', 8)");
        $this->db->run('INSERT INTO members (id, email, display_name) VALUES (?, ?, ?)', [$memberId, 'a@harbour.example', 'A']);
        $this->db->run('INSERT INTO coupons (code, discount_cents, redeemed_at) VALUES (?, 500, CURRENT_TIMESTAMP)', [$coupon]);
        $this->db->run(
            "INSERT INTO bookings (id, room_id, member_id, coupon_code, payment_id, paid_cents, status, ends_at)
             VALUES (?, 1, ?, ?, 'pay_1', 4500, 'confirmed', '2030-01-01 12:00:00')",
            [$id, $memberId, $coupon]
        );
    }
}
