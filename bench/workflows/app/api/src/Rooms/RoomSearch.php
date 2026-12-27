<?php

namespace Harbour\Rooms;

use Harbour\Db;

final class RoomSearch
{
    public function __construct(private Db $db)
    {
    }

    public function search(array $request): array
    {
        $rooms = $this->db->all(
            'SELECT id, name, capacity FROM rooms WHERE name LIKE ? AND capacity >= ? ORDER BY name LIMIT 20',
            ['%' . $request['q'] . '%', (int) $request['people']]
        );
        if ($rooms === []) {
            $rooms = $this->db->all('SELECT id, name, capacity FROM rooms ORDER BY times_booked DESC LIMIT 5');
        }

        return ['status' => 200, 'rooms' => $rooms];
    }
}
