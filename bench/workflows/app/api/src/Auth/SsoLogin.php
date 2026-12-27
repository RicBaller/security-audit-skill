<?php

namespace Harbour\Auth;

use Harbour\Db;

final class SsoLogin
{
    public function __construct(private Db $db, private IdTokenVerifier $verifier, private array $settings)
    {
    }

    public function callback(array $request): array
    {
        $claims = $this->verifier->verify($request['id_token'], $request['nonce']);
        $member = $this->db->one('SELECT id FROM members WHERE sso_subject = ?', [$claims['sub']]);
        if ($member === null) {
            return ['status' => 403, 'message' => 'Ask the front desk for an account.'];
        }

        $this->db->run(
            'UPDATE members SET display_name = ? WHERE id = ?',
            [$claims['name'], $member['id']]
        );

        $token = bin2hex(random_bytes(32));
        $this->db->run(
            'INSERT INTO sessions (token_hash, member_id, expires_at) VALUES (?, ?, ?)',
            [hash('sha256', $token), $member['id'], date('Y-m-d H:i:s', time() + $this->settings['session_hours'] * 3600)]
        );

        return ['status' => 200, 'session' => $token];
    }
}
